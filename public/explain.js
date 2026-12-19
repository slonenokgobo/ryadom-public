// Every badge and number can be tapped to read, in plain words, what it means.
const $=id=>document.getElementById(id)
export function explain(title,body){
 $('explainTitle').textContent=title
 $('explainText').replaceChildren(...[].concat(body).filter(Boolean).map(line=>{
  const p=document.createElement('p')
  p.textContent=line
  return p
 }))
 $('explain').showModal()
}
// A button that looks like a badge and opens its explanation. body can be a function, read on tap.
export function chip(label,title,body,className='chip'){
 const b=document.createElement('button')
 b.type='button'
 b.className=className
 b.textContent=label
 b.setAttribute('aria-haspopup','dialog')
 b.onclick=e=>{e.stopPropagation();explain(title,typeof body==='function'?body():body)}
 return b
}
