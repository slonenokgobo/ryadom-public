import {createHash} from 'node:crypto'
import {username} from '../../public/username.js'

const hash=s=>createHash('sha256').update(s).digest('hex')

// A single conditional insert resolves competing registrations. Keep the
// reservation after deletion so a different profile cannot impersonate it.
export async function register(names,id,header){
 let name
 try{name=username(decodeURIComponent(header||''))}catch{return {status:422}}
 if(!name)return {status:422}
 const key=hash('name:'+name),proof=hash('profile:'+id)
 const {modified}=await names.set(key,proof,{onlyIfNew:true})
 if(!modified&&await names.get(key,{type:'text'})!==proof)return {status:409}
 return {name:encodeURIComponent(name)}
}
