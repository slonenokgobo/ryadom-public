import {randomBytes,createHash} from 'node:crypto'

const keyFor=ticket=>'dispatch/'+createHash('sha256').update(ticket).digest('hex')

// Give the CPU gateway one short-lived reference, never a profile credential.
export async function dispatch(store,item,send){
 const ticket=randomBytes(32).toString('hex')
 const key=keyFor(ticket)
 await store.setJSON(key,{item,until:Date.now()+30000},{onlyIfNew:true})
 try{
  await send(ticket)
 }finally{
  await store.delete(key)
 }
}

export async function claim(store,ticket){
 if(!/^[a-f0-9]{64}$/.test(ticket))return null
 const key=keyFor(ticket)
 const entry=await store.getWithMetadata(key,{type:'json'})
 if(!entry||!entry.data.item||entry.data.until<Date.now())return null
 const result=await store.setJSON(key,{claimed:true},{onlyIfMatch:entry.etag})
 return result.modified?entry.data.item:null
}

export async function sendModal(ticket){
 const response=await fetch('https://smirnov-oleg--ryadom-voice-dispatch.us-east.modal.run',{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({ticket}),redirect:'error',signal:AbortSignal.timeout(20000)
 })
 if(!response.ok||!(await response.json()).accepted)throw Error('Dispatch failed')
}
