import {username,labels} from './username.js'
import {t} from './language.js'
import {lang,phrases,setup,voiceFor} from './language.js'
import {fit} from './classifier.js'
import {studio,clearUploads} from './studio.js'
let model,session,priorProfile,priorLang,recording,testing=false
import {connect,newCode} from './cloud.js'
import {features,microphone,predict} from './sound.js'
const $=id=>document.getElementById(id)
const text=(id,value)=>$(id).textContent=value
const status=v=>text('status',v)
const norm=s=>s.toLowerCase().trim().replace(/[.!?]+$/,'')
let allRows=[]
function selectRows(){rows=allRows.filter(r=>(r.lang||'ru')===lang)}
let cloud,rows=[],practice=false,target=phrases[0],signature,finish,timer,worker,busy=false
const find=s=>rows.find(r=>norm(r.text)===norm(s))
function button(label,fn){
 const b=document.createElement('button')
 b.textContent=label;b.onclick=fn
 return b
}
function refresh(){
 if(!session||priorProfile!==cloud||priorLang!==lang){
  session?.close()
  priorProfile=cloud;priorLang=lang
  session=studio(cloud,lang)
 }
 model=fit(rows)
 text('profile',cloud?.username?'@'+cloud.username:cloud?t(42)+' · '+rows.length:t(2))
 text('handle',cloud?.username?'@'+cloud.username:'')
 text('usernameLabel',labels[lang][0])
 text('usernameHint',labels[lang][2])
 text('claim',labels[lang][0]+' ✓')
 text('rememberLabel',t(35))
 $('claim').hidden=!cloud
 $('nameEntry').hidden=!!cloud?.username
 text('stats',t(43)+' '+rows.length)
 $('signedIn').hidden=!cloud
 $('signedOut').hidden=!!cloud
 $('remember').checked=!!cloud&&localStorage.getItem('voiceKey')===cloud.code
 text('caption',rows.length?t(44):t(18))
 const shortcuts=rows.length?rows.slice(0,6).map(r=>r.text):[t(45),t(46),t(47),t(48)]
 $('quick').replaceChildren(...shortcuts.map(t=>button(t,()=>choose(t))))
}
let sequence=0, cancelInference
function interrupt(){
 sequence++
 cancelInference?.()
}
$('draft').oninput=interrupt
function reset(){
 interrupt()
 recording=null
 signature=null
 $('options').hidden=$('learn').hidden=true
 $('suggestions').replaceChildren()
 $('draft').value=''
}
function choose(s){
 if(practice)mode(true,s)
 else{interrupt();$('draft').value=s;status(t(49))}
}
function mode(isPractice,s=target,test=false){
 testing=test
 $('testVoice').setAttribute('aria-pressed',String(test))
 window.speechSynthesis?.cancel()
 reset()
 practice=isPractice;target=s
 $('practice').setAttribute('aria-pressed',String(practice))
 $('talk').setAttribute('aria-pressed',String(!practice&&!testing))
 $('training').hidden=$('pick').hidden=!practice
 text('tag',practice?t(50):t(5))
 text('title',practice?s:t(6))
 if(practice)$('draft').value=s
 if(test)text('tag',session.tr('Personal Whisper · Test','Личная модель · Тест'))
 status(practice?t(51):t(9))
}
$('practice').onclick=()=>mode(true)
$('talk').onclick=()=>mode(false)
$('testVoice').onclick=()=>mode(false,target,true)
$('clear').onclick=()=>{interrupt();$('draft').value='';$('draft').focus()}
$('skip').onclick=()=>mode(true,phrases[(phrases.indexOf(target)+1)%phrases.length])
function speak(s){
 if(!s.trim())return status(t(52))
 const synth=window.speechSynthesis
 const voice=voiceFor(synth?.getVoices()||[])
 if(!voice)return status(t(53))
 synth.cancel()
 const u=new SpeechSynthesisUtterance(s)
 u.voice=voice;u.lang=voice.lang
 u.onerror=e=>{if(e.error!=='interrupted'&&e.error!=='canceled')status(t(54))}
 synth.speak(u)
}
window.speechSynthesis?.getVoices()
$('speak').onclick=()=>speak($('draft').value)
$('hear').onclick=()=>speak(target)
function lock(value){
 busy=value
 document.querySelectorAll('button:not(#languages button),textarea,input').forEach(el=>el.disabled=value)
}
function transcribe(samples){
 return new Promise(resolve=>{
  function done(s){
   cancelInference=null
   clearTimeout(timeout)
   if(!s){worker?.terminate();worker=null}
   resolve(s)
  }
  cancelInference=()=>done('')
  const timeout=setTimeout(()=>done(''),60000)
  try{
   worker??=new Worker('/worker.js',{type:'module'})
   worker.onerror=()=>done('')
   worker.onmessage=e=>done(e.data.text||'')
   worker.postMessage({samples,lang},[samples.buffer])
  }catch{done('')}
 })
}
async function stop(){
 if(!finish)return
 clearInterval(timer)
 $('record').disabled=true
 const end=finish
 finish=null
 $('record').classList.remove('live')
 text('record',t(10))
 try{
  const samples=end().subarray(0,480000)
  recording=session.record(samples)
  signature=features(samples)
  const options=practice||testing?[]:predict(rows,signature,model)
  $('suggestions').replaceChildren(...options.map(s=>button(s,()=>choose(s))))
  $('options').hidden=$('learn').hidden=false
  if(practice){
   $('draft').value=target
   status(t(55))
  }else{
   const turn=++sequence
   status(testing?session.tr('Waiting for your personal model…','Ожидаем ответ личной модели…'):worker?t(56):t(57))
   const resultTask=testing?(recording?.test()||Promise.resolve('')):transcribe(samples)
   resultTask.catch(()=>'').then(result=>{
    if(sequence!==turn)return
    $('draft').value=result.slice(0,240)
    if(testing&&!result)return status(session.tr('No transcript. The Mac may be offline. Please retry.','Нет текста. Возможно, Mac не в сети. Повторите попытку.'))
    status((result?t(58)+' ':t(59)+' ')+(options.length?t(60):''))
   })
  }
 }catch(e){status(e.message==='short-audio'?t(97):e.message)}
 finally{lock(false)}
}
$('record').onclick=async()=>{
 if(finish)return stop()
 if(busy)return
 interrupt()
 window.speechSynthesis?.cancel()
 lock(true)
 status(t(61))
 try{
  finish=await microphone()
  reset()
  $('record').disabled=false
  $('record').classList.add('live')
  text('record',t(62))
  const start=Date.now()
  status(t(63))
  timer=setInterval(()=>{
   const left=30-Math.floor((Date.now()-start)/1000)
   if(left<=0)stop()
   else status(t(64)+' · '+left+' '+t(65))
  },500)
 }catch{lock(false);status(t(66))}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&finish)stop()})
async function update(next){
 const merged=[...next,...allRows.filter(r=>(r.lang||'ru')!==lang)]
 if(cloud)await cloud.write(merged)
 allRows=merged
 rows=next
 refresh()
}
$('learn').onclick=async()=>{
 const label=$('draft').value.trim()
 if(!signature||!norm(label))return status(t(67))
 interrupt()
 const old=find(label)
 if(!old&&allRows.length>=200)return status(t(68))
 const item={lang,text:label,samples:[signature,...(old?.samples||[])].slice(0,3),date:Date.now()}
 lock(true)
 status(t(69))
 try{
  if(recording&&session.enabled())await recording.label(label)
  await update([item,...rows.filter(r=>r!==old)])
  signature=null
  $('learn').hidden=true
  status(cloud?t(70):t(71))
 }catch(e){status(t(72)+' '+e.message)}
 finally{lock(false)}
}
function library(){
 const query=$('search').value.trim()
 $('custom').hidden=!query
 const entries=[...rows.map(r=>r.text),...phrases.filter(t=>!find(t))]
 $('results').replaceChildren(...entries.filter(s=>s.toLowerCase().includes(query.toLowerCase())).map(s=>{
  const div=document.createElement('div')
  div.className='entry'
  const select=button(s,()=>{$('library').close();choose(s)})
  div.append(select)
  const row=find(s)
  if(row){
   const meta=document.createElement('small')
   meta.textContent=t(73)+' '+row.samples.length+' · '+new Date(row.date).toLocaleDateString(lang)
   select.append(meta)
   const del=button('×',async()=>{
    if(!confirm(t(74)+' «'+s+'»?'))return
    lock(true)
    try{await update(rows.filter(r=>r!==row));library()}catch(e){alert(e.message)}
    finally{lock(false)}
   })
   del.ariaLabel=t(75)+' '+s
   div.append(del)
  }
  return div
 }))
}
$('pick').onclick=$('all').onclick=()=>{
 $('search').value='';library();$('library').showModal()
}
$('custom').onclick=()=>{$('library').close();choose($('search').value.trim())}
$('search').oninput=library
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close())
$('profile').onclick=()=>{text('notice','');$('account').showModal()}
function hideSecret(){
 $('secret').hidden=true;text('secret','');text('reveal',t(33))
 $('key').value=''
}
$('account').onclose=hideSecret
$('reveal').onclick=()=>{
 if(!$('secret').hidden)return hideSecret()
 text('secret',cloud.code);$('secret').hidden=false;text('reveal',t(76))
}
$('copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(cloud.code);text('notice',t(77))}
 catch{text('notice',t(78))}
}
$('remember').onchange=()=>{
 if($('remember').checked)localStorage.setItem('voiceKey',cloud.code)
 else localStorage.removeItem('voiceKey')
}
async function task(fn){
 lock(true)
 text('notice',t(79))
 try{const msg=await fn();refresh();text('notice',msg||'')}
 catch(e){text('notice',e.message||t(80))}
 finally{lock(false)}
}
function getName(){
 const value=username($('username').value)
 if(!value){text('notice',labels[lang][2]);$('username').focus()}
 return value
}
$('claim').onclick=()=>{
 const name=getName()
 if(!name||!cloud||cloud.username)return
 task(async()=>{
  await cloud.write(allRows,name)
  $('username').value=''
  return t(86)
 })
}
let registration
$('create').onclick=()=>{
 const name=getName()
 if(!name)return
 if(!$('consent').checked)return text('notice',t(81))
 task(async()=>{
  if(registration?.name!==name)registration={name,code:newCode()}
  cloud=await connect(registration.code,true,allRows,name)
  registration=null
  $('username').value=''
  if($('rememberNew').checked)localStorage.setItem('voiceKey',cloud.code)
  else localStorage.removeItem('voiceKey')
  status(t(82))
  return t(83)
 })
}
async function signIn(code){
 const profile=await connect(code)
 cloud=profile;allRows=profile.rows;selectRows()
 registration=null
 $('username').value=''
 hideSecret();mode(false)
 status(t(84)+' '+rows.length)
 $('account').close()
}
$('login').onclick=()=>task(()=>signIn($('key').value.trim().toLowerCase()))
$('reload').onclick=()=>task(async()=>{
 allRows=await cloud.read();selectRows()
 status(t(85))
 return t(86)
})
function leave(){
 localStorage.removeItem('voiceKey');hideSecret()
 cloud=null;allRows=[];rows=[];target=phrases[0]
 mode(false)
 $('results').replaceChildren();$('search').value=''
 $('rememberNew').checked=$('consent').checked=false
 $('username').value=''
 $('account').close()
 refresh()
}
$('logout').onclick=()=>{if(confirm(t(87)))leave()}
$('remove').onclick=()=>{
 if(confirm(t(88)))task(async()=>{await clearUploads(cloud);await cloud.erase();leave();status(t(89))})
}
refresh()
setup(()=>{
 interrupt()
 const draft=practice?'':$('draft').value
 selectRows()
 mode(false,phrases[0])
 if(!practice)$('draft').value=draft
 refresh()
})
const saved=localStorage.getItem('voiceKey')
if(saved)task(async()=>{
 try{await signIn(saved)}catch{status(t(90))}
})
