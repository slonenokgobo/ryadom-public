// How well a recogniser understood a phrase, word by word, and practice progress over time.
// The same rules as worker/evaluation.py: case and punctuation are ignored.
const unspaced=new Set(['zh','ja'])
export function words(text,lang){
 const clean=(text||'').normalize('NFKC').toLocaleLowerCase().replace(/\p{P}+/gu,' ')
 // Chinese and Japanese have no spaces between words, so compare characters.
 return unspaced.has(lang)?[...clean.replace(/\s+/g,'')]:clean.split(/\s+/).filter(Boolean)
}
// Ops in reading order: ok, sub (heard another word), miss (word not heard), extra (heard but not said).
export function align(expected,heard){
 const n=expected.length,m=heard.length
 const d=Array.from({length:n+1},(_,i)=>Array.from({length:m+1},(_,j)=>i+j))
 for(let i=1;i<=n;i++)for(let j=1;j<=m;j++)
  d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(expected[i-1]===heard[j-1]?0:1))
 const ops=[]
 let i=n,j=m
 while(i||j){
  if(i&&j&&d[i][j]===d[i-1][j-1]+(expected[i-1]===heard[j-1]?0:1)){
   ops.push(expected[i-1]===heard[j-1]?{type:'ok',word:heard[j-1],heard:heard[j-1]}:{type:'sub',word:expected[i-1],heard:heard[j-1]})
   i--;j--
  }else if(i&&d[i][j]===d[i-1][j]+1){ops.push({type:'miss',word:expected[--i]})}
  else ops.push({type:'extra',heard:heard[--j]})
 }
 return {errors:d[n][m],ops:ops.reverse()}
}
// score: words heard correctly out of the phrase's words, or out of the words heard if more were heard. 0 to 100.
// Unlike word error rate it never goes below zero when the recogniser repeats or invents words.
export function score(expected,heard,lang){
 const ref=words(expected,lang),hyp=words(heard,lang)
 const {errors,ops}=align(ref,hyp)
 const correct=ops.filter(o=>o.type==='ok').length
 return {score:ref.length?Math.round(100*correct/Math.max(ref.length,hyp.length)):0,exact:!!ref.length&&!errors,ops,
  correct,total:Math.max(ref.length,hyp.length),said:ref.length}
}
const dayOf=t=>new Date(t).toDateString()
// Days in a row with at least one saved recording, ending today or yesterday.
export function streak(dates,now=Date.now()){
 const days=new Set(dates.map(dayOf))
 const d=new Date(now)
 if(!days.has(d.toDateString()))d.setDate(d.getDate()-1)
 let n=0
 while(days.has(d.toDateString())){n++;d.setDate(d.getDate()-1)}
 return n
}
const mean=list=>list.length?Math.round(list.reduce((a,b)=>a+b,0)/list.length):null
// Overall progress from every saved recording that has a clarity score (general Whisper).
// improvement compares the latest scores with the earliest (up to 10 each), once there are at least 4.
export function standing(rows,now=Date.now()){
 const takes=rows.flatMap(r=>r.history||[]).sort((a,b)=>a.date-b.date)
 const scored=takes.filter(h=>Number.isFinite(h.stock)).map(h=>h.stock)
 const window=Math.min(10,Math.floor(scored.length/2))
 return {
  streak:streak(takes.map(h=>h.date),now),
  today:takes.filter(h=>dayOf(h.date)===dayOf(now)).length,
  clarity:mean(scored.slice(-10)),recent:Math.min(10,scored.length),
  // The first and latest recordings that the change compares, so it can be shown as "from → to".
  window:window>=2?window:null,start:window>=2?mean(scored.slice(0,window)):null,latest:window>=2?mean(scored.slice(-window)):null,
  improvement:window>=2?mean(scored.slice(-window))-mean(scored.slice(0,window)):null
 }
}
// How a new score for one phrase compares with its earlier recordings.
export function compare(history,value,key='stock'){
 const earlier=(history||[]).map(h=>h[key]).filter(Number.isFinite)
 if(!earlier.length)return {first:true}
 const best=Math.max(...earlier),first=earlier.at(-1)
 return {best,record:value>best,since:value-first}
}

// Talk: rank saved phrases by how close they are to what a model heard. Character edits over the
// phrase length, ignoring case, spaces, punctuation and ё/е. On one speaker's 60 test recordings the fine-tuned
// model's closest phrase was right 20 times in 60 and within the top three 25 times.
const letters=s=>s.normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[\s\p{P}\p{S}]/gu,'')
function edits(a,b){
 let row=Array.from({length:b.length+1},(_,i)=>i)
 for(let i=0;i<a.length;i++){
  const next=[i+1]
  for(let j=0;j<b.length;j++)next.push(Math.min(row[j+1]+1,next[j]+1,row[j]+(a[i]!==b[j])))
  row=next
 }
 return row[b.length]
}
export function closest(heard,phrases,count=3){
 const h=[...letters(heard||'')]
 if(!h.length)return []
 const seen=new Set()
 return phrases.filter(p=>{const k=letters(p);if(!k||seen.has(k))return false;seen.add(k);return true})
  .map(p=>{const k=[...letters(p)];return {phrase:p,distance:edits(k,h)/k.length}})
  .sort((a,b)=>a.distance-b.distance).slice(0,count).map(x=>x.phrase)
}
