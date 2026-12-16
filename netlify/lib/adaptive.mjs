import {minimum,updateMinimum,evaluationSize,nextBatch} from '../../public/training.js'

// A candidate stays frozen until a second check on newly collected recordings.
export function plan(clips,ready,previous,report){
 const seen=new Set(previous?.snapshot||previous?.clips)
 const fresh=clips.filter(k=>!seen.has(k))
 const confirm=!!report?.passed
 const goal=report?nextBatch(report):ready?updateMinimum:minimum
 return {fresh,goal,confirm,remaining:Math.max(0,goal-fresh.length)}
}

export function adaptiveRequest(clips,ready,prior,last,report){
 const {fresh,confirm,remaining}=plan(clips,ready,last,report)
 if(remaining)throw Error('Insufficient fresh recordings')
 const used=new Set(prior?.snapshot||prior?.clips)
 const batch=confirm?fresh:clips.filter(k=>!used.has(k))
 const evaluateOnly=confirm||batch.length<10
 // UUIDs are random. Reserve only new recordings, even when reusing prior failed batches.
 const holdout=evaluateOnly?batch:fresh.slice(0,evaluationSize(batch.length))
 return {clips:batch,snapshot:clips,holdout,evaluationSize:holdout.length,evaluateOnly,
  previousScore:report?report.score/report.size:null,screen:!last&&!ready,adaptive:true,...(confirm?{candidate:last.job,base:last.job}:ready?{base:ready}:{})}
}
