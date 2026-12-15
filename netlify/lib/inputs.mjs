// Fixed-width feature payload plus independent reply key. Never accept old PCM uploads.
export function validEnvelope(bytes,kind){
 const size=bytes.byteLength
 if(kind==='clip'?size!==960452:size<=420||size>1380)return false
 return Buffer.from(bytes,0,8).toString('ascii')==='RYADOM02'
}
