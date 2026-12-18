import {minimum,updateMinimum,evaluationSize,nextBatch} from '../../public/training.js'

// A candidate stays frozen until a second check on newly collected recordings.
// Only phrases whose text the person read or typed themselves can grade a model. A phrase saved from Talk
// after tapping a suggestion helps training, but a wrong tap would make a test say nothing about the model.
const tests=5
export function plan(clips,ready,previous,report,testable=()=>true){
 const seen=new Set(previous?.snapshot||previous?.clips)
 const fresh=clips.filter(k=>!seen.has(k))
 const confirm=!!report?.passed
 const goal=report?nextBatch(report):ready?updateMinimum:minimum
 const checkable=fresh.filter(testable).length
 return {fresh,goal,confirm,remaining:Math.max(0,goal-fresh.length,Math.min(goal,tests)-checkable)}
}

export function adaptiveRequest(clips,ready,prior,last,report,testable=()=>true){
 const {fresh,confirm,remaining}=plan(clips,ready,last,report,testable)
 if(remaining)throw Error('Insufficient fresh recordings')
 const used=new Set(prior?.snapshot||prior?.clips)
 const all=confirm?fresh:clips.filter(k=>!used.has(k))
 const evaluateOnly=confirm||all.length<10
 const batch=evaluateOnly?all.filter(testable):all
 // UUIDs are random. Reserve only new recordings, even when reusing prior failed batches.
 const holdout=evaluateOnly?batch:fresh.filter(testable).slice(0,evaluationSize(batch.length))
 return {clips:batch,snapshot:clips,holdout,evaluationSize:holdout.length,evaluateOnly,
  previousScore:report?report.score/report.size:null,screen:!last&&!ready,adaptive:true,...(confirm?{candidate:last.job,base:last.job}:ready?{base:ready}:{})}
}
