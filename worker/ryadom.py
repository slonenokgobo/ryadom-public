"""Private Mac console. Training runs only after a manual choice."""
import base64, json, os, sys, time, tempfile
from pathlib import Path
import requests
from feature_keys import private_key, unseal, context, AESGCM

HOME = Path.home()
KEYS = Path(os.getenv('RYADOM_KEYS', HOME/'.config/ryadom-local'))
BASE = Path(os.getenv('WHISPER_TINY', KEYS/'whisper-tiny'))
site_file = KEYS/'site'
SITE = (site_file.read_text().strip() if site_file.exists() else '').rstrip('/')
URL = SITE+'/api/voice'
os.environ.update(HF_HUB_OFFLINE='1',TOKENIZERS_PARALLELISM='false')
http = requests.Session()

def call(role, op, item=None, body=None, raw=False):
    if not SITE.startswith('https://'):
        raise RuntimeError('Configure your own HTTPS site in the worker settings first.')
    params = {k:v for k,v in (item or {}).items() if k in ('profile','lang','job','clip')}
    token=(KEYS/role).read_text().strip()
    r=http.post(URL, params=dict(params,op=op), data=body, timeout=35,
                headers={'Authorization':'Bearer '+token},allow_redirects=False)
    if r.status_code != 200:
        raise RuntimeError(f'{op} failed (HTTP {r.status_code})')
    return r.content if raw else r.json()

def load(lang):
    import torch
    from transformers import WhisperProcessor, WhisperForConditionalGeneration
    torch.set_num_threads(4)
    torch.manual_seed(42)
    device='mps' if torch.backends.mps.is_available() else 'cpu'
    processor=WhisperProcessor.from_pretrained(BASE)
    processor.tokenizer.set_prefix_tokens(language=lang,task='transcribe',predict_timestamps=False)
    model=WhisperForConditionalGeneration.from_pretrained(BASE,attn_implementation='sdpa').to(device)
    model.generation_config.forced_decoder_ids=None
    return model,processor

def features(blob,item,key):
    import numpy as np
    import torch
    data=unseal(blob,item,'clip',key)
    x=np.frombuffer(data[32:],dtype='<f4').copy().reshape(1,80,3000)
    if not np.isfinite(x).all() or np.abs(x).max()>100:
        raise ValueError('Invalid feature data')
    return torch.from_numpy(x),data[:32]

def train(item,manifest):
    import torch, random
    from peft import get_peft_model,LoraConfig
    model,proc=load(item['lang'])
    m=get_peft_model(model,LoraConfig(r=8,lora_alpha=16,lora_dropout=.05,target_modules=['q_proj','v_proj']))
    key=private_key()
    feats,labels=[],[]
    for i,clip in enumerate(manifest['clips']):
        sample=dict(item,clip=clip)
        row=call('worker','sample',sample)
        feats.append(features(base64.b64decode(row['features']),sample,key)[0])
        labels.append(unseal(base64.b64decode(row['text']),sample,'label',key).decode())
        print('Downloaded',i+1,'of',len(manifest['clips']),flush=True)
        if i%80==79: time.sleep(32)
    x=torch.cat(feats)
    y=proc.tokenizer(labels,padding=True,truncation=True,max_length=400,return_tensors='pt')
    target=y.input_ids.masked_fill(y.attention_mask.eq(0),-100)[:,1:]
    opt=torch.optim.AdamW([p for p in m.parameters() if p.requires_grad],lr=.0002)
    order=list(range(len(labels)))
    rng=random.Random(42)
    m.train()
    for epoch in range(5):
        rng.shuffle(order)
        for start in range(0,len(order),4):
            idx=order[start:start+4]
            opt.zero_grad(set_to_none=True)
            loss=m(input_features=x[idx].to(m.device),labels=target[idx].to(m.device),use_cache=False).loss
            loss.backward()
            torch.nn.utils.clip_grad_norm_(m.parameters(),1,error_if_nonfinite=True)
            opt.step()
        print('Epoch',epoch+1,'of 5',flush=True)
    with tempfile.TemporaryDirectory() as d:
        m.save_pretrained(d)
        call('owner','finish',item,(Path(d)/'adapter_model.safetensors').read_bytes())

def transcribe(item):
    from peft import get_peft_model,LoraConfig,set_peft_model_state_dict
    from safetensors.torch import load as load_weights
    import torch
    weights=call('worker','model',item,raw=True)
    x,reply=features(call('worker','input',item,raw=True),item,private_key())
    model,proc=load(item['lang'])
    m=get_peft_model(model,LoraConfig(r=8,lora_alpha=16,target_modules=['q_proj','v_proj']))
    result=set_peft_model_state_dict(m,load_weights(weights))
    assert not result.unexpected_keys and not any('lora_' in k for k in result.missing_keys)
    m.eval()
    with torch.no_grad():
        ids=m.generate(x.to(m.device),language=item['lang'],task='transcribe',
                       do_sample=False,num_beams=1,max_new_tokens=90)
    text=proc.batch_decode(ids.cpu(),skip_special_tokens=True)[0].strip()[:500]
    iv=os.urandom(12)
    return base64.b64encode(iv+AESGCM(reply).encrypt(iv,text.encode(),context(item,'result'))).decode()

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
        print(i,item['profile'][:12],item['lang'],item['count'],'confirmed clips',item['job'])
    if not jobs:
        print('No pending requests.')
        return
    choice=input('Select request number or press Return to exit: ')
    if not choice.isdigit() or not 1<=int(choice)<=len(jobs): return
    item=jobs[int(choice)-1]
    action=input('Type APPROVE to run Whisper Tiny locally for 5 epochs, REJECT to decline, or Return to cancel: ')
    if action=='REJECT':
        call('owner','reject',item)
    elif action=='APPROVE':
        manifest=call('owner','approve',item)
        try:
            train(item,manifest)
        except BaseException:
            call('owner','fail',item)
            raise
        print('Personal model saved. Open Test on the website.')
        serve()

if __name__=='__main__':
    if sys.argv[1:]==['serve']: serve()
    else: review()
