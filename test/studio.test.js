import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomBytes,randomUUID} from 'node:crypto'
import {purge,voice} from '../netlify/lib/voice.mjs'
import {welcome,adaptive,copy,guide,coaching,practiceActions} from '../public/studio-locales.js'
import {packs} from '../public/packs.js'
const digest=t=>createHash('sha256').update(t).digest('hex')
function envelope(label=false,value=1){
 const bytes=new Uint8Array(label?436:960452)
 bytes.set(new TextEncoder().encode('RYADOM02'))
 bytes[8]=value
 return bytes
}
const token=()=>randomBytes(32).toString('hex')
function storage(){
 const map=new Map()
 const set=async(k,v,{onlyIfNew,onlyIfMatch}={})=>{
  if(onlyIfMatch&&onlyIfMatch!==JSON.stringify(map.get(k)))return {modified:false}
  if(onlyIfNew&&map.has(k))return {modified:false}
  map.set(k,v)
  return {modified:true}
 }
 return {set,setJSON:set,getWithMetadata:async k=>map.has(k)?{data:map.get(k),etag:JSON.stringify(map.get(k))}:null,get:async k=>map.get(k)??null,getMetadata:async k=>map.has(k)?{}:null,
  delete:async k=>map.delete(k),list:async({prefix})=>({blobs:[...map.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))})}
}
function fixture(send){
 const trainer=token(),dispatcher=token()
 const profile=token(),other=token(),owner=token(),worker=token()
 const store=storage(),profiles=storage()
 const id=digest('Bearer '+profile)
 profiles.set(id,true)
 profiles.set(digest('Bearer '+other),true)
 async function api(role,op,args={},body,status=200){
  const url='https://localhost/api/voice?'+new URLSearchParams({lang:'ru',op,...args})
  const request=new Request(url,{method:'POST',headers:{authorization:'Bearer '+role},body})
  const r=await voice(request,store,profiles,{owner:digest(owner),worker:digest(worker),trainer:digest(trainer),dispatcher:digest(dispatcher)},send)
  assert.equal(r.status,status,op)
  return r
 }
 return {store,profile,other,owner,worker,api,id,trainer,dispatcher}
}
test('clips require a profile and explicit labels. Upload retries are idempotent and scope is per language and profile',async()=>{
 const {profile,other,api}=fixture()
 const c={clip:randomUUID()},bytes=envelope()
 await api(token(),'clip',c,bytes,401)
 await api(profile,'clip',c,new Uint8Array(5),400)
 await api(profile,'clip',c,new Uint8Array(960452),400)
 await api(profile,'clip',c,new Uint8Array(32000),400)
 await api(profile,'clip',c,bytes)
 await api(profile,'clip',c,bytes)
 await api(profile,'clip',c,envelope(false,2),409)
 await api(profile,'request',{},null,409)
 await api(other,'label',c,envelope(true),400)
 await api(profile,'label',c,'Cleartext',400)
 await api(profile,'label',c,envelope(true))
 await api(profile,'label',c,envelope(true))
 await api(profile,'label',c,envelope(true,2),409)
 assert.equal((await (await api(profile,'status')).json()).saved,1)
 for(const lang of Object.keys(packs)){
  const r=await (await api(profile,'status',{lang})).json()
  assert.equal(r.count,lang==='ru'?1:0)
  assert.equal(adaptive[lang].length,6)
  assert.equal(welcome[lang].length,3)
  assert.ok(welcome[lang].every(s=>s.trim()))
  assert.equal(coaching[lang].length,5)
  assert.equal(practiceActions[lang].length,2)
  assert.ok(guide[lang][0].includes('10')&&guide[lang][1])
  if(!['ru','en'].includes(lang))assert.equal(copy[lang].split('|').length,10)
 }
})
test('approval is owner-only, bound to the reviewed snapshot, and needed before publishing and testing',async()=>{
 const {store,profile,other,owner,worker,api,id}=fixture()
 const c={clip:randomUUID()},b=envelope()
 await api(profile,'clip',c,b)
 await api(profile,'label',c,envelope(true))
 const clips=[c.clip]
 for(let i=1;i<100;i++){
  if(i===4)await api(profile,'request',{},null,409)
  const clip=randomUUID()
  clips.push(clip)
  await store.set(id+'/ru/features/'+clip,b)
  await api(profile,'label',{clip},envelope(true))
 }
 await Promise.all([api(profile,'request'),api(profile,'request')])
 const q=await (await api(owner,'queue')).json()
 assert.equal(q.length,1)
 const j=q[0]
 await api(profile,'queue',{},null,403)
 await api(profile,'approve',j,null,403)
 await api(worker,'approve',j,null,403)
 await api(owner,'finish',j,b,403)
 await api(profile,'test',{...j,...c},null,409)
 const extra={clip:randomUUID()}
 await api(profile,'clip',extra,b)
 await api(profile,'label',extra,envelope(true))
 assert.deepEqual((await (await api(owner,'approve',j)).json()).clips,clips.sort())
 await api(owner,'approve',j,null,409)
 await api(owner,'sample',{...j,...c},null,403)
 await api(worker,'sample',{...j,...extra},null,403)
 await api(worker,'sample',{...j,...c})
 await api(profile,'finish',j,b,403)
 await api(owner,'finish',j,b,400)
 await api(owner,'finish',{...j,matches:21},b,400)
 await api(owner,'finish',{...j,matches:16},b)
 await api(owner,'finish',{...j,matches:16},b,409)
 const confirming=await (await api(profile,'status')).json()
 assert.equal(confirming.state,'confirm')
 // A passed but unconfirmed candidate already serves Talk, which picks the closest saved phrase.
 assert.equal(confirming.usable,j.job)
 assert.equal(confirming.ready,undefined)
 await api(profile,'test',{...j,...c})
 for(let i=0;i<4;i++)await store.set(id+'/ru/label/'+randomUUID(),'label')
 await api(profile,'request')
 const [verified]=await (await api(owner,'queue')).json()
 const confirmation=await (await api(owner,'approve',verified)).json()
 assert.equal(confirmation.evaluateOnly,true)
 assert.equal(confirmation.clips.length,5)
 assert.ok(confirmation.clips.every(k=>!clips.includes(k)))
 await api(owner,'finish',{...verified,matches:4},'ignored')
 assert.equal((await (await api(profile,'status')).json()).state,'ready')
 const task={...verified,...extra}
 await api(other,'test',task,null,409)
 await api(worker,'model',task,null,403)
 await api(profile,'test',task)
 assert.deepEqual(new Uint8Array(await (await api(worker,'model',task)).arrayBuffer()),b)
 for(const role of [worker,owner,profile,other])await api(role,'audio',task,null,403)
 await api(worker,'input',task)
 for(const op of ['input','model','sample','features','pcm','queue']){
  for(const role of [profile,other])await api(role,op,task,null,403)
 }
 await api(worker,'sample',{...j,...c},null,403)
 await api(worker,'result',task,'U0VBTEVE')
 assert.deepEqual(await (await api(profile,'result',extra)).json(),{text:'U0VBTEVE'})
 assert.deepEqual(await (await api(other,'result',extra)).json(),{pending:true})
 await api(profile,'request',{},null,409)
 await purge(store,id)
 assert.deepEqual((await store.list({prefix:''})).blobs,[])
})
test('verification scales with the snapshot. A low score is not verified but keeps its adapter for phrase matching',async()=>{
 const {profile,owner,store,id,api}=fixture()
 const c={clip:randomUUID()}
 await api(profile,'clip',c,envelope())
 for(let i=0;i<101;i++)await store.set(id+'/ru/label/'+randomUUID(),'example')
 await api(profile,'request')
 const [j]=await (await api(owner,'queue')).json()
 const manifest=await (await api(owner,'approve',j)).json()
 assert.equal(manifest.evaluationSize,21)
 await api(owner,'finish',{...j,matches:16},'weights')
 const status=await (await api(profile,'status')).json()
 assert.equal(status.state,'more')
 assert.ok(!status.ready)
 assert.equal(status.usable,j.job)
 assert.equal(Buffer.from(await store.get(id+'/ru/jobs/'+j.job+'/adapter')).toString(),'weights')
 await api(profile,'test',{...j,...c})
 await api(owner,'finish',{...j,matches:17},'weights',409)
})
test('a run from before adapters were kept is retrained once on the saved recordings',async()=>{
 const {profile,owner,store,id,api}=fixture()
 for(let i=0;i<60;i++)await store.set(id+'/ru/label/'+randomUUID(),'example')
 await api(profile,'request')
 const [j]=await (await api(owner,'queue')).json()
 await api(owner,'approve',j)
 await api(owner,'finish',{...j,matches:0},'weights')
 // Simulate the old server, which dropped the adapter of a failed check.
 await store.delete(id+'/ru/jobs/'+j.job+'/adapter')
 let status=await (await api(profile,'status')).json()
 assert.equal(status.usable,null)
 assert.equal(status.remaining,0)
 await api(profile,'request')
 const [again]=await (await api(owner,'queue')).json()
 const manifest=await (await api(owner,'approve',again)).json()
 assert.equal(manifest.clips.length,60)
 assert.equal(manifest.evaluateOnly,false)
 await api(owner,'finish',{...again,matches:0},'weights')
 status=await (await api(profile,'status')).json()
 assert.equal(status.usable,again.job)
 // With an adapter kept, the usual rule applies: new recordings before the next run.
 assert.ok(status.remaining>0)
})
test('fine-tuning uses only new examples, preserves the last good model and carries over late clips',async()=>{
 const {profile,owner,worker,store,id,api}=fixture()
 const add=async n=>{
  const clips=Array.from({length:n},()=>randomUUID())
  for(const clip of clips)await store.set(id+'/ru/label/'+clip,'example')
  return clips.sort()
 }
 const request=async()=>{
  await api(profile,'request')
  return (await (await api(owner,'queue')).json())[0]
 }
 const status=async()=>await (await api(profile,'status')).json()
 const initial=await add(100)
 const start=await request()
 await api(owner,'approve',start)
 await api(owner,'finish',{...start,matches:17},'first')
 await add(5)
 const first=await request()
 await api(owner,'approve',first)
 await api(owner,'finish',{...first,matches:5},'unused')
 const fresh=await add(9)
 assert.equal((await status()).newCount,9)
 await api(profile,'request',{},null,409)
 fresh.push(...await add(1))
 const next=await request()
 assert.equal(next.count,10)
 assert.equal((await status()).state,'pending')
 await api(worker,'base',next,null,403)
 const m=await (await api(owner,'approve',next)).json()
 assert.deepEqual(m.clips,fresh.sort())
 assert.equal(m.evaluationSize,5)
 assert.equal(await (await api(worker,'base',next)).text(),'first')
 await api(worker,'sample',{...next,clip:initial[0]},null,403)
 await api(owner,'finish',{...next,matches:1},'bad')
 assert.equal((await status()).ready,first.job)
 await api(worker,'base',next,null,403)
 await api(profile,'request',{},null,409)
 await add(15)
 const retry=await request()
 await api(owner,'approve',retry)
 await api(owner,'finish',{...retry,matches:5},'second')
 await add(5)
 const confirm=await request()
 await api(owner,'approve',confirm)
 await add(1)
 await api(owner,'finish',{...confirm,matches:4},'unused')
 assert.equal((await status()).newCount,1)
 assert.equal((await status()).ready,confirm.job)
 await add(9)
 const third=await request()
 await api(owner,'approve',third)
 assert.equal(await (await api(worker,'base',third)).text(),'second')
})
test('Modal jobs require renewed consent, start on request, use single-use dispatch and distinct credentials',async()=>{
 const jobs=[]
 const {store,profile,owner,worker,trainer,dispatcher,api,id}=fixture(async ticket=>{
  await api(profile,'claim',{},ticket,403)
  const task=await (await api(dispatcher,'claim',{},ticket)).json()
  await api(dispatcher,'claim',{},ticket,409)
  jobs.push(task)
 })
 for(let i=0;i<100;i++)await store.set(id+'/ru/label/'+randomUUID(),'label')
 const consent='modal-v1'
 await api(profile,'request',{},null,409)
 assert.equal((await (await api(profile,'request',{consent})).json()).state,'training')
 // Training starts without a manual review. A repeated tap starts nothing more.
 assert.deepEqual(await (await api(owner,'queue')).json(),[])
 assert.equal(jobs.length,1)
 const job=jobs[0]
 await api(profile,'request',{consent},null,409)
 await api(owner,'approve',{...job,review:consent},null,409)
 assert.equal((await (await api(profile,'status')).json()).state,'training')
 assert.equal(jobs.length,1)
 await api(worker,'manifest',jobs[0],null,403)
 assert.equal((await (await api(trainer,'manifest',jobs[0])).json()).evaluationSize,20)
 await api(owner,'finish',{...job,matches:17},'weights',403)
 await api(trainer,'finish',{...job,matches:17},'weights')
 const clip=randomUUID()
 await api(profile,'clip',{clip},envelope())
 // A passed candidate already serves Talk before it is confirmed.
 const early=randomUUID()
 await api(profile,'clip',{clip:early},envelope())
 await api(profile,'test',{...job,clip:early,consent})
 assert.equal(jobs.length,2)
 assert.equal(jobs[1].clip,early)
 for(let i=0;i<5;i++)await store.set(id+'/ru/label/'+randomUUID(),'label')
 await api(profile,'request',{consent})
 const second=jobs[2]
 await api(trainer,'finish',{...second,matches:4},'weights')
 const task={...second,clip}
 await api(profile,'test',task,null,409)
 await api(profile,'test',{...task,consent})
 await api(profile,'test',{...task,consent})
 assert.equal(jobs.length,4)
 assert.equal(jobs[3].clip,clip)
 await api(worker,'result',jobs[3],'YWJj')
 await purge(store,id)
 assert.deepEqual((await store.list({prefix:''})).blobs,[])
})
test('the first run trains at ten recordings, then adaptive thresholds, fresh holdouts and negation guard',async()=>{
 for(const [score,warnings,goal] of [[0,0,15],[1,0,15],[2,0,10],[3,0,5],[4,1,5],[4,0,5]]){
  const {profile,owner,store,id,api}=fixture()
  const add=async n=>{
   const keys=Array.from({length:n},()=>randomUUID())
   for(const k of keys)await store.set(id+'/ru/label/'+k,'label')
   return keys
  }
  const screen=async()=>{
   await api(profile,'request')
   const [job]=await (await api(owner,'queue')).json()
   return (await api(owner,'approve',job)).json()
  }
  await add(9)
  await api(profile,'request',{},null,409)
  await add(1)
  const first=await screen()
  assert.equal(first.evaluateOnly,false)
  assert.equal(first.holdout.length,5)
  await api(owner,'finish',{...first,matches:score,wordScore:70,warnings},'weights')
  const status=await (await api(profile,'status')).json()
  assert.equal(status.remaining,goal)
  assert.equal(status.report.wordScore,70)
  assert.equal(status.confirm,score===4&&!warnings)
  const fresh=await add(goal-1)
  await api(profile,'request',{},null,409)
  fresh.push(...await add(1))
  const next=await screen()
  assert.equal(next.evaluateOnly,status.confirm)
  assert.ok(next.holdout.every(k=>fresh.includes(k)))
  assert.equal(next.clips.length,status.confirm?5:goal+10)
 }
})
test('a stock-only check from the old five-recording start is followed by training at ten in total',async()=>{
 const {profile,owner,store,id,api}=fixture()
 const add=async n=>{for(let i=0;i<n;i++)await store.set(id+'/ru/label/'+randomUUID(),'label')}
 // The request the old server wrote for five recordings: a check of stock Whisper, nothing trained.
 await add(5)
 const job=Date.now()+'-0000000000000000',clips=(await store.list({prefix:id+'/ru/label/'})).blobs.map(b=>b.key.split('/').pop()).sort()
 await store.setJSON(id+'/ru/jobs/'+job+'/request',{profile:id,lang:'ru',job,clips,snapshot:clips,holdout:clips,evaluationSize:5,evaluateOnly:true,screen:true,adaptive:true})
 await store.setJSON(id+'/ru/jobs/'+job+'/decision',{op:'approve',at:Date.now()})
 await store.setJSON(id+'/ru/jobs/'+job+'/more',{score:2,size:5,passed:false})
 await add(3)
 let status=await (await api(profile,'status')).json()
 assert.equal(status.usable,null)
 assert.equal(status.report,null)
 assert.equal(status.remaining,2)
 await add(2)
 await api(profile,'request')
 const [next]=await (await api(owner,'queue')).json()
 const manifest=await (await api(owner,'approve',next)).json()
 assert.equal(manifest.clips.length,10)
 assert.equal(manifest.evaluateOnly,false)
})
test('60-clip intake uses 48 for fitting, then verifies on fresh recordings only',async()=>{
 const {profile,owner,store,id,api}=fixture()
 const add=async count=>{
  const clips=Array.from({length:count},()=>randomUUID())
  for(const clip of clips)await store.set(id+'/ru/label/'+clip,'example')
  return clips.sort()
 }
 const run=async()=>{
  await api(profile,'request')
  const [job]=await (await api(owner,'queue')).json()
  return (await api(owner,'approve',job)).json()
 }
 await add(60)
 const first=await run()
 assert.equal(first.screen,true)
 assert.equal(first.clips.length-first.holdout.length,48)
 assert.equal(first.evaluationSize,12)
 const finish=(m,matches)=>api(owner,'finish',{job:m.job,profile:id,matches,wordScore:10,baseline:0},'model')
 await finish(first,1)
 const status=async()=>await (await api(profile,'status')).json()
 assert.equal((await status()).remaining,15)
 const fresh=await add(15)
 const next=await run()
 assert.equal(next.clips.length,75)
 assert.deepEqual(next.holdout,fresh)
 await finish(next,1)
 assert.equal((await status()).report.stalled,true)
})
test('recordings are private to their profile and can be played back and deleted',async()=>{
 const {profile,other,owner,worker,api,store,id}=fixture()
 const c={clip:randomUUID()},bytes=randomBytes(4000)
 await api(profile,'keep',{clip:'x'},bytes,403)
 await api(profile,'keep',c,new Uint8Array(10),400)
 await api(profile,'keep',c,bytes)
 await api(profile,'keep',c,bytes)
 await api(profile,'keep',c,randomBytes(4000),409)
 assert(await store.getMetadata(id+'/ru/recordings/'+c.clip))
 const r=await api(profile,'play',c)
 assert.deepEqual(Buffer.from(await r.arrayBuffer()),bytes)
 await api(profile,'play',{...c,lang:'en'},null,404)
 await api(other,'play',c,null,404)
 for(const role of [owner,worker])assert.notEqual((await api(role,'play',{...c,profile:id},null,400)).status,200)
 assert.equal((await (await api(profile,'status')).json()).count,0)
 await api(profile,'forget',c)
 await api(profile,'play',c,null,404)
 await api(profile,'keep',c,bytes)
 await purge(store,id)
 assert.equal((await store.list({prefix:id})).blobs.length,0)
})
test('Talk uses the best kept model, not the newest, and the history lists every run',async()=>{
 const {profile,owner,store,id,api}=fixture()
 const add=async n=>{for(let i=0;i<n;i++)await store.set(id+'/ru/label/'+randomUUID(),'label')}
 const run=async(matches,wordScore)=>{
  await api(profile,'request')
  const [j]=await (await api(owner,'queue')).json()
  await api(owner,'approve',j)
  await api(owner,'finish',{...j,matches,wordScore},'weights')
  return j.job
 }
 await add(10)
 const good=await run(3,58)
 await add(15)
 const worse=await run(0,0)
 const status=await (await api(profile,'status')).json()
 assert.equal(status.usable,good)
 const runs=await (await api(profile,'history')).json()
 assert.deepEqual(runs.map(r=>r.at),[parseInt(worse),parseInt(good)])
 assert.deepEqual(runs.map(r=>r.inUse),[false,true])
 assert.equal(runs[1].trained,5)
 assert.equal(runs[1].tested,5)
 assert.equal(runs[1].result.score,3)
 assert.ok(runs[1].result.at>0)
})
test('Talk text saved as offered is never used; a tapped Talk phrase trains but never tests',async()=>{
 const {profile,owner,id,api,store}=fixture()
 const save=async source=>{
  const clip=randomUUID()
  await api(profile,'clip',{clip},envelope())
  await api(profile,'label',{clip,...(source?{source}:{})},envelope(true))
  return clip
 }
 const practice=[]
 for(let i=0;i<5;i++)practice.push(await save('practice'))
 const picked=[]
 for(let i=0;i<5;i++)picked.push(await save('picked'))
 const offered=[]
 for(let i=0;i<3;i++)offered.push(await save('talk'))
 let status=await (await api(profile,'status')).json()
 assert.equal(status.count,13)
 assert.equal(status.remaining,0)
 await api(profile,'request')
 const [j]=await (await api(owner,'queue')).json()
 const m=await (await api(owner,'approve',j)).json()
 assert.equal(m.clips.length,10)
 assert.ok(offered.every(k=>!m.clips.includes(k)))
 assert.ok(m.holdout.every(k=>practice.includes(k)))
 assert.equal(m.holdout.length,5)
 await api(owner,'finish',{...j,matches:2},'weights')
 // Fifteen more are needed, at least five of them checkable by their own text.
 for(let i=0;i<15;i++)await save('picked')
 status=await (await api(profile,'status')).json()
 assert.equal(status.remaining,5)
 await save()
 status=await (await api(profile,'status')).json()
 assert.equal(status.remaining,4)
 assert.ok(await store.get(id+'/ru/source/talk/'+offered[0]))
})
