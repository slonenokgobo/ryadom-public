import {validEnvelope} from './inputs.mjs'
import {createHash,timingSafeEqual} from 'node:crypto'
const hash=s=>createHash('sha256').update(s).digest('hex')
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
const json=(data,status=200)=>Response.json(data,{headers,status})
const fail=status=>{throw json({error:status},status)}
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
const languages='ru en es fr de pt it nl zh ja ko no pl sv tr ar hi'.split(' ')
const list=async(s,prefix)=>(await s.list({prefix})).blobs.map(b=>b.key)
export async function purge(store,id){
 for(const prefix of [id+'/', 'review/'+id+'/', 'listen/'+id+'/']){
  const keys=await list(store,prefix)
  for(let i=0;i<keys.length;i+=12)await Promise.all(keys.slice(i,i+12).map(k=>store.delete(k)))
 }
}
export async function voice(req,store,profiles,secrets){
 try{
  const args=new URL(req.url).searchParams
  const get=k=>args.get(k)||''
  const op=get('op'),lang=get('lang'),clip=get('clip'),job=get('job')
  const auth=req.headers.get('authorization')||''
  if(req.method!=='POST'||!/^Bearer [a-f0-9]{64}$/.test(auth))fail(401)
  const role=name=>secrets[name]?.length===64&&timingSafeEqual(Buffer.from(hash(auth.slice(7))),Buffer.from(secrets[name]))
  const owner=role('owner'),worker=role('worker')
  const id=owner||worker?get('profile'):hash(auth)
  const keys=prefix=>list(store,prefix)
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
   const queue=owner?'review/':'listen/'
   return json(await Promise.all((await keys(queue)).slice(0,100).map(k=>read(k))).then(v=>v.filter(Boolean)))
  }
  if(!/^[a-f0-9]{64}$/.test(id)||!languages.includes(lang))fail(400)
  if(!await profiles.getMetadata(id))fail(401)
  const p=id+'/'+lang+'/'
  const input=p+'features/'+clip,label=p+'label/'+clip
  const j=p+'jobs/'+job+'/',review='review/'+p+job,listen='listen/'+p+clip
  const info={profile:id,lang,job}
  const jobOk=/^\d{13}-[a-f0-9]{16}$/.test(job)
  const clipOk=uuid.test(clip)
  if(owner||worker){
   if(!jobOk)fail(400)
   const manifest=await read(j+'request')
   if(!manifest)fail(404)
   if(owner&&['approve','reject'].includes(op)){
    if(!(await put(j+'decision',{op,at:Date.now()})).modified)fail(409)
    await store.delete(review)
    return json(op==='approve'?manifest:{})
   }
   const approved=await read(j+'decision')
   if(approved?.op!=='approve')fail(403)
   if(owner&&Date.now()-approved.at>86400000)fail(409)
   if(worker&&op==='sample'&&!await present(j+'model')&&!await present(j+'failed')&&Date.now()-approved.at<=86400000&&manifest.clips.includes(clip)){
    const text=await read(label)
    if(!text)fail(404)
    return json({text,features:Buffer.from(await store.get(input,{type:'arrayBuffer'})).toString('base64')})
   }
   if(owner&&op==='finish'){
    if(await present(j+'failed'))fail(409)
    if(!(await store.set(j+'model',await body(2000000),{onlyIfNew:true})).modified)fail(409)
    return json({})
   }
   if(owner&&op==='fail'){if(!await present(j+'model'))await put(j+'failed',true);return json({})}
   if(worker&&clipOk&&(await read(listen))?.job===job){
    if(op==='model')return bytes(j+'model')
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
   if(!(await put(label,text)).modified&&await read(label)!==text)fail(409)
   return json({})
  }
  if(op==='result'&&clipOk)return json(await read(p+'result/'+clip)||{pending:true})
  if(op==='test'&&clipOk&&jobOk){
   if(!await present(j+'model')||!await present(input))fail(409)
   if(!await present(p+'result/'+clip))await put(listen,{...info,clip})
   return json({})
  }
  if(!['status','request'].includes(op))fail(403)
  const files=await keys(p)
  const clips=files.filter(k=>k.startsWith(p+'label/')).map(k=>k.split('/').pop()).sort()
  const jobs=files.filter(k=>k.endsWith('/request')).map(k=>k.split('/')[3]).sort().reverse()
  const latest=jobs[0],ready=jobs.find(v=>files.includes(p+'jobs/'+v+'/model'))
  const last=p+'jobs/'+latest+'/'
  const decision=latest&&await read(last+'decision')
  const state=!latest?'idle':ready===latest?'ready':files.includes(last+'failed')?'failed':
   decision?.op==='reject'?'rejected':decision?.op==='approve'?(Date.now()-decision.at>86400000?'failed':'training'):'pending'
  if(op==='status')return json({reference:id.slice(0,12),count:clips.length,saved:files.filter(k=>k.startsWith(p+'features/')).length,state,ready})
  if(!clips.length||state==='training')fail(409)
  let manifest=state==='pending'?await read(last+'request'):{profile:id,lang,clips,job:Date.now()+'-'+hash(clips.join()).slice(0,16)}
  // Reserve one immutable request for this snapshot, including concurrent clicks.
  if(state!=='pending'){
   const slot=p+'next/'+(latest||'first')
   await put(slot,manifest)
   manifest=await read(slot)
   await put(p+'jobs/'+manifest.job+'/request',manifest)
  }
  const ticket='review/'+p+manifest.job
  await put(ticket,{profile:id,lang,job:manifest.job,count:manifest.clips.length})
  if(await present(p+'jobs/'+manifest.job+'/decision'))await store.delete(ticket)
  return json({state:'pending'})
 }catch(e){
  if(e instanceof Response)return e
  return json({error:503},503)
 }
}
