import {register} from '../lib/registration.mjs'
import {scope} from '../lib/site.mjs'
import {purge} from '../lib/voice.mjs'
import {getStore} from '@netlify/blobs'
import {createHash} from 'node:crypto'
export const config={path:'/api/profile',rateLimit:{windowLimit:50,windowSize:60,aggregateBy:['ip']}}
export default async function handle(request){
  const reply=(status,data=null,revision='',name='')=>new Response(data,{status,headers:{
    'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
    'Content-Type':'application/octet-stream','X-Revision':revision,'X-Username':name
  }})
  const token=request.headers.get('authorization')||''
  if(!/^Bearer [a-f0-9]{64}$/.test(token))return reply(401)
  const id=createHash('sha256').update(token).digest('hex')
  const store=getStore({name:scope(request,'encrypted-profiles-v1'),consistency:'strong'})
  if(request.method==='GET'){
    const entry=await store.getWithMetadata(id,{type:'arrayBuffer'})
    return entry?reply(200,entry.data,entry.etag,entry.metadata?.name):reply(404)
  }
  if(request.method==='DELETE'){
    await purge(getStore({name:scope(request,'voice-features-v2'),consistency:'strong'}),id)
    await store.delete(id)
    return reply(204)
  }
  if(request.method!=='PUT')return reply(405)
  const data=await request.arrayBuffer()
  if(data.byteLength<29||data.byteLength>1500000)return reply(413)
  const match=request.headers.get('x-revision')
  if(!match||match.length>120)return reply(400)
  const current=await store.getMetadata(id)
  const creating=match==='new'
  if(creating?!!current:current?.etag!==match)return reply(409)
  let name=current?.metadata?.name
  const proposed=request.headers.get('x-username')
  if(creating||(!name&&proposed)){
    const names=getStore({name:scope(request,'voice-names-v1'),consistency:'strong'})
    const claimed=await register(names,id,proposed)
    if(claimed.status)return reply(claimed.status===409?412:claimed.status)
    name=claimed.name
  }
  const options=creating?{onlyIfNew:true}:{onlyIfMatch:match}
  if(name)options.metadata={name}
  const result=await store.set(id,data,options)
  return result.modified?reply(204,null,result.etag,name):reply(409)
}
