import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fit} from '../public/classifier.js'
import {features,predict} from '../public/sound.js'
const tone=f=>features(Float32Array.from({length:20000},(_,i)=>.3*Math.sin(i*f/16000*2*Math.PI)))
test('silence is rejected',()=>assert.throws(()=>features(new Float32Array(32000))))
test('learning, ranking and removal',()=>{
 const rows=[300,600,900,1200].map(f=>({text:String(f),samples:[tone(f)]}))
 const model=fit(rows)
 for(const [i,row] of rows.entries()){
  const x=tone(+row.text+4)
  const logits=model(atob(x))
  assert.equal(logits.indexOf(Math.max(...logits)),i)
  assert.equal(predict(rows,x,model)[0],row.text)
 }
 rows.splice(1,1)
 assert(!predict(rows,tone(600),fit(rows)).includes('600'))
})
