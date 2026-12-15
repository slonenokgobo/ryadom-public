import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomBytes,randomUUID} from 'node:crypto'
import {purge,voice} from '../netlify/lib/voice.mjs'
import {copy} from '../public/studio-locales.js'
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
 const set=async(k,v,{onlyIfNew}={})=>{
  if(onlyIfNew&&map.has(k))return {modified:false}
  map.set(k,v)
  return {modified:true}
 }
 return {set,setJSON:set,get:async k=>map.get(k)??null,getMetadata:async k=>map.has(k)?{}:null,
  delete:async k=>map.delete(k),list:async({prefix})=>({blobs:[...map.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))})}
}
function fixture(){
 const profile=token(),other=token(),owner=token(),worker=token()
 const store=storage(),profiles=storage()
 const id=digest('Bearer '+profile)
 profiles.set(id,true)
 profiles.set(digest('Bearer '+other),true)
 async function api(role,op,args={},body,status=200){
  const url='https://localhost/api/voice?'+new URLSearchParams({lang:'ru',op,...args})
  const request=new Request(url,{method:'POST',headers:{authorization:'Bearer '+role},body})
  const r=await voice(request,store,profiles,{owner:digest(owner),worker:digest(worker)})
  assert.equal(r.status,status,op)
  return r
 }
 return {store,profile,other,owner,worker,api,id}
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
  if(!['ru','en'].includes(lang))assert.equal(copy[lang].split('|').length,10)
 }
})
test('approval is owner-only, bound to the reviewed snapshot, and needed before publishing and testing',async()=>{
 const {store,profile,other,owner,worker,api,id}=fixture()
 const c={clip:randomUUID()},b=envelope()
 await api(profile,'clip',c,b)
 await api(profile,'label',c,envelope(true))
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
 assert.deepEqual((await (await api(owner,'approve',j)).json()).clips,[c.clip])
 await api(owner,'approve',j,null,409)
 await api(owner,'sample',{...j,...c},null,403)
 await api(worker,'sample',{...j,...extra},null,403)
 await api(worker,'sample',{...j,...c})
 await api(profile,'finish',j,b,403)
 await api(owner,'finish',j,b)
 await api(owner,'finish',j,b,409)
 assert.equal((await (await api(profile,'status')).json()).state,'ready')
 const task={...j,...extra}
 await api(other,'test',task,null,409)
 await api(worker,'model',task,null,403)
 await api(profile,'test',task)
 await api(worker,'model',task)
 for(const role of [worker,owner,profile,other])await api(role,'audio',task,null,403)
 await api(worker,'input',task)
 for(const op of ['input','model','sample','features','pcm','queue']){
  for(const role of [profile,other])await api(role,op,task,null,403)
 }
 await api(worker,'sample',{...j,...c},null,403)
 await api(worker,'result',task,'U0VBTEVE')
 assert.deepEqual(await (await api(profile,'result',extra)).json(),{text:'U0VBTEVE'})
 assert.deepEqual(await (await api(other,'result',extra)).json(),{pending:true})
 await api(profile,'request')
 await purge(store,id)
 assert.deepEqual((await store.list({prefix:''})).blobs,[])
})
