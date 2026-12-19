// GigaAM v4 input features, computed on this device: log-mel power, 64 HTK bands up to 8 kHz,
// 20 ms Hann window, 10 ms hop, no centring (torchaudio MelSpectrogram, then natural log).
// worker/voice_features.py reads them. Recordings longer than 30 seconds are cut.
export const rate=16000,mels=64,maxFrames=3000
const N=320,hop=160,bins=161
const hz=m=>700*(10**(m/2595)-1),mel=f=>2595*Math.log10(1+f/700)
function filters(){
 const top=mel(8000),edges=Array.from({length:mels+2},(_,i)=>hz(top*i/(mels+1)))
 const fb=Array.from({length:mels},()=>new Float64Array(bins))
 for(let m=0;m<mels;m++)for(let k=0;k<bins;k++){
  const f=8000*k/(bins-1)
  const down=(f-edges[m])/(edges[m+1]-edges[m]),up=(edges[m+2]-f)/(edges[m+2]-edges[m+1])
  fb[m][k]=Math.max(0,Math.min(down,up))
 }
 return fb
}
let tables
function prepare(){
 const cos=new Float64Array(bins*N),sin=new Float64Array(bins*N)
 for(let n=0;n<N;n++){
  const w=.5-.5*Math.cos(2*Math.PI*n/N)
  for(let k=0;k<bins;k++){cos[k*N+n]=Math.cos(2*Math.PI*k*n/N)*w;sin[k*N+n]=Math.sin(2*Math.PI*k*n/N)*w}
 }
 return {cos,sin,fb:filters()}
}
// Float32Array of 16 kHz samples -> {data: Float32Array [64 x frames], frames}.
export function logMel(samples){
 tables??=prepare()
 const {cos,sin,fb}=tables
 const x=samples.length>rate*30?samples.subarray(0,rate*30):samples
 const frames=Math.max(0,Math.floor((x.length-N)/hop)+1)
 const data=new Float32Array(mels*frames),power=new Float64Array(bins)
 for(let f=0;f<frames;f++){
  const o=f*hop
  for(let k=0;k<bins;k++){
   let re=0,im=0
   const b=k*N
   for(let n=0;n<N;n++){const v=x[o+n];re+=v*cos[b+n];im+=v*sin[b+n]}
   power[k]=re*re+im*im
  }
  for(let m=0;m<mels;m++){
   let s=0
   const row=fb[m]
   for(let k=0;k<bins;k++)s+=row[k]*power[k]
   data[m*frames+f]=Math.log(Math.min(Math.max(s,1e-9),1e9))
  }
 }
 return {data,frames}
}
