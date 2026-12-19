import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {logMel,maxFrames} from '../public/features.js'

// The same synthetic signal the fixture was made from: three tones plus deterministic noise.
function signal(n){
 const x=new Float32Array(n)
 let s=1
 for(let i=0;i<n;i++){
  s=s*48271%2147483647
  x[i]=.3*Math.sin(2*Math.PI*220*i/16000)+.2*Math.sin(2*Math.PI*1250*i/16000)+.1*Math.sin(2*Math.PI*5100*i/16000)+.05*(s/2147483647-.5)
 }
 return x
}

test('log-mel features match GigaAM’s own preprocessor',()=>{
 const ref=JSON.parse(readFileSync(new URL('./fixtures/gigaam-features.json',import.meta.url)))
 const {data,frames}=logMel(signal(4000))
 assert.equal(frames,ref.frames)
 let worst=0
 for(let i=0;i<data.length;i++)worst=Math.max(worst,Math.abs(data[i]-ref.data[i]))
 assert.ok(worst<2e-3,'largest difference '+worst)
})

test('features are capped at 30 seconds and empty input gives no frames',()=>{
 assert.equal(logMel(new Float32Array(16000*40)).frames,maxFrames-1)
 assert.equal(logMel(new Float32Array(100)).frames,0)
})
