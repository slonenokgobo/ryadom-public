import {prepareInput,sealInput} from './secure-input.js'
import {minimum} from './training.js'
import {steps,privacyLabels,welcome,adaptive,practiceActions,coaching} from './studio-locales.js'
import {packs} from './packs.js'
import {chip,explain} from './explain.js'
const $=id=>document.getElementById(id)
const say=(id,s)=>$(id).textContent=s
let db
async function queue(action,key,data){
 db??=await new Promise((resolve,reject)=>{
  const r=indexedDB.open('ryadom-sealed-features',1)
  r.onupgradeneeded=()=>r.result.createObjectStore('uploads')
  r.onsuccess=()=>resolve(r.result)
  r.onerror=()=>reject(r.error)
 })
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('uploads','readwrite'),s=tx.objectStore('uploads')
  const r=action==='put'?s.put(data,key):s[action](key)
  tx.oncomplete=()=>resolve(r.result)
  tx.onabort=()=>reject(tx.error)
 })
}
export async function clearUploads(profile){
 const id=profile.localId
 for(const lang of Object.keys(packs)){
  for(const key of ['enabled-v2','modal-v1'])localStorage.removeItem(id+':'+lang+':'+key)
 }
 if(!localStorage.getItem(id))return
 await queue('delete',IDBKeyRange.bound(id,id+'~'))
 localStorage.removeItem(id)
}
export function studio(profile,lang,onAccess){
 const root=$('studio')
 let active=true,ready,verified,flushing,poll,stored,requesting=false,revision=0,started,loaded=false
 const supported=Object.hasOwn(packs,lang)
 root.hidden=!supported
 $('profileActions').hidden=!!profile
 $('studioControls').hidden=!profile
 $('meter').max=minimum
 $('meter').value=0
 $('retry').hidden=$('requestTrain').hidden=true
 $('runs').hidden=true;$('runs').open=false;$('runList').replaceChildren()
 $('lastTest').hidden=true
 for(const id of ['sync','saving','progress'])say(id,'')
 const note='Записи сохранённых фраз шифруются вашим ключом перед отправкой. Слушать их можете только вы. Netlify хранит зашифрованные данные голоса и подтверждённый текст. Для обучения и распознавания речи Modal расшифровывает эти данные, включая прошлые примеры. Для удаления данных удалите профиль.'
 say('privacy',note)
 say('permissionNote',steps[lang]?'После каждой записи зашифрованные данные голоса отправляются автоматически. Для обучения я использую только те фразы, которые вы подтвердите. Отправку можно приостановить в профиле.'+' '+note:note)
 say('dataTitle',privacyLabels[lang])
 say('permissionTitle',privacyLabels[lang])
 const [headline,intro]=welcome[lang]
 $('landscape').hidden=!!profile
 $('profile').hidden=!profile
 const artwork=document.querySelector('#landscape svg,#hero svg')
 $(profile?'hero':'landscape').append(artwork)
 say('studioTitle',headline)
 say('welcome',intro)
 $('help').open=!profile
 // Signed in, the help and privacy notes move into «Мой профиль»: the main screen is for actions.
 ;(profile?$('signedIn'):document.querySelector('main')).append($('extras'))
 $('steps').replaceChildren(...steps[lang].map(line=>{
  const li=document.createElement('li')
  li.textContent=line
  return li
 }))
 say('criteria',steps[lang]?'Проверка пройдена, если не менее 80% фраз распознаны дословно и нет ошибок в отрицаниях, например «хочу» вместо «не хочу».':'')
 say('retry','Повторить отправку')
 const [requestLabel,exact,words,left,confirmation,stalled]=adaptive[lang]
 say('studioInfo','')
 say('report','')
 const states={
  training:'Идёт обучение',
  failed:'Ошибка обучения. Отправьте новый запрос.',
  rejected:'Запрос отклонён'
 }
 const id=profile?.localId
 const prefix=id+':'+lang+':'
 const key=prefix+'modal-v1'
 // Creating a profile already takes consent to store encrypted examples in the cloud, so uploads,
 // and the learning they start, run without a second question. Only an explicit pause stops them.
 let saving=!!profile&&supported&&localStorage.getItem(key)!=='no'
 const enabled=()=>saving&&active
 const canTalk=()=>active&&!!ready
 // A request in a pending state is resubmitted: the server now starts training at once.
 const canRequest=()=>active&&!!profile&&stored?.remaining===0&&stored.state!=='training'&&!requesting
 // Plain words for people who tire easily: no "model", "training" or "test", and no decision to make.
 // Learning starts by itself once enough phrases are saved. A button appears only when something
 // needs the person: an error, or uploads that were never allowed.
 const plain=true
 const phrases=n=>n+' more '+(n===1?'phrase':'phrases')
 const m={
  title:'Ваш голос',
  learning:'Учится',
  knows:'Понимает вас',
  talk:'Можно говорить',
  matching:n=>('Уже можно пользоваться «Разговором»: приложение предложит самые похожие из ваших фраз, останется нажать нужную. Когда вы сохраните ещё фраз: '+n+', оно само поучится снова.'),
  problem:'Ошибка',
  collect:n=>('Сначала приложение не будет вас понимать, и это нормально. Каждая сохранённая фраза учит его вашему голосу. Осталось сохранить фраз: '+n+', потом оно само начнёт учиться.'),
  // The whole path, visible from the first minute, so a poor first result reads as step one, not a verdict.
  path:['Запишите свои фразы','Приложение учится','«Разговор»: приложение понимает вас'],
  of:(done,goal)=>(done+' из '+goal),
  more:n=>('Приложение уже понимает вас, можно пользоваться «Разговором». Когда вы сохраните ещё фраз: '+n+', оно само поучится снова.'),
  confirm:n=>('Хороший результат: приложение хорошо вас поняло. Чтобы оно убедилось, осталось сохранить фраз: '+n+'.'),
  retry:n=>('Приложению нужно больше ваших фраз. Осталось сохранить фраз: '+n+', потом оно само попробует снова.'),
  start:'Фраз достаточно. Приложение готово учиться понимать ваш голос.',
  running:'Приложение учится понимать ваш голос по сохранённым фразам. Это занимает до часа. Ждать не нужно: можно практиковаться дальше или вернуться позже.',
  broken:'Во время обучения что-то пошло не так. Ваши фразы сохранены.',
  allow:'Начать учиться моему голосу',
  again:'Попробовать снова',
  saved:'Сохранено',
  result:(score,size)=>('Последняя проверка: без ошибок понято фраз: '+score+' из '+size+'.'),
  savedCount:n=>('Сохранено фраз: '+n),
  savedHelp:n=>[('Вы сохранили фраз со своим голосом на этом языке: '+n+'.'),
   'Приложение учится по ним. Оно само начинает учиться, когда фраз достаточно, и снова после нескольких новых фраз.'],
  // What each status badge means, shown when it is tapped.
  stateHelp:{
   learning:['Приложение учится понимать ваш голос по сохранённым фразам. Это занимает до часа.',
    'Ждать не нужно: можно практиковаться дальше или вернуться позже.'],
   problem:['Последнее обучение не завершилось. Ваши фразы сохранены.',
    'Нажмите «Попробовать снова» ниже. Если ошибка повторится, сообщите тем, кто настроил вам приложение.'],
   knows:['Приложение прошло проверку: без ошибок поняло не меньше 4 из каждых 5 проверочных фраз.',
    '«Разговор» открыт. С новыми фразами оно продолжает учиться.'],
   talk:['Приложение уже училось на вашем голосе, но пока понимает не все слова.',
    '«Разговор» открыт: приложение предлагает самые похожие из ваших фраз, а вы нажимаете нужную. С новыми фразами оно учится дальше.']
  },
  checkTitle:'Проверка после обучения',
  checkHelp:(r)=>[('После каждого обучения приложение проверяет себя на ваших фразах, на которых оно не училось: '+r.size+'.'),
   ('Без единой ошибки понято: '+r.score+' из '+r.size+'.'),
   r.wordScore!=null?('Если считать отдельные слова, верно '+r.wordScore+'%.'):'',
   r.warnings?('В '+r.warnings+' из них оно перепутало отрицание (например, «хочу» вместо «не хочу»). Из-за этого проверка не засчитывается.'):'',
   'Чтобы пройти проверку, нужно понять без ошибок не меньше 4 из каждых 5 фраз и не перепутать ни одного отрицания. До этого «Разговор» предлагает самые похожие из ваших фраз.'],
  runsHelp:['Каждая строка — одно обучение или проверка, со временем начала и конца.',
   '«Обучение на фразах: N, проверка на M»: приложение училось на N ваших фразах и проверило себя на M других.',
   '«Без ошибок M из N фраз»: проверочные фразы, понятые дословно.',
   '«Слов верно»: доля отдельных слов, понятых правильно.',
   '«Обычное распознавание»: сколько проверочных фраз без ошибок поняло распознавание, не обученное на вашем голосе. Так видно, что дало обучение.',
   '«Перепутано отрицание»: пропущено или добавлено «не», например «хочу» вместо «не хочу».',
   '«Проверка пройдена»: не меньше 4 из 5 без ошибок и ни одного перепутанного отрицания. Зелёная строка — то, что сейчас использует «Разговор»: лучший результат.',
   '«Из «Разговора»»: фразы, которые вы выбрали в «Разговоре». Они помогают учиться, но для проверки не используются.'],
  numbers:'Что значат эти числа?'
 }
 say('modelTitle',m.title)
 // Every run with its date and result, so the owner and the person can see what happened.
 const when=ms=>new Date(ms).toLocaleString(lang,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
 const pct=(a,b)=>Math.round(100*a/b)+'%'
 say('runsTitle','История обучения')
 async function history(){
  if(!$('runs').open||!active)return
  let runs
  try{runs=await api('history')}catch{return}
  if(!Array.isArray(runs))return
  if(!active)return
  const key=document.createElement('li')
  key.className='key'
  key.append(chip(m.numbers,'История обучения',m.runsHelp,'link'))
  $('runList').replaceChildren(key,...runs.map(r=>{
   const li=document.createElement('li'),res=r.result
   if(r.inUse)li.className='use'
   const head=document.createElement('b')
   head.textContent=when(r.at)+(res?.at?' → '+when(res.at).split(/,\s*/).pop():'')+(r.inUse?' · '+'используется в «Разговоре»':'')
   const what=r.check?('Проверка обычного распознавания (фраз: '+r.tested+')'):
    ('Обучение на фразах: '+r.trained+(r.fromTalk?' (из «Разговора»: '+r.fromTalk+')':'')+', проверка на '+r.tested)
   const out=res?('без ошибок '+res.score+' из '+res.size+' фраз ('+pct(res.score,res.size)+')')+
     (res.wordScore!=null?' · слов верно '+res.wordScore+'%':'')+
     (res.baseline!=null?(' · обычное распознавание: '+res.baseline+' из 5 без ошибок'):'')+
     (res.warnings?' · перепутано отрицание: '+res.warnings:'')+
     (r.status==='passed'?' · проверка пройдена':''):
    r.status==='training'?'идёт обучение…':r.status==='failed'?'ошибка':'нет результата'
   const note=document.createElement('span')
   note.className='note'
   note.textContent=what+' — '
   li.append(head,document.createElement('br'),note,out)
   return li
  }))
 }
 $('runs').ontoggle=history
 const broken=()=>['failed','rejected'].includes(stored?.state)
 // "12 фраз": Russian plural forms.
 const count=n=>n+' '+(n%10===1&&n%100!==11?'фраза':n%10>=2&&n%10<=4&&(n%100<10||n%100>=20)?'фразы':'фраз')
 function indicator(first=false){
  say('upload',practiceActions[lang][1])
  $('upload').hidden=!enabled()
  $('workspace').hidden=!profile
  // Ask only when learning cannot start on its own.
  $('requestTrain').hidden=!canRequest()||(enabled()&&!broken())
  const state=stored?.state,remaining=stored?.remaining,failed=broken()
  const kind=state==='training'?'learning':failed?'problem':verified?'knows':ready?'talk':''
  say('modelState',kind?m[kind]:'')
  $('modelState').hidden=!kind
  $('modelState').onclick=()=>explain(m[kind],m.stateHelp[kind])
  $('modelState').className=state==='training'?'busy':failed?'bad':ready?'good':''
  // One line for the whole card; the steps, counts and history open with a tap.
  const brief=!stored?'':state==='training'?'учится…':failed?'ошибка':ready?count(stored.count)+' · '+(verified?'понимает вас ✓':'можно говорить'):
   !remaining?'фраз достаточно':'сохранено '+(stored.goal-remaining)+' из '+stored.goal
  say('modelBrief',brief)
  $('modelBrief').className=$('modelState').className
  const info=!stored?'':state==='training'?m.running:failed?m.broken:
   !remaining?m.start:verified?m.more(remaining):ready?m.matching(remaining):stored.confirm?m.confirm(remaining):stored.report?m.retry(remaining):m.collect(remaining)
  say('studioInfo',plain?info:state==='training'||failed?states[state]:stored?.confirm?confirmation:ready&&remaining?coaching[lang][0]:'')
  say('requestTrain',failed?m.again:m.allow)
  const step=state==='training'?1:ready?2:0
  $('journey').hidden=!plain||!stored
  $('journey').replaceChildren(...m.path.map((label,i)=>{
   const li=document.createElement('li')
   li.className=i<step?'done':i===step?'now':''
   if(i===step)li.setAttribute('aria-current','step')
   li.textContent=label+(i===0&&step===0&&stored?.goal?' · '+'сохранено '+m.of(stored.goal-stored.remaining,stored.goal):'')
   return li
  }))
  onAccess(canTalk(),first)
 }
 indicator()
 const api=(op,extra,body)=>profile.voice(op,lang,extra,body)
 const unavailable='Пока не удалось загрузить прогресс. Скоро попробуем снова.'
 async function refresh(){
  if(!active||!profile||!supported)return
  try{
   const turn=++revision
   const r=await api('status')
   if(!active||turn!==revision)return
   stored=r
   // Talk uses the best model there is: a verified one, or else the latest trained one with phrase matching.
   ready=r.count>=minimum&&(r.ready||r.usable)
   verified=!!ready&&ready===r.ready
   indicator(!loaded)
   loaded=true
   const {report,goal,remaining}=r
   $('runs').hidden=!r.report&&r.state==='idle'&&!r.usable&&!r.ready
   history()
   const training=r.state==='training'
   $('meter').max=goal||minimum
   // An indeterminate bar while training: there is no reliable progress to show.
   if(training)$('meter').removeAttribute('value')
   else $('meter').value=goal?goal-remaining:0
   // Under the one-line summary the bar shows only the way to the first model, or learning in progress.
   $('meter').hidden=!training&&(!goal||!remaining||!!ready)
   const totals=[plain?chip(m.savedCount(r.count),m.savedCount(r.count),m.savedHelp(r.count),'link'):m.saved+' · '+r.count]
   if(remaining&&!training&&!plain)totals.push(left+' · '+remaining)
   // The bar under the count needs words too: it fills up to the next learning run.
   if(remaining&&!training&&plain){
    const done=goal-remaining,first=!r.usable&&!r.ready
    const label=first?('Сохранено до начала обучения: '+done+' из '+goal):('Новых фраз для следующего обучения: '+done+' из '+goal)
    totals.push(chip(label,label,[('Полоска под надписью показывает, сколько новых фраз вы сохранили'+(first?'':' после прошлого обучения')+'. Когда она заполнится (фраз: '+goal+'), приложение само '+(first?'начнёт учиться':'снова поучится')+' вашему голосу.'+(first?'':' Пустая полоска значит, что приложение только что поучилось на всех ваших фразах.')),
     ('Осталось фраз: '+remaining+'.')],'link'))
   }
   $('progress').replaceChildren(...totals.map(value=>{
    if(typeof value!=='string')return value
    const span=document.createElement('span')
    span.textContent=value
    return span
   }))
   const lines=[]
   if(report){
    const percent=Math.floor(100*report.score/report.size)
    lines.push(plain?m.result(report.score,report.size)+' ('+percent+'%)':exact+' · '+report.score+' / '+report.size+' ('+percent+'%)')
    if(report.wordScore!=null)lines.push(plain?'Отдельных слов понято верно: '+report.wordScore+'%':words+' · '+report.wordScore+'%')
    if(report.warnings)lines.push('Перепутано отрицание («хочу» вместо «не хочу»): '+report.warnings)
    if(report.stalled)lines.push(stalled)
   }
   say('report',lines.filter(Boolean).join('\n'))
   say('lastTest',report&&!training&&plain?m.result(report.score,report.size):'')
   $('lastTest').hidden=!(report&&!training&&plain)
   $('lastTest').onclick=()=>explain(m.checkTitle,m.checkHelp(report))
   clearTimeout(poll)
   if(training)poll=setTimeout(refresh,30000)
   // Start learning by itself, once per saved count, so a failure never loops.
   if(canRequest()&&enabled()&&!broken()&&started!==r.count){started=r.count;learn()}
  }catch{if(active){say('progress',unavailable);clearTimeout(poll);poll=setTimeout(refresh,60000)}}
 }
 async function drain(){
  const range=IDBKeyRange.bound(prefix,prefix+'~')
  while(enabled()){
   const [k]=await queue('getAllKeys',range)
   if(!k)return
   const item=await queue('get',k)
   if(!item)continue
   const bytes=item.encrypted
   if(!enabled())return
   await api(item.op,{clip:item.clip,...item.extra},bytes)
   await queue('delete',k)
  }
 }
 async function flush(){
  if(!enabled())return
  if(flushing){await flushing;return flush()}
  flushing=drain()
  try{
   await flushing
   if(!active)return
   $('retry').hidden=true
   say('saving','')
   say('sync','')
  }catch(e){
   if(active){
    $('retry').hidden=false
    say('saving','Не отправлено · Повторите выше')
    say('sync','До отправки хранится на устройстве в зашифрованном виде.')
   }
   throw e
  }finally{flushing=null}
 }
 async function enqueue(op,clip,bytes,extra){
  const encrypted=bytes
  localStorage.setItem(id,'outbox')
  await queue('put',prefix+clip+':'+op,{op,clip,encrypted,extra})
 }
 function retry(){
  if(enabled())flush().then(refresh).catch(()=>{})
 }
 async function authorize(action){
  if(enabled())return true
  const dialog=$('permission')
  if(!active||!profile||dialog.open)return false
  say('allow',steps[lang]?'Разрешить и '+action.toLowerCase():action)
  dialog.returnValue=''
  dialog.showModal()
  await new Promise(resolve=>dialog.addEventListener('close',resolve,{once:true}))
  if(!active||dialog.returnValue!=='yes')return false
  localStorage.setItem(key,'yes')
  saving=true
  indicator()
  retry()
  return true
 }
 $('upload').onclick=()=>{
  saving=false
  localStorage.setItem(key,'no')
  indicator()
  say('saving','')
 }
 $('retry').onclick=retry
 async function learn(){
  if(!canRequest())return
  requesting=true
  $('requestTrain').hidden=true
  try{
   await flush()
   if(enabled())await api('request',{consent:'modal-v1'})
  }catch{if(active)say('sync',packs[lang][80])}
  finally{requesting=false;await refresh()}
 }
 $('requestTrain').onclick=async()=>{
  if(canRequest()&&await authorize($('requestTrain').textContent))learn()
 }
 function resume(){if(!document.hidden)enabled()?retry():refresh()}
 window.addEventListener('online',resume)
 document.addEventListener('visibilitychange',resume)
 refresh()
 if(enabled())queue('getAllKeys',IDBKeyRange.bound(prefix,prefix+'~')).then(keys=>{if(keys.length)retry()}).catch(()=>{})
 return {
  close(){active=false;clearTimeout(poll);window.removeEventListener('online',resume);document.removeEventListener('visibilitychange',resume)},
  authorize, canTalk,
  // The personal model, for practice scores. A validated model keeps working while the next round trains.
  get model(){return {ready:!!ready&&enabled(),verified,state:stored?.state,remaining:stored?.remaining,goal:stored?.goal}},
  record(samples){
   if(!enabled())return
   const clip=crypto.randomUUID()
   const copy=samples.slice()
   say('saving','')
   const saved=prepareInput(profile.profileId,lang,clip,copy).then(async({encrypted,decode})=>{
    await enqueue('clip',clip,encrypted)
    return decode
   }).finally(()=>copy.fill(0)).catch(e=>{
    if(active)say('saving','Ошибка памяти. Запись не сохранена.')
    throw e
   })
   saved.then(flush).then(refresh).catch(()=>{})
   return {
    async label(text,source){
     await saved
     if(!enabled())throw Error(unavailable)
     await enqueue('label',clip,await sealInput(profile.profileId,lang,clip,'label',new TextEncoder().encode(text)),source?{source}:undefined)
     await flush()
     await refresh()
    },
    // Ordinary GigaAM always, the person's own model too once one exists: {stock, own}.
    async test(){
     const decode=await saved
     await flush()
     if(!enabled())throw Error()
     await api('test',{clip,...(ready?{job:ready}:{}),consent:'modal-v1'})
     for(let i=0;i<90&&active;i++){
      await new Promise(resolve=>setTimeout(resolve,2000))
      const r=await api('result',{clip})
      if(r.pending)continue
      const text=await decode(r.text)
      try{const both=JSON.parse(text);if(both&&typeof both==='object')return both}catch{}
      return text?{own:text}:{}
     }
     return {}
    }
   }
  }
 }
}
