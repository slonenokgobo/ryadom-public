import {labels} from './username.js'
import {lang,t} from './language.js'
const enc=new TextEncoder()
const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('')
export const newCode=()=>hex(crypto.getRandomValues(new Uint8Array(20)))
export async function connect(code,create=false,initial=[],name=''){
  if(!/^[a-f0-9]{40}$/.test(code))throw Error(t(91))
  const digest=async label=>new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(label+code)))
  const key=await crypto.subtle.importKey('raw',await digest('voice-v1-key'),'AES-GCM',false,['encrypt','decrypt'])
  const authorization='Bearer '+hex(await digest('voice-v1-auth'))
  const profileId=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(authorization))))
  let rev='new',handle=''
  async function request(method,body,proposed){
    const res=await fetch('/api/profile',{method,body,cache:'no-store',signal:AbortSignal.timeout(20000),
      headers:{authorization,'X-Revision':rev,...(proposed?{'X-Username':encodeURIComponent(proposed)}:{})}})
    if(!res.ok)throw Error(({404:t(92),409:t(93),412:labels[lang][1],422:labels[lang][2],429:t(94)})[res.status]||t(95))
    handle=decodeURIComponent(res.headers.get('X-Username')||'')
    return res
  }
  async function read(){
    const res=await request('GET')
    const bytes=new Uint8Array(await res.arrayBuffer())
    const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},key,bytes.slice(12))
    const result=JSON.parse(new TextDecoder().decode(data))
    rev=res.headers.get('X-Revision')
    return result
  }
  async function write(rows,proposed){
    const iv=crypto.getRandomValues(new Uint8Array(12))
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(rows)))
    const res=await request('PUT',new Blob([iv,cipher],{type:'application/octet-stream'}),proposed)
    rev=res.headers.get('X-Revision')
    if(!rev)throw Error(t(96))
  }
  if(create)await write(initial,name)
  async function post(op,lang,extra={},body){
    const res=await fetch('/api/voice?'+new URLSearchParams({op,lang,...extra}),{
      method:'POST',headers:{authorization},body,signal:AbortSignal.timeout(25000),cache:'no-store'})
    if(!res.ok)throw Error(String(res.status))
    return res
  }
  const voice=async(...args)=>(await post(...args)).json()
  // Recordings are encrypted here with a key only this profile's code can derive.
  const audioKey=await crypto.subtle.importKey('raw',await digest('voice-v1-audio'),'AES-GCM',false,['encrypt','decrypt'])
  const scope=(lang,clip)=>({name:'AES-GCM',additionalData:enc.encode('ryadom-audio-v1:'+lang+':'+clip)})
  const recordings={
    async keep(lang,clip,wav){
      const iv=crypto.getRandomValues(new Uint8Array(12))
      const cipher=await crypto.subtle.encrypt({...scope(lang,clip),iv},audioKey,wav)
      await post('keep',lang,{clip},new Blob([iv,cipher],{type:'application/octet-stream'}))
    },
    async play(lang,clip){
      const bytes=new Uint8Array(await (await post('play',lang,{clip})).arrayBuffer())
      return crypto.subtle.decrypt({...scope(lang,clip),iv:bytes.slice(0,12)},audioKey,bytes.slice(12))
    },
    forget:(lang,clip)=>post('forget',lang,{clip})
  }
  return {code,get username(){return handle},read,write,voice,recordings,profileId,localId:hex(await digest('voice-local-id')),erase:()=>request('DELETE'),rows:await read()}
}
