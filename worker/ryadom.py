"""Shared GigaAM v4 training and recognition for Modal and local development. Russian only."""
import base64, json, os, re, sys, time
from pathlib import Path
import requests
from evaluation import split, metrics
from feature_keys import private_key, unseal, context, AESGCM
import voice_features

HOME = Path.home()
# GigaAM v4 CTC (MIT licence, Sber). The checkpoint is v4_ctc.ckpt from the gigaam package cache.
BASE = Path(os.getenv('GIGAAM_DIR', HOME/'.cache/gigaam'))
MODEL = 'v4_ctc'
URL = os.getenv('RYADOM_URL','https://ryadom-voice-pilot.netlify.app')+'/api/voice'
KEYS = Path(os.getenv('RYADOM_KEYS', HOME/'.config/ryadom'))
http = requests.Session()
# The personal adapter: rank-4 LoRA on every linear layer of the encoder blocks, plus both CTC heads.
# On one speaker's 60 recordings (5-fold, trained on clips converted from Whisper features, tested on
# GigaAM features) it picked the right saved phrase for 47 of 60; stock GigaAM 30; trained Whisper Tiny 20.
# Its weights are about 3 MB in float16, small enough for one Netlify request.
RANK, SCALE, EPOCHS, BATCH = 4, 2.0, 10, 4

def call(role, op, item=None, body=None, raw=False):
    params = {k:v for k,v in (item or {}).items() if k in ('profile','lang','job','clip','matches','wordScore','warnings','baseline')}
    token=os.environ.get('RYADOM_'+role.upper()) or (KEYS/role).read_text().strip()
    r=http.post(URL, params=dict(params,op=op), data=body, timeout=35,
                headers={'Authorization':'Bearer '+token},allow_redirects=False)
    if r.status_code != 200:
        raise RuntimeError(f'{op} failed (HTTP {r.status_code})')
    return r.content if raw else r.json()

def device():
    import torch
    return 'cuda' if torch.cuda.is_available() else 'mps' if torch.backends.mps.is_available() else 'cpu'

def load():
    import torch, gigaam
    torch.set_num_threads(4)
    torch.manual_seed(42)
    # oneDNN fails on some CPUs for this model; plain kernels are fast enough here.
    torch.backends.mkldnn.enabled=False
    m=gigaam.load_model(MODEL,fp16_encoder=False,device='cpu',download_root=str(BASE))
    return m.to(device()).eval()

def adapt(m):
    """Freeze GigaAM and add the trainable adapter in place. Returns the model."""
    import torch
    class LoRA(torch.nn.Module):
        def __init__(self, base):
            super().__init__()
            self.base=base
            self.a=torch.nn.Parameter(torch.randn(RANK,base.in_features,device=base.weight.device)*.01)
            self.b=torch.nn.Parameter(torch.zeros(base.out_features,RANK,device=base.weight.device))
        def forward(self, x):
            return self.base(x)+(x@self.a.T@self.b.T)*SCALE
    for p in m.parameters():
        p.requires_grad=False
    for name,module in list(m.named_modules()):
        for child_name,child in list(module.named_children()):
            if isinstance(child,torch.nn.Linear) and f'{name}.{child_name}'.startswith('encoder.encoder.encoders.'):
                setattr(module,child_name,LoRA(child))
    for name,p in m.named_parameters():
        p.requires_grad=name.startswith('heads.') or name.endswith(('.a','.b'))
    return m

def trainable(m):
    return {k:p for k,p in m.named_parameters() if p.requires_grad}

def save_adapter(m):
    from safetensors.torch import save
    return save({k:p.detach().half().cpu().contiguous() for k,p in trainable(m).items()})

def restore_adapter(m, weights):
    import torch
    from safetensors.torch import load as load_weights
    state=load_weights(weights)
    expected=trainable(m)
    if set(state)!=set(expected):
        raise ValueError('Adapter does not match the model')
    with torch.no_grad():
        for k,v in state.items():
            expected[k].copy_(v.float())

def features(blob,item,key):
    import torch
    data=unseal(blob,item,'clip',key)
    return torch.from_numpy(voice_features.read(data[32:])),data[:32]

def targets(m,text):
    """CTC targets for both heads: the e2e head writes punctuation and case, the raw head does not."""
    raw=re.sub(r'\s+',' ',re.sub(r"[^\w\s']",' ',text.lower().replace('ё','е'))).strip()
    out={}
    for head,s in (('e2e',text),('raw',raw)):
        index={c:i for i,c in enumerate(m.decodings[head].tokenizer.vocab)}
        out[head]=[index[c] for c in s if c in index]
    return out

def batch(xs):
    import torch
    lengths=torch.tensor([x.shape[1] for x in xs])
    padded=torch.nn.utils.rnn.pad_sequence([x.T for x in xs],batch_first=True).transpose(1,2)
    return padded,lengths

def recognize(m,x):
    import torch
    with torch.inference_mode():
        features,lengths=batch([x])
        encoded,encoded_lengths=m.encoder(features.to(next(m.parameters()).device),lengths.to(next(m.parameters()).device))
        return m._decode(encoded,encoded_lengths,None)['e2e'][0][0].strip()[:500]

def train(item,manifest):
    import torch, random
    import torch.nn.functional as F
    m=adapt(load())
    if manifest.get('base'):
        restore_adapter(m,call('worker','base',item,raw=True))
    key=private_key()
    feats,labels=[],[]
    for i,clip in enumerate(manifest['clips']):
        sample=dict(item,clip=clip)
        row=call('worker','sample',sample)
        feats.append(features(base64.b64decode(row['features']),sample,key)[0])
        labels.append(unseal(base64.b64decode(row['text']),sample,'label',key).decode())
        print('Downloaded',i+1,'of',len(manifest['clips']),flush=True)
        if i%80==79: time.sleep(32)
    size=manifest['evaluationSize']
    if manifest.get('evaluateOnly'):
        training,held_out=[],list(range(len(labels)))
    elif manifest.get('holdout'):
        reserve=set(manifest['holdout'])
        held_out=[i for i,k in enumerate(manifest['clips']) if k in reserve]
        training=[i for i,k in enumerate(manifest['clips']) if k not in reserve]
    else:
        training,held_out=split(len(labels),size)
    assert len(held_out)==size
    def evaluate(indices):
        m.eval()
        return metrics(((labels[i],recognize(m,feats[i])) for i in indices),item['lang'])
    report={}
    if training:
        if manifest.get('screen') and len(training)>=5:
            report['baseline']=evaluate(training[:5])['matches']
        goals={i:targets(m,labels[i]) for i in training}
        params=trainable(m)
        heads=[p for k,p in params.items() if k.startswith('heads.')]
        adapter=[p for k,p in params.items() if not k.startswith('heads.')]
        # A continued run starts from the last adapter and moves more gently.
        rate=.25 if manifest.get('base') else 1
        opt=torch.optim.AdamW([{'params':adapter,'lr':1e-3*rate},{'params':heads,'lr':1e-4*rate}],weight_decay=.01)
        order=list(training)
        rng=random.Random(42)
        dev=next(m.parameters()).device
        for epoch in range(EPOCHS):
            m.train()
            rng.shuffle(order)
            for start in range(0,len(order),BATCH):
                idx=order[start:start+BATCH]
                x,lengths=batch([feats[i] for i in idx])
                encoded,encoded_lengths=m.encoder(x.to(dev),lengths.to(dev))
                loss=0
                for head,module in m.heads.items():
                    log_probs=module(encoded).float()
                    ys=[torch.tensor(goals[i][head]) for i in idx]
                    loss=loss+F.ctc_loss(log_probs.transpose(0,1).cpu(),torch.cat(ys),encoded_lengths.cpu(),
                                         torch.tensor([len(y) for y in ys]),blank=len(m.decodings[head].tokenizer),zero_infinity=True)
                opt.zero_grad(set_to_none=True)
                loss.backward()
                torch.nn.utils.clip_grad_norm_(heads+adapter,1,error_if_nonfinite=True)
                opt.step()
            print('Epoch',epoch+1,'of',EPOCHS,flush=True)
    report.update(evaluate(held_out))
    print('Evaluation',report,'of',len(held_out),flush=True)
    return call('trainer' if os.getenv('RYADOM_TRAINER') else 'owner','finish',dict(item,**report),save_adapter(m))['ready']

# Recognition keeps both models in memory while the container is warm: practice sends every take.
_models={}

def transcribe(item):
    """Ordinary GigaAM always; the person's own model too when the item names a job."""
    x,reply=features(call('worker','input',item,raw=True),item,private_key())
    if 'stock' not in _models:
        _models['stock']=load()
    out={'stock':recognize(_models['stock'],x)}
    if item.get('job'):
        if 'own' not in _models:
            _models['own']=adapt(load())
        restore_adapter(_models['own'],call('worker','model',item,raw=True))
        out['own']=recognize(_models['own'].eval(),x)
    iv=os.urandom(12)
    text=json.dumps(out,ensure_ascii=False).encode()
    return base64.b64encode(iv+AESGCM(reply).encrypt(iv,text,context(item,'result'))).decode()

def serve():
    print('Personal transcription online. Keep this window open. Ctrl+C to stop.',flush=True)
    while True:
        try:
            for item in call('worker','queue'):
                try:
                    text=transcribe(item)
                except Exception as e:
                    print('Transcription failed',type(e).__name__,flush=True)
                    text=''
                call('worker','result',item,text.encode())
        except Exception as e:
            print('Retrying',type(e).__name__,flush=True)
            time.sleep(15)
        time.sleep(6)

def review():
    jobs=call('owner','queue')
    for i,item in enumerate(jobs,1):
        print(i,item['profile'][:12],item['lang'],item['count'],'fine-tuning clips' if item.get('update') else 'confirmed clips',item['job'])
    if not jobs:
        print('No pending requests.')
        return
    choice=input('Select request number or press Return to exit: ')
    if not choice.isdigit() or not 1<=int(choice)<=len(jobs): return
    item=jobs[int(choice)-1]
    action=input(f'Type APPROVE to train GigaAM locally for {EPOCHS} epochs, REJECT to decline, or Return to cancel: ')
    if action=='REJECT':
        call('owner','reject',item)
    elif action=='APPROVE':
        manifest=call('owner','approve',item)
        try:
            ready=train(item,manifest)
        except BaseException:
            call('owner','fail',item)
            raise
        if not ready:
            print('More examples needed.')
            return
        print('Personal model saved. Open Talk on the website.')
        serve()

if __name__=='__main__':
    if sys.argv[1:]==['serve']: serve()
    else: review()
