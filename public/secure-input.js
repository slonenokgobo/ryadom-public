import {trainingKey} from './training-key.js'
import {logMel} from './features.js'
const encoder=new TextEncoder()
const recipient=crypto.subtle.importKey('spki',Uint8Array.from(atob(trainingKey),c=>c.charCodeAt(0)),
 {name:'RSA-OAEP',hash:'SHA-256'},false,['wrapKey'])
const aad=(profile,lang,clip,kind)=>encoder.encode(['ryadom-v2',profile,lang,clip,kind].join(':'))

export async function sealInput(profile,lang,clip,kind,data){
 if(!/^[0-9a-f]{64}$/.test(profile))throw Error('Missing profile identifier')
 const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt'])
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const wrapped=await crypto.subtle.wrapKey('raw',key,await recipient,'RSA-OAEP')
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(profile,lang,clip,kind)},key,data)
 return new Blob(['RYADOM02',wrapped,iv,cipher]).arrayBuffer()
}

// GigaAM features, computed here. Modal recognises and learns from them; no audio leaves the device.
export async function prepareInput(profile,lang,clip,samples){
 const {data:mel,frames}=logMel(samples)
 if(!frames)throw Error('Invalid input')
 const response=crypto.getRandomValues(new Uint8Array(32))
 const key=await crypto.subtle.importKey('raw',response,'AES-GCM',false,['decrypt'])
 // Reply key, then a marker that tells the worker these are GigaAM features, then 64 x frames floats.
 const payload=new Uint8Array(36+mel.byteLength)
 payload.set(response)
 payload.set(encoder.encode('GA64'),32)
 payload.set(new Uint8Array(mel.buffer,mel.byteOffset,mel.byteLength),36)
 response.fill(0)
 mel.fill(0)
 try{
  const encrypted=await sealInput(profile,lang,clip,'clip',payload)
  return {encrypted,async decode(value){
   if(!value)return ''
   const bytes=Uint8Array.from(atob(value),c=>c.charCodeAt(0))
   const text=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),
    additionalData:aad(profile,lang,clip,'result')},key,bytes.slice(12))
   return new TextDecoder().decode(text)
  }}
 }finally{payload.fill(0)}
}
