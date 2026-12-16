// Asks general Whisper, running in a worker on this device, what it heard. No audio leaves the browser here.
let worker,next=0
const waiting=new Map()
function start(){
 const w=new Worker('/worker.js',{type:'module'})
 w.onmessage=({data})=>{
  const r=waiting.get(data.id)
  if(!r)return
  waiting.delete(data.id)
  data.error?r.reject(Error('recognition')):r.resolve(data.text||'')
 }
 w.onerror=()=>{
  for(const r of waiting.values())r.reject(Error('recognition'))
  waiting.clear();w.terminate();worker=null
 }
 return w
}
export function hear(samples,lang){
 worker??=start()
 const id=++next
 return new Promise((resolve,reject)=>{
  waiting.set(id,{resolve,reject})
  worker.postMessage({id,samples:samples.slice(),lang})
 })
}
