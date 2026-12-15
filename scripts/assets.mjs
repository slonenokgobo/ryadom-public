// Download only the pinned upstream browser assets. No personal models are needed.
import {createHash} from 'node:crypto'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {dirname} from 'node:path'

const manifest=await readFile(new URL('./SHA256SUMS',import.meta.url),'utf8')
const whisper='https://huggingface.co/Xenova/whisper-tiny/resolve/5332fcc35e32a33b86612b9a57a89be7906102b1/'
const runtime='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/'
const hash=data=>createHash('sha256').update(data).digest('hex')
for(const line of manifest.trim().split(/\r?\n/)){
 const [expected,file]=line.split(/\s+/)
 const target=fileURLToPath(new URL('../public/'+file,import.meta.url))
 const existing=await readFile(target).catch(err=>{
  if(err.code!=='ENOENT')throw err
 })
 if(existing){
  if(hash(existing)!==expected)throw Error('Unexpected local file, refusing to overwrite '+file)
  continue
 }
 const url=file.startsWith('model/')?whisper+file.slice(6):runtime+file
 const res=await fetch(url)
 if(!res.ok)throw Error(file+' returned HTTP '+res.status)
 const data=Buffer.from(await res.arrayBuffer())
 if(hash(data)!==expected)throw Error('Checksum mismatch for '+file)
 await mkdir(dirname(target),{recursive:true})
 await writeFile(target,data,{flag:'wx'})
 console.log('Verified',file)
}

// A local training operator can replace this empty module using worker/feature_keys.py.
const keyFile=new URL('../public/training-key.js',import.meta.url)
await writeFile(keyFile,"export const trainingKey=''\n",{flag:'wx'}).catch(err=>{
 if(err.code!=='EEXIST')throw err
})
