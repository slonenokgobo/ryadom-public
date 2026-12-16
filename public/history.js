// Recording history: simple speech measurements and 16-bit WAV for playback.
// Samples are 16 kHz mono. Frames are 20 ms.
import {distance} from './sound.js'
const rate=16000,step=320
function energies(x){
 const e=[]
 for(let p=0;p+step<=x.length;p+=step){
  let s=0
  for(let i=p;i<p+step;i++)s+=x[i]*x[i]
  e.push(s/step)
 }
 return e
}
// speech: seconds from first to last sound. pause: % of that time in silences of 200 ms or more.
// level: average loudness of the sounding frames in dB below full scale.
export function measure(x){
 const e=energies(x),peak=Math.max(0,...e)
 const on=e.map(v=>v>Math.max(1e-8,peak*.002))
 const first=on.indexOf(true),last=on.lastIndexOf(true)
 if(first<0||last-first<5)throw Error('short-audio')
 const quiet=peak*.01
 let paused=0,run=0,sum=0,loud=0
 for(let i=first;i<=last;i++){
  if(e[i]<quiet){run++;continue}
  if(run>=10)paused+=run
  run=0;sum+=e[i];loud++
 }
 const span=last-first+1
 return {speech:Math.round(span*step/rate*100)/100,pause:Math.round(100*paused/span),
  level:Math.round(10*Math.log10(sum/loud)),start:first*step,end:(last+1)*step}
}
// Keeps a quarter second around the speech.
export const trim=(x,{start,end})=>x.slice(Math.max(0,start-rate/4),Math.min(x.length,end+rate/4))
export function wav(x){
 const out=new DataView(new ArrayBuffer(44+2*x.length))
 const text=(at,s)=>[...s].forEach((c,i)=>out.setUint8(at+i,c.charCodeAt(0)))
 text(0,'RIFF');out.setUint32(4,36+2*x.length,true);text(8,'WAVEfmt ')
 out.setUint32(16,16,true);out.setUint16(20,1,true);out.setUint16(22,1,true)
 out.setUint32(24,rate,true);out.setUint32(28,2*rate,true);out.setUint16(32,2,true);out.setUint16(34,16,true)
 text(36,'data');out.setUint32(40,2*x.length,true)
 x.forEach((v,i)=>out.setInt16(44+2*i,Math.round(32767*Math.max(-1,Math.min(1,v))),true))
 return out.buffer
}
// Difference between two sound fingerprints of the same phrase. 0 means identical.
export const difference=(a,b)=>Math.round(distance(atob(a),atob(b)))
// Change of the latest recording compared with the first one.
export function change(first,latest){
 return {speech:Math.round(100*(latest.speech/first.speech-1)),pause:latest.pause-first.pause,
  level:latest.level-first.level,diff:latest.diff}
}
