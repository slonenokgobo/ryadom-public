// Sealed envelope: 8-byte marker, RSA-wrapped key (384), IV (12), AES-GCM tag (16) around the payload.
// A clip payload is a 32-byte reply key, 'GA64' and 64 x frames float32 GigaAM features (1 to 3000 frames).
// Clips saved before the switch hold Whisper features (a fixed 960,032 bytes); the worker converts them.
// Never accept PCM uploads.
const overhead=420,whisper=960452,gigaam=bytes=>(bytes-overhead-36)/256
export function validEnvelope(bytes,kind){
 const size=bytes.byteLength
 if(kind==='clip'){
  const frames=gigaam(size)
  if(size!==whisper&&!(Number.isInteger(frames)&&frames>=1&&frames<=3000))return false
 }else if(size<=overhead||size>1380)return false
 return Buffer.from(bytes,0,8).toString('ascii')==='RYADOM02'
}
