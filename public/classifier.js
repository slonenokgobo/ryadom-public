// A speaker-specific linear softmax layer over six temporal bins of cepstra.
// Re-fit from the current examples so deleting an example also unlearns it.
// Weights never leave memory. The cloud stores only encrypted training data.
const dim=72
function embed(sequence){
 const v=new Float64Array(dim),frames=sequence.length/12
 for(let bin=0;bin<6;bin++){
  const start=Math.floor(bin*frames/6),end=Math.floor((bin+1)*frames/6)
  for(let i=start;i<end;i++)for(let j=0;j<12;j++)
   v[bin*12+j]+=(sequence.charCodeAt(12*i+j)-128)/Math.max(1,end-start)
 }
 const length=Math.hypot(...v)||1
 for(let j=0;j<dim;j++)v[j]/=length
 return v
}
function dot(a,b){
 let s=0
 for(let k=0;k<dim;k++)s+=a[k]*b[k]
 return s
}
export function fit(rows){
 const w=rows.map(()=>new Float64Array(dim))
 const data=rows.flatMap((r,y)=>r.samples.map((s,i)=>({x:embed(atob(s)),y,weight:1/(1+i*.5)})))
 if(rows.length>1){
  const gradients=w.map(()=>new Float64Array(dim))
  for(let epoch=0;epoch<12;epoch++){
   for(const g of gradients)g.fill(0)
   for(const {x,y,weight} of data){
    const logits=w.map(row=>dot(x,row)),max=Math.max(...logits)
    const exp=logits.map(v=>Math.exp(v-max)),sum=exp.reduce((a,b)=>a+b,0)
    for(let i=0;i<w.length;i++){
     const delta=weight*((i===y?1:0)-exp[i]/sum)
     for(let j=0;j<dim;j++)gradients[i][j]+=delta*x[j]
    }
   }
   for(let i=0;i<w.length;i++)for(let j=0;j<dim;j++)w[i][j]=.97*w[i][j]+.42*gradients[i][j]
  }
 }
 return sequence=>{
  const x=embed(sequence)
  return w.map(row=>dot(x,row))
 }
}
