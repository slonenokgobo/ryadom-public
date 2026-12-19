import {claim,dispatch} from './modal.mjs'
import {plan,adaptiveRequest} from './adaptive.mjs'
import {minimum,updateMinimum,requiredMatches} from '../../public/training.js'
import {validEnvelope} from './inputs.mjs'
import {createHash,timingSafeEqual} from 'node:crypto'
const hash=s=>createHash('sha256').update(s).digest('hex')
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
const json=(data,status=200)=>Response.json(data,{headers,status})
const fail=status=>{throw json({error:status},status)}
// The first run needs the full minimum. Later checks may use as few as five fresh recordings.
const eligible=m=>m.clips.length>=(m.adaptive?(m.screen?minimum:5):m.base?updateMinimum:100)
const details=m=>({...m,evaluationSize:m.evaluationSize??Math.ceil(m.clips.length/5)})
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
// Russian only. Recognition and learning use GigaAM v4 on Modal.
const languages=['ru']
// Runs before the switch from Whisper trained Whisper adapters, which GigaAM cannot load. They are
// ignored, so the next run learns from every saved phrase, converted on Modal: nobody records again.
export const gigaamSince=1797707657000
const current=job=>parseInt(job,10)>=gigaamSince
// A rank-4 GigaAM adapter is about 3.2 MB; Netlify functions accept 6 MB.
const adapterLimit=5000000
const list=async(s,prefix)=>(await s.list({prefix})).blobs.map(b=>b.key)
export async function purge(store,id){
 for(const prefix of [id+'/', 'review/'+id+'/', 'cloud-review/'+id+'/', 'listen/'+id+'/']){
  const keys=await list(store,prefix)
  for(let i=0;i<keys.length;i+=12)await Promise.all(keys.slice(i,i+12).map(k=>store.delete(k)))
 }
}
export async function voice(req,store,profiles,secrets,send){
 try{
  const args=new URL(req.url).searchParams
  const get=k=>args.get(k)||''
  const op=get('op'),lang=get('lang'),clip=get('clip'),job=get('job')
  const auth=req.headers.get('authorization')||''
  if(req.method!=='POST'||!/^Bearer [a-f0-9]{64}$/.test(auth))fail(401)
  const role=name=>secrets[name]?.length===64&&timingSafeEqual(Buffer.from(hash(auth.slice(7))),Buffer.from(secrets[name]))
  const owner=role('owner'),worker=role('worker')
  const trainer=send?role('trainer'):owner
  const id=owner||worker||trainer?get('profile'):hash(auth)
  if(op==='claim'){
   if(!send||!role('dispatcher'))fail(403)
   const item=await claim(store,await req.text())
   if(!item)fail(409)
   return json(item)
  }
  if(send&&['request','test'].includes(op)&&get('consent')!=='modal-v1')fail(409)
  const keys=prefix=>list(store,prefix)
  // A verified model first, then a passed candidate, then any trained adapter.
  const usableFile=async dir=>{for(const f of ['validated','candidate','adapter'])if(await store.getMetadata(dir+f))return f;return ''}
  const read=k=>store.get(k,{type:'json'})
  const present=async k=>!!await store.getMetadata(k)
  const put=async(k,data)=>store.setJSON(k,data,{onlyIfNew:true})
  const body=async limit=>{
   const b=await req.arrayBuffer()
   if(!b.byteLength||b.byteLength>limit)fail(413)
   return b
  }
  const bytes=async k=>{
   const b=await store.get(k,{type:'arrayBuffer'})
   if(!b)fail(404)
   return new Response(b,{headers})
  }
  if(op==='queue'){
   if(!owner&&!worker)fail(403)
   const queue=owner?(send?'cloud-review/':'review/'):'listen/'
   return json(await Promise.all((await keys(queue)).slice(0,100).map(k=>read(k))).then(v=>v.filter(Boolean)))
  }
  if(!/^[a-f0-9]{64}$/.test(id)||!languages.includes(lang))fail(400)
  if(!await profiles.getMetadata(id))fail(401)
  const p=id+'/'+lang+'/'
  const input=p+'features/'+clip,label=p+'label/'+clip
  const j=p+'jobs/'+job+'/',review=(send?'cloud-review/':'review/')+p+job,listen='listen/'+p+clip
  const info={profile:id,lang,job}
  const jobOk=/^\d{13}-[a-f0-9]{16}$/.test(job)
  const clipOk=uuid.test(clip)
  // Ordinary GigaAM, before or beside a personal model: the queued entry names no job.
  if(worker&&!job&&clipOk){
   const entry=await read(listen)
   if(!entry||entry.job)fail(403)
   if(op==='input')return bytes(input)
   if(op==='result'){
    const text=(await req.text()).trim()
    if(text.length>4096||!/^[a-zA-Z0-9+/=]*$/.test(text))fail(400)
    await put(p+'result/'+clip,{text})
    await store.delete(listen)
    return json({})
   }
   fail(403)
  }
  if(owner||worker||trainer){
   if(!jobOk)fail(400)
   const manifest=await read(j+'request')
   if(!manifest)fail(404)
   if(owner&&['approve','reject'].includes(op)){
    if(send&&(!manifest.cloud||get('review')!=='modal-v1'))fail(409)
    if(op==='approve'&&!eligible(manifest))fail(409)
    if(!(await put(j+'decision',{op,at:Date.now()})).modified)fail(409)
    await store.delete(review)
    if(send&&op==='approve'){
     try{await dispatch(store,info,send)}
     catch{await put(j+'failed',true);fail(503)}
     return json({started:true})
    }
    return json(op==='approve'?details(manifest):{})
   }
   const approved=await read(j+'decision')
   if(approved?.op!=='approve')fail(403)
   if(trainer&&Date.now()-approved.at>86400000)fail(409)
   if(send&&trainer&&op==='manifest'&&manifest.cloud){
    if(await present(j+'failed')||await present(j+'validated')||await present(j+'more'))fail(409)
    return json(details(manifest))
   }
   if(worker&&['base','sample'].includes(op)){
    if(Date.now()-approved.at>86400000||await present(j+'validated')||await present(j+'more')||await present(j+'failed'))fail(403)
    if(op==='base'&&manifest.base){
     return bytes(p+'jobs/'+manifest.base+(manifest.candidate?'/candidate':'/validated'))
    }
    if(op!=='sample'||!manifest.clips.includes(clip))fail(403)
    const text=await read(label)
    if(!text)fail(404)
    return json({text,features:Buffer.from(await store.get(input,{type:'arrayBuffer'})).toString('base64')})
   }
   if(trainer&&op==='finish'){
    if(!eligible(manifest)||await present(j+'failed')||await present(j+'more')||await present(j+'validated'))fail(409)
    const size=details(manifest).evaluationSize
    const score=Number(get('matches'))
    if(!/^\d+$/.test(get('matches'))||score>size)fail(400)
    const report={score,size,at:Date.now()}
    for(const [name,max] of [['wordScore',100],['warnings',size],['baseline',5]]){
     if(!args.has(name))continue
     if(!/^\d+$/.test(get(name))||Number(get(name))>max)fail(400)
     report[name]=Number(get(name))
    }
    report.passed=score>=requiredMatches(size)&&!report.warnings
    if(manifest.previousScore!=null&&!report.passed)report.stalled=score/size<=manifest.previousScore
    if(manifest.adaptive&&report.passed&&!manifest.candidate){
     const weights=await body(adapterLimit)
     await store.set(j+'candidate',weights,{onlyIfNew:true})
    }
    if(!report.passed||(manifest.adaptive&&!manifest.candidate)){
     // Keep a trained adapter that did not pass: Talk can still use it to pick the closest saved phrase.
     if(!report.passed&&!manifest.evaluateOnly)await store.set(j+'adapter',await body(adapterLimit),{onlyIfNew:true})
     if(!(await put(j+'more',report)).modified)fail(409)
     return json({ready:false})
    }
    const weights=manifest.candidate?await store.get(p+'jobs/'+manifest.candidate+'/candidate',{type:'arrayBuffer'}):await body(adapterLimit)
    if(!weights)fail(409)
    await put(j+'report',report)
    if(!(await store.set(j+'validated',weights,{onlyIfNew:true})).modified)fail(409)
    return json({ready:true})
   }
   if(trainer&&op==='fail'){if(!await present(j+'validated'))await put(j+'failed',true);return json({})}
   if(worker&&clipOk&&(await read(listen))?.job===job){
    if(op==='model')return bytes(j+(await usableFile(j)))
    if(op==='input')return bytes(input)
    if(op==='result'){
     const text=(await req.text()).trim()
     if(text.length>4096||!/^[a-zA-Z0-9+/=]*$/.test(text))fail(400)
     await put(p+'result/'+clip,{text})
     await store.delete(listen)
     return json({})
    }
   }
   fail(403)
  }
  if(op==='clip'&&clipOk){
   const b=await body(1000000)
   if(!validEnvelope(b,'clip'))fail(400)
   const saved=await store.set(input,b,{onlyIfNew:true})
   if(!saved.modified){
    const existing=await store.get(input,{type:'arrayBuffer'})
    if(!existing||!Buffer.from(existing).equals(Buffer.from(b)))fail(409)
   }
   return json({})
  }
  if(op==='label'&&clipOk){
   const b=await body(1380)
   if(!validEnvelope(b,'label')||!await present(input))fail(400)
   const text=Buffer.from(b).toString('base64')
   // Publish the label last. A missing source means legacy practice data to the planner.
   const source=get('source')
   if(['practice','picked','talk'].includes(source)){
    const existing=await read(label)
    if(existing&&existing!==text)fail(409)
    await put(p+'source/'+source+'/'+clip,true)
   }
   if(!(await put(label,text)).modified&&await read(label)!==text)fail(409)
   return json({})
  }
  // Recordings of saved phrases, encrypted in the browser with a key derived from the profile key.
  // Only the profile can store, play or delete them. Service roles never reach this branch.
  const recording=p+'recordings/'+clip
  if(op==='keep'&&clipOk){
   const b=await body(1000000)
   if(b.byteLength<29)fail(400)
   const saved=await store.set(recording,b,{onlyIfNew:true})
   if(!saved.modified){
    const existing=await store.get(recording,{type:'arrayBuffer'})
    if(!existing||!Buffer.from(existing).equals(Buffer.from(b)))fail(409)
   }
   return json({})
  }
  if(op==='play'&&clipOk)return await bytes(recording)
  if(op==='forget'&&clipOk){await store.delete(recording);return json({})}
  if(op==='result'&&clipOk)return json(await read(p+'result/'+clip)||{pending:true})
  // Every take is recognised by ordinary GigaAM, and by the person's own model when a job is named.
  if(op==='test'&&clipOk&&(jobOk||!job)){
   if(job&&(!current(job)||!await usableFile(j))||!await present(input))fail(409)
   if(!await present(p+'result/'+clip)){
    const item=job?{...info,clip}:{profile:id,lang,clip}
    if((await put(listen,item)).modified&&send){
     try{await dispatch(store,item,send)}
     catch{await store.delete(listen);fail(503)}
    }
   }
   return json({})
  }
  if(!['status','request','history'].includes(op))fail(403)
  const files=await keys(p)
  const labels=files.filter(k=>k.startsWith(p+'label/')).map(k=>k.split('/').pop()).sort()
  const from=kind=>new Set(files.filter(k=>k.startsWith(p+'source/'+kind+'/')).map(k=>k.split('/').pop()))
  // Talk text saved as it was offered, without a tap or an edit, may not be what was said: never train on it.
  const unchecked=from('talk'),picked=from('picked')
  const clips=labels.filter(k=>!unchecked.has(k)),testable=k=>!picked.has(k)
  const jobs=files.filter(k=>k.endsWith('/request')).map(k=>k.split('/')[3]).filter(current).sort().reverse()
  const latest=jobs[0],ready=jobs.find(v=>files.includes(p+'jobs/'+v+'/validated'))
  const last=p+'jobs/'+latest+'/'
  const decision=latest&&await read(last+'decision')
  let state=!latest?'idle':ready===latest?'ready':files.includes(last+'more')?'more':files.includes(last+'failed')?'failed':
   decision?.op==='reject'?'rejected':decision?.op==='approve'?(Date.now()-decision.at>86400000?'failed':'training'):'pending'
  // Older requests may have been created before the minimum was enforced.
  if(state==='pending'){
   const pending=await read(last+'request')
   if(!eligible(pending)||(send&&!pending.cloud))state='idle'
  }
  if(files.includes(last+'model'))state='idle'
  // The validated snapshot includes every earlier batch, including verification clips.
  const prior=ready&&await read(p+'jobs/'+ready+'/request')
  const completed=jobs.find(v=>files.includes(p+'jobs/'+v+'/more')||v===ready)
  const path=p+'jobs/'+completed+'/'
  const previous=completed===ready?prior:await read(path+'request')
  const result=completed&&await read(path+(completed===ready?'report':'more'))
  const report=result?.size?result:null
  const lastBatch=report?previous:prior
  let attempt=completed===ready?null:report
  // Talk uses the best model, not the newest: a later run on poor data can do worse than an earlier one.
  const kept=ready?[]:jobs.filter(v=>files.includes(p+'jobs/'+v+'/candidate')||files.includes(p+'jobs/'+v+'/adapter'))
  const rank=r=>r?.size?[r.score/r.size,r.wordScore??0]:[-1,-1]
  let usable=ready||null,best
  // Bound concurrent reads without dropping older models. Newest wins a tie.
  for(let i=0;i<kept.length;i+=8){
   const batch=kept.slice(i,i+8)
   const reports=await Promise.all(batch.map(v=>read(p+'jobs/'+v+'/more')))
   for(const [index,report] of reports.entries()){
    const score=rank(report)
    if(!best||score[0]>best[0]||(score[0]===best[0]&&score[1]>best[1])){
     best=score
     usable=batch[index]
    }
   }
  }
  // Runs from before adapters were kept left nothing for Talk, and a first check of stock Whisper alone
  // (from when it ran at 5 recordings) trained nothing. Train on the recordings already saved instead,
  // so nobody records extra. A training run keeps its adapter, so this cannot repeat.
  const rerun=!usable&&!!attempt&&!previous?.candidate
  if(rerun)attempt=null
  const {fresh,goal,remaining,confirm}=plan(clips,ready,rerun?null:lastBatch,attempt,testable)
  if(confirm&&state==='more')state='confirm'
  if(op==='history')return json(await Promise.all(jobs.slice(0,20).map(async v=>{
   const d=p+'jobs/'+v+'/',has=f=>files.includes(d+f)
   const m=await read(d+'request'),r=await read(d+(has('report')?'report':'more'))
   const holdout=new Set(m?.holdout||[])
   const status=has('validated')?'passed':has('more')?'done':has('failed')?'failed':state==='training'&&v===latest?'training':'stopped'
   return {at:parseInt(v,10),status,check:!!m?.evaluateOnly,trained:m?.evaluateOnly?0:(m?.clips||[]).filter(k=>!holdout.has(k)).length,
    tested:holdout.size,result:r?.size?r:null,finished:r?.at||null,inUse:v===usable,
    fromTalk:(m?.clips||[]).filter(k=>picked.has(k)).length}
  })))
  if(op==='status')return json({reference:id.slice(0,12),count:labels.length,newCount:fresh.length,
   goal,remaining,report:rerun?null:report,confirm,saved:files.filter(k=>k.startsWith(p+'features/')).length,state,ready,usable})
  if(remaining||state==='training')fail(409)
  let manifest=state==='pending'?await read(last+'request'):{
   profile:id,lang,cloud:!!send,job:Math.max(Date.now(),latest?parseInt(latest,10)+1:0)+'-'+hash(fresh.join()).slice(0,16),
   ...adaptiveRequest(clips,ready,prior,rerun?null:lastBatch,attempt,testable)
  }
  // Reserve one immutable request for this snapshot, including concurrent clicks.
  if(state!=='pending'){
   const slot=p+'next/'+(latest||'gigaam')
   await put(slot,manifest)
   manifest=await read(slot)
   await put(p+'jobs/'+manifest.job+'/request',manifest)
  }
  // In production a request starts training at once. The recording minimums above bound the cost,
  // and the decision is written once, so concurrent taps dispatch a single run.
  if(send){
   const dir=p+'jobs/'+manifest.job+'/'
   if(!(await put(dir+'decision',{op:'approve',at:Date.now(),auto:true})).modified)return json({state:'training'})
   await store.delete('cloud-review/'+p+manifest.job)
   try{await dispatch(store,{profile:id,lang,job:manifest.job},send)}
   catch{await put(dir+'failed',true);fail(503)}
   return json({state:'training'})
  }
  const ticket='review/'+p+manifest.job
  await put(ticket,{profile:id,lang,job:manifest.job,count:manifest.clips.length,update:!!ready,check:manifest.evaluateOnly})
  if(await present(p+'jobs/'+manifest.job+'/decision'))await store.delete(ticket)
  return json({state:'pending'})
 }catch(e){
  if(e instanceof Response)return e
  return json({error:503},503)
 }
}
