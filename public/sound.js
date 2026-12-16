// Nearest-neighbour classifier. Each confirmed utterance is a training example.
// Quantised mel cepstra retain timing and spectral shape, not the waveform.
const centers=Array.from({length:22},(_,i)=>Math.round(512/16000*700*(Math.pow(1+7500/700,i/21)-1)))
const windowFn=Float32Array.from({length:400},(_,i)=>0.54-0.46*Math.cos(2*Math.PI*i/399))
function frame(x,p){
 const a=new Float64Array(512),b=new Float64Array(512)
 for(let i=0;i<400;i++)a[i]=(x[p+i]-.97*(x[p+i-1]||0))*windowFn[i]
 for(let i=1,j=0;i<512;i++){
  let bit=256
  while(j&bit){j^=bit;bit>>=1}
  j^=bit
  if(i<j)[a[i],a[j]]=[a[j],a[i]]
 }
 for(let n=2;n<=512;n*=2){
  for(let k=0;k<n/2;k++){
   const re=Math.cos(-2*Math.PI*k/n),im=Math.sin(-2*Math.PI*k/n)
   for(let i=k;i<512;i+=n){
    const j=i+n/2,r=a[j]*re-b[j]*im,t=a[j]*im+b[j]*re
    a[j]=a[i]-r;b[j]=b[i]-t;a[i]+=r;b[i]+=t
   }
  }
 }
 const mel=centers.slice(1,-1).map((c,k)=>{
  const l=centers[k],r=centers[k+2]
  let power=1e-10
  for(let i=l;i<r;i++)power+=(a[i]**2+b[i]**2)*(i<c?(i-l)/(c-l):(r-i)/(r-c))
  return Math.log(power)
 })
 return mel.slice(1,13).map((_,k)=>Math.max(-127,Math.min(127,Math.round(mel.reduce((s,v,i)=>s+v*Math.cos(Math.PI*(i+.5)*(k+1)/20),0)*1.5))))
}
export function features(x){
 const energy=[]
 for(let p=0;p+400<=x.length;p+=320){
  let e=0
  for(let i=p;i<p+400;i++)e+=x[i]*x[i]
  energy.push(e)
 }
 const threshold=Math.max(.0001,Math.max(...energy)*.002)
 const first=energy.findIndex(e=>e>threshold),last=energy.findLastIndex(e=>e>threshold)
 if(first<0||last-first<5)throw Error('short-audio')
 const values=[]
 for(let i=first;i<=last;i+=Math.max(1,(last-first)/79))values.push(...frame(x,Math.round(i)*320))
 return btoa(String.fromCharCode(...values.map(v=>v+128)))
}
export function distance(a,b){
 const n=a.length/12,m=b.length/12
 let prev=new Float64Array(m+1).fill(Infinity),row=prev.slice()
 prev[0]=0
 for(let i=1;i<=n;i++){
  row[0]=Infinity
  for(let j=1;j<=m;j++){
   let cost=0
   for(let k=0;k<12;k++)cost+=(a.charCodeAt(12*(i-1)+k)-b.charCodeAt(12*(j-1)+k))**2
   row[j]=cost+Math.min(prev[j-1],prev[j]+80,row[j-1]+80)
  }
  ;[prev,row]=[row,prev]
 }
 return prev[m]/(m+n)
}
export function predict(rows,signature,model){
 const query=atob(signature)
 const logits=model(query)
 return rows.map(({text,samples},k)=>({text,score:Math.exp(-.25*Math.tanh(logits[k]))*Math.min(...samples.map((s,i)=>distance(query,atob(s))*(1+i*.12)))}))
 .sort((a,b)=>a.score-b.score).slice(0,3).map(v=>v.text)
}
let ctx
export async function microphone(){
 ctx??=new AudioContext()
 const awake=ctx.resume()
 const stream=await navigator.mediaDevices.getUserMedia({audio:true})
 const parts=[]
 let source,node
 function close(){
  stream.getTracks().forEach(t=>t.stop())
  source?.disconnect();node?.disconnect();ctx.suspend().catch(()=>{})
 }
 try{
  await Promise.race([awake,new Promise((_,reject)=>setTimeout(reject,5000))])
  source=ctx.createMediaStreamSource(stream)
  node=ctx.createScriptProcessor(2048,1,1)
  node.onaudioprocess=e=>parts.push(e.inputBuffer.getChannelData(0).slice())
  source.connect(node);node.connect(ctx.destination)
 }catch(e){close();throw e}
 return ()=>{
  close()
  const src=new Float32Array(parts.length*2048)
  parts.forEach((v,i)=>src.set(v,i*2048))
  parts.length=0
  const ratio=ctx.sampleRate/16000
  return Float32Array.from({length:Math.floor(src.length/ratio)},(_,i)=>{
   const l=Math.floor(i*ratio),r=Math.floor((i+1)*ratio)
   let s=0
   for(let j=l;j<r;j++)s+=src[j]
   return s/(r-l)
  })
 }
}
