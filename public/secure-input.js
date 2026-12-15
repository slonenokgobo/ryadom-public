import {trainingKey} from './training-key.js'
const encoder=new TextEncoder()
export const trainingEnabled=Boolean(trainingKey)
const recipient=trainingEnabled&&crypto.subtle.importKey('spki',Uint8Array.from(atob(trainingKey),c=>c.charCodeAt(0)),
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

let extractor
async function start(){
 const {WhisperFeatureExtractor,env}=await import('./transformers.min.js')
 env.allowRemoteModels=false
 env.backends.onnx.wasm.wasmPaths=location.origin+'/'
 env.backends.onnx.wasm.numThreads=1
 const res=await fetch('/model/preprocessor_config.json')
 if(!res.ok)throw Error('Missing feature configuration')
 return new WhisperFeatureExtractor(await res.json())
}

export async function prepareInput(profile,lang,clip,samples){
 extractor??=start()
 const {input_features}=await (await extractor)(samples)
 const mel=input_features.data
 if(mel.length!==240000||!(mel instanceof Float32Array))throw Error('Invalid input')
 const response=crypto.getRandomValues(new Uint8Array(32))
 const key=await crypto.subtle.importKey('raw',response,'AES-GCM',false,['decrypt'])
 const payload=new Uint8Array(32+mel.byteLength)
 payload.set(response)
 payload.set(new Uint8Array(mel.buffer,mel.byteOffset,mel.byteLength),32)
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
