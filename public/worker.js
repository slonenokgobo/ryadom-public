// General Whisper Tiny, run on this device. It never learns from the user's voice.
import {pipeline,env} from './transformers.min.js'
env.allowLocalModels=true;env.allowRemoteModels=false
env.localModelPath='/'
env.backends.onnx.wasm.wasmPaths=location.origin+'/'
env.backends.onnx.wasm.numThreads=1
let model
self.onmessage=async({data})=>{
 try{
  model??=await pipeline('automatic-speech-recognition','model',{dtype:'q8',device:'wasm'})
  if(!data?.samples)return postMessage({id:data?.id,ready:true})
  const result=await model(data.samples,{language:data.lang,task:'transcribe',max_new_tokens:90})
  postMessage({id:data.id,text:result.text.trim()})
 }catch(e){console.error(e);postMessage({id:data?.id,error:true})}
}
