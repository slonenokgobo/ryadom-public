import {packs} from './packs.js'
import {names,suggest} from './region.js'
const $=id=>document.getElementById(id)
const codes=Object.keys(packs)
const saved=localStorage.getItem('language')
const requested=new URLSearchParams(location.search).get('lang')
const has=code=>codes.includes(code)
const auto=suggest(null,navigator.languages,codes)
export let lang=has(requested)?requested:has(saved)?saved:auto
export const t=i=>packs[lang][i]
export let phrases=packs[lang].slice(102)
export function voiceFor(voices){
 const matches=voices.filter(v=>v.localService&&
   (v.lang.split(/[-_]/)[0].toLowerCase()===lang||lang==='no'&&/^n[bn]/i.test(v.lang)||lang==='zh'&&/^cmn/i.test(v.lang)))
 return matches.find(v=>navigator.languages.includes(v.lang))||matches[0]
}
const bindings=[]
function capture(){
 const walker=document.createTreeWalker(document.documentElement,NodeFilter.SHOW_TEXT)
 while(walker.nextNode()){
  const node=walker.currentNode
  const i=packs.en.slice(0,42).indexOf(node.data.trim())
  if(i>=0&&!node.parentElement.closest('#languages'))bindings.push(()=>node.data=t(i))
 }
 for(const element of document.querySelectorAll('[placeholder],[aria-label]')){
  for(const name of ['placeholder','aria-label']){
   const i=packs.en.indexOf(element.getAttribute(name))
   if(i>=0)bindings.push(()=>element.setAttribute(name,t(i)))
  }
 }
}
function apply(){
 document.documentElement.lang=lang
 document.documentElement.dir=lang==='ar'?'rtl':'ltr'
 bindings.forEach(fn=>fn())
 $('language').textContent=lang.toUpperCase()+' ▾'
 $('language').ariaLabel=t(101)+' · '+names[lang]
 $('record').textContent=t(10)
 phrases=packs[lang].slice(102)
}
export function setup(change){
 const dialog=$('languages')
 let pending=lang,region='',chosen=false,first=!has(saved)&&!has(requested)
 function render(){
  const p=packs[pending]
  dialog.lang=pending
  dialog.dir=pending==='ar'?'rtl':'ltr'
  $('heading').textContent=p[98]
  $('accept').textContent=p[99]
  $('dismiss').ariaLabel=p[24]
  $('dismiss').hidden=first
  let place=''
  if(region)try{place=new Intl.DisplayNames([pending],{type:'region'}).of(region)}catch{}
  $('hint').textContent=first?[place,p[100],names[pending]].filter(Boolean).join(' · '):names[pending]
  for(const b of $('choices').children)b.setAttribute('aria-pressed',String(b.lang===pending))
 }
 function open(){
  pending=lang
  const priority=[lang,auto,'en',...codes]
  const buttons=[...new Set(priority)].map(code=>{
   const b=document.createElement('button')
   b.textContent=names[code];b.lang=code;b.dir='auto'
   b.onclick=()=>{chosen=true;pending=code;render();$('hint').textContent=names[code]}
   return b
  })
  $('choices').replaceChildren(...buttons)
  render()
  dialog.showModal()
  $('choices').scrollTop=0
 }
 $('accept').onclick=()=>{
  const changed=lang!==pending
  lang=pending
  localStorage.setItem('language',lang)
  if(requested){
   const url=new URL(location.href)
   url.searchParams.delete('lang')
   history.replaceState(null,'',url)
  }
  first=false
  dialog.close()
  if(changed){apply();change()}
 }
 $('dismiss').onclick=()=>dialog.close()
 dialog.oncancel=e=>{if(first)e.preventDefault()}
 $('language').onclick=open
 capture();apply();change()
 if(first){
  open()
  fetch('/api/country',{cache:'no-store',signal:AbortSignal.timeout(3500)}).then(r=>r.json()).then(({country})=>{
   if(!first||chosen||!country||country==='XX')return
   region=country
   pending=suggest(region,navigator.languages,codes)
   render()
   const b=$('choices').querySelector('[aria-pressed=true]')
   $('choices').prepend(b)
  }).catch(()=>{})
 }
}
