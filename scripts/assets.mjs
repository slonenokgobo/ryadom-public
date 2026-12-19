// The browser downloads no model: recognition and learning run on Modal with GigaAM v4.
// A local training operator can replace this empty module using worker/feature_keys.py.
import {writeFile} from 'node:fs/promises'
const keyFile=new URL('../public/training-key.js',import.meta.url)
await writeFile(keyFile,"export const trainingKey=''\n",{flag:'wx'}).catch(err=>{
 if(err.code!=='EEXIST')throw err
})
