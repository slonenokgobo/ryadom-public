import {test} from 'node:test'
import assert from 'node:assert/strict'
import {measure,trim,wav,difference,change} from '../public/history.js'
import {features} from '../public/sound.js'
const rate=16000
// Tone bursts separated by silence: [seconds of sound or silence, sound?]
function speech(parts,amp=.3){
 const out=[]
 for(const [s,on] of parts)for(let i=0;i<s*rate;i++)out.push(on?amp*Math.sin(i*220/rate*2*Math.PI):0)
 return Float32Array.from(out)
}
test('measures speaking time, pauses and loudness',()=>{
 const m=measure(speech([[.5,0],[1,1],[.5,0],[1,1],[.5,0]]))
 assert.equal(m.speech,2.5)
 assert.equal(m.pause,20)
 assert.equal(m.level,-13)
 assert.equal(m.start,.5*rate)
 assert.equal(m.end,3*rate)
 assert.equal(measure(speech([[1,1],[.1,0],[1,1]])).pause,0,'short gaps between words are not pauses')
 assert.equal(measure(speech([[2,1]],.03)).level,-33)
 assert.throws(()=>measure(new Float32Array(rate)),/short-audio/)
})
test('trims silence but keeps a quarter second around speech',()=>{
 const x=speech([[2,0],[1,1],[2,0]])
 assert.equal(trim(x,measure(x)).length,1.5*rate)
 const edge=speech([[1,1],[2,0]])
 assert.equal(trim(edge,measure(edge)).length,1.25*rate)
})
test('encodes 16-bit mono WAV at 16 kHz',()=>{
 const b=wav(Float32Array.from([0,1,-1,2]))
 const v=new DataView(b)
 assert.equal(b.byteLength,52)
 assert.equal(new TextDecoder().decode(new Uint8Array(b,0,4)),'RIFF')
 assert.equal(v.getUint32(24,true),rate)
 assert.equal(v.getUint16(34,true),16)
 assert.deepEqual([1,2,3,4].map(i=>v.getInt16(42+2*i,true)),[0,32767,-32767,32767])
})
test('compares later recordings with the first',()=>{
 const a=features(speech([[1,1]])),b=features(Float32Array.from({length:rate},(_,i)=>.3*Math.sin(i*900/rate*2*Math.PI)))
 assert.equal(difference(a,a),0)
 assert(difference(a,b)>0)
 assert.deepEqual(change({speech:2,pause:10,level:-20},{speech:2.5,pause:25,level:-26,diff:40}),
  {speech:25,pause:15,level:-6,diff:40})
})
