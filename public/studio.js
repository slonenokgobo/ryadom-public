import {prepareInput,sealInput} from './secure-input.js'
import {minimum} from './training.js'
import {steps,privacyLabels,welcome,adaptive,copy,guide,practiceActions,coaching} from './studio-locales.js'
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
 const tr=(en,ru)=>lang==='ru'?ru:en
 const root=$('studio')
 let active=true,ready,verified,flushing,poll,stored,requesting=false,revision=0,started
 const supported=Object.hasOwn(packs,lang)
 const c=copy[lang]?.split('|')
 root.hidden=!supported
 $('profileActions').hidden=!!profile
 $('studioControls').hidden=!profile
 $('meter').max=minimum
 $('meter').value=0
 $('retry').hidden=$('requestTrain').hidden=true
 $('runs').hidden=true;$('runs').open=false;$('runList').replaceChildren()
 $('lastTest').hidden=true
 for(const id of ['sync','saving','progress'])say(id,'')
 const note=c?.[0]||tr('Recordings of saved phrases are encrypted with your key before upload. Only you can listen to them. Netlify stores encrypted voice data and confirmed text. Modal decrypts them, including earlier examples, for training and speech recognition. Delete your profile to erase them.',
 'Записи сохранённых фраз шифруются вашим ключом перед отправкой. Слушать их можете только вы. Netlify хранит зашифрованные данные голоса и подтверждённый текст. Для обучения и распознавания речи Modal расшифровывает эти данные, включая прошлые примеры. Для удаления данных удалите профиль.')
 say('privacy',note)
 say('permissionNote',steps[lang]?tr('Each time you stop recording, encrypted voice data is sent automatically. Only phrases you confirm are used for learning. You can pause uploads in your profile.','После каждой записи зашифрованные данные голоса отправляются автоматически. Для обучения я использую только те фразы, которые вы подтвердите. Отправку можно приостановить в профиле.')+' '+note:note)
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
 $('steps').replaceChildren(...(steps[lang]||[packs[lang][51],guide[lang][0],packs[lang][49]]).map(line=>{
  const li=document.createElement('li')
  li.textContent=line
  return li
 }))
 say('criteria',steps[lang]?tr('A check passes when at least 80% of phrases match exactly and the check finds no changes in negation, such as “can” becoming “can’t”.','Проверка пройдена, если не менее 80% фраз распознаны дословно и нет ошибок в отрицаниях, например «хочу» вместо «не хочу».'):'')
 say('retry',tr('Retry upload','Повторить отправку'))
 const [requestLabel,exact,words,left,confirmation,stalled]=adaptive[lang]||adaptive.en
 say('studioInfo','')
 say('report','')
 const states={
  training:c?.[6]||tr('Training in progress','Идёт обучение'),
  failed:tr('Training failed. Request another run.','Ошибка обучения. Отправьте новый запрос.'),
  rejected:tr('Request declined','Запрос отклонён')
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
 // needs the person: an error, or uploads that were never allowed. Long text is English and Russian only.
 const plain=['en','ru'].includes(lang)
 const phrases=n=>n+' more '+(n===1?'phrase':'phrases')
 const m={
  title:tr('Your voice','Ваш голос'),
  learning:c?.[6]||tr('Learning now','Учится'),
  knows:c?.[7]||tr('Understands you','Понимает вас'),
  talk:tr('Talk is on','Можно говорить'),
  matching:n=>tr('You can use Talk now. The app offers the closest of your saved phrases, so you just tap the right one. After '+phrases(n)+' it will learn more by itself.','Уже можно пользоваться «Разговором»: приложение предложит самые похожие из ваших фраз, останется нажать нужную. Когда вы сохраните ещё фраз: '+n+', оно само поучится снова.'),
  problem:tr('Problem','Ошибка'),
  collect:n=>tr('At first the app won’t understand you, and that’s normal. Each phrase you save teaches it your voice. After '+phrases(n)+' it starts learning by itself.','Сначала приложение не будет вас понимать, и это нормально. Каждая сохранённая фраза учит его вашему голосу. Осталось сохранить фраз: '+n+', потом оно само начнёт учиться.'),
  // The whole path, visible from the first minute, so a poor first result reads as step one, not a verdict.
  path:[tr('Record your phrases','Запишите свои фразы'),tr('The app learns your voice','Приложение учится'),tr('Talk: the app understands you','«Разговор»: приложение понимает вас')],
  of:(done,goal)=>tr(done+' of '+goal,done+' из '+goal),
  more:n=>tr('The app understands you now, and you can use Talk. After '+phrases(n)+' it will learn again by itself.','Приложение уже понимает вас, можно пользоваться «Разговором». Когда вы сохраните ещё фраз: '+n+', оно само поучится снова.'),
  confirm:n=>tr('Good progress: the app understood you well. Save '+phrases(n)+' so it can make sure.','Хороший результат: приложение хорошо вас поняло. Чтобы оно убедилось, осталось сохранить фраз: '+n+'.'),
  retry:n=>tr('The app needs more of your phrases to understand you well. Save '+phrases(n)+' and it will try again by itself.','Приложению нужно больше ваших фраз. Осталось сохранить фраз: '+n+', потом оно само попробует снова.'),
  start:tr('Enough phrases saved. The app is ready to learn your voice.','Фраз достаточно. Приложение готово учиться понимать ваш голос.'),
  running:tr('The app is learning your voice from your saved phrases. This takes up to an hour. You don’t need to wait here: keep practising or come back later.','Приложение учится понимать ваш голос по сохранённым фразам. Это занимает до часа. Ждать не нужно: можно практиковаться дальше или вернуться позже.'),
  broken:tr('Something went wrong while learning. Your phrases are safe.','Во время обучения что-то пошло не так. Ваши фразы сохранены.'),
  allow:tr('Start learning my voice','Начать учиться моему голосу'),
  again:tr('Try again','Попробовать снова'),
  saved:c?.[8]||tr('Saved','Сохранено'),
  result:(score,size)=>tr('Last check: '+score+' of '+size+' phrases understood without a mistake.','Последняя проверка: без ошибок понято фраз: '+score+' из '+size+'.'),
  savedCount:n=>tr('Phrases saved: '+n,'Сохранено фраз: '+n),
  savedHelp:n=>[tr('You have saved '+n+' phrases with your voice in this language.','Вы сохранили фраз со своим голосом на этом языке: '+n+'.'),
   tr('The app learns your voice from them. It starts learning by itself when you have enough, and again after each few new phrases.','Приложение учится по ним. Оно само начинает учиться, когда фраз достаточно, и снова после нескольких новых фраз.')],
  // What each status badge means, shown when it is tapped.
  stateHelp:{
   learning:[tr('The app is learning your voice from the phrases you saved. It takes up to an hour.','Приложение учится понимать ваш голос по сохранённым фразам. Это занимает до часа.'),
    tr('You don’t need to wait: keep practising or come back later.','Ждать не нужно: можно практиковаться дальше или вернуться позже.')],
   problem:[tr('The last learning run did not finish. Your phrases are safe.','Последнее обучение не завершилось. Ваши фразы сохранены.'),
    tr('Tap “Try again” below. If it happens again, tell the people who set up the app for you.','Нажмите «Попробовать снова» ниже. Если ошибка повторится, сообщите тем, кто настроил вам приложение.')],
   knows:[tr('The app passed its check: it understood at least 4 of every 5 test phrases without a mistake.','Приложение прошло проверку: без ошибок поняло не меньше 4 из каждых 5 проверочных фраз.'),
    tr('Talk is open. It keeps learning as you save more phrases.','«Разговор» открыт. С новыми фразами оно продолжает учиться.')],
   talk:[tr('The app has learned from your voice, but it does not understand every word yet.','Приложение уже училось на вашем голосе, но пока понимает не все слова.'),
    tr('Talk is open: it offers the closest of your saved phrases, and you tap the right one. It learns more as you save more phrases.','«Разговор» открыт: приложение предлагает самые похожие из ваших фраз, а вы нажимаете нужную. С новыми фразами оно учится дальше.')]
  },
  checkTitle:tr('The check after learning','Проверка после обучения'),
  checkHelp:(r)=>[tr('After each learning run the app tests itself on '+r.size+' of your phrases that it did not learn from.','После каждого обучения приложение проверяет себя на ваших фразах, на которых оно не училось: '+r.size+'.'),
   tr(r.score+' of '+r.size+' were understood without a single mistake.','Без единой ошибки понято: '+r.score+' из '+r.size+'.'),
   r.wordScore!=null?tr('Counting single words, '+r.wordScore+'% were right.','Если считать отдельные слова, верно '+r.wordScore+'%.'):'',
   r.warnings?tr('In '+r.warnings+' of them it flipped a “no” (for example “I want” instead of “I don’t want”). That always fails the check.','В '+r.warnings+' из них оно перепутало отрицание (например, «хочу» вместо «не хочу»). Из-за этого проверка не засчитывается.'):'',
   tr('To pass, at least 4 of every 5 must be understood without a mistake, with no flipped “no”. Until then Talk offers your closest saved phrases to tap.','Чтобы пройти проверку, нужно понять без ошибок не меньше 4 из каждых 5 фраз и не перепутать ни одного отрицания. До этого «Разговор» предлагает самые похожие из ваших фраз.')],
  runsHelp:[tr('Each row is one time the app learned or checked itself, with the start and end time.','Каждая строка — одно обучение или проверка, со временем начала и конца.'),
   tr('“Learned from N phrases, tested on M”: it learned from N of your phrases, then tested itself on M others.','«Обучение на фразах: N, проверка на M»: приложение училось на N ваших фразах и проверило себя на M других.'),
   tr('“M of N phrases without a mistake”: test phrases it understood exactly.','«Без ошибок M из N фраз»: проверочные фразы, понятые дословно.'),
   tr('“Words right”: share of single words it got right in the test.','«Слов верно»: доля отдельных слов, понятых правильно.'),
   tr('“Ordinary recognition”: how many test phrases ordinary speech recognition, not trained on your voice, understood exactly. It shows what learning added.','«Обычное распознавание»: сколько проверочных фраз без ошибок поняло распознавание, не обученное на вашем голосе. Так видно, что дало обучение.'),
   tr('“Flipped no”: a “no” was lost or added, like “I want” instead of “I don’t want”.','«Перепутано отрицание»: пропущено или добавлено «не», например «хочу» вместо «не хочу».'),
   tr('“Passed”: at least 4 of every 5 without a mistake and no flipped “no”. The green row is the one Talk uses now: the best so far.','«Проверка пройдена»: не меньше 4 из 5 без ошибок и ни одного перепутанного отрицания. Зелёная строка — то, что сейчас использует «Разговор»: лучший результат.'),
   tr('“From Talk”: phrases you tapped in Talk. They help learning but are never used for the test.','«Из «Разговора»»: фразы, которые вы выбрали в «Разговоре». Они помогают учиться, но для проверки не используются.')],
  numbers:tr('What do these numbers mean?','Что значат эти числа?')
 }
 say('modelTitle',m.title)
 // Every run with its date and result, so the owner and the person can see what happened.
 const when=ms=>new Date(ms).toLocaleString(lang,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
 const pct=(a,b)=>Math.round(100*a/b)+'%'
 say('runsTitle',tr('Learning history','История обучения'))
 async function history(){
  if(!$('runs').open||!active)return
  let runs
  try{runs=await api('history')}catch{return}
  if(!Array.isArray(runs))return
  if(!active)return
  const key=document.createElement('li')
  key.className='key'
  key.append(chip(m.numbers,tr('Learning history','История обучения'),m.runsHelp,'link'))
  $('runList').replaceChildren(key,...runs.map(r=>{
   const li=document.createElement('li'),res=r.result
   if(r.inUse)li.className='use'
   const head=document.createElement('b')
   head.textContent=when(r.at)+(res?.at?' → '+when(res.at).split(/,\s*/).pop():'')+(r.inUse?' · '+tr('used in Talk','используется в «Разговоре»'):'')
   const what=r.check?tr('Checked ordinary recognition on '+r.tested+' phrases','Проверка обычного распознавания (фраз: '+r.tested+')'):
    tr('Learned from '+r.trained+' phrases'+(r.fromTalk?' ('+r.fromTalk+' from Talk)':'')+', tested on '+r.tested,
       'Обучение на фразах: '+r.trained+(r.fromTalk?' (из «Разговора»: '+r.fromTalk+')':'')+', проверка на '+r.tested)
   const out=res?tr(res.score+' of '+res.size+' phrases without a mistake ('+pct(res.score,res.size)+')','без ошибок '+res.score+' из '+res.size+' фраз ('+pct(res.score,res.size)+')')+
     (res.wordScore!=null?tr(' · words right ',' · слов верно ')+res.wordScore+'%':'')+
     (res.baseline!=null?tr(' · ordinary recognition: '+res.baseline+' of 5 without a mistake',' · обычное распознавание: '+res.baseline+' из 5 без ошибок'):'')+
     (res.warnings?tr(' · flipped no: ',' · перепутано отрицание: ')+res.warnings:'')+
     (r.status==='passed'?tr(' · check passed',' · проверка пройдена'):''):
    r.status==='training'?tr('learning now…','идёт обучение…'):r.status==='failed'?tr('failed','ошибка'):tr('no result','нет результата')
   const note=document.createElement('span')
   note.className='note'
   note.textContent=what+' — '
   li.append(head,document.createElement('br'),note,out)
   return li
  }))
 }
 $('runs').ontoggle=history
 const broken=()=>['failed','rejected'].includes(stored?.state)
 function indicator(){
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
   li.textContent=label+(i===0&&step===0&&stored?.goal?' · '+tr('saved ','сохранено ')+m.of(stored.goal-stored.remaining,stored.goal):'')
   return li
  }))
  onAccess(canTalk())
 }
 indicator()
 const api=(op,extra,body)=>profile.voice(op,lang,extra,body)
 const unavailable=tr('Could not load progress. Trying again shortly.','Пока не удалось загрузить прогресс. Скоро попробуем снова.')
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
   indicator()
   const {report,goal,remaining}=r
   $('runs').hidden=!r.report&&r.state==='idle'&&!r.usable&&!r.ready
   history()
   const training=r.state==='training'
   $('meter').max=goal||minimum
   // An indeterminate bar while training: there is no reliable progress to show.
   if(training)$('meter').removeAttribute('value')
   else $('meter').value=goal?goal-remaining:0
   $('meter').hidden=!training&&(!goal||!remaining)
   const totals=[plain?chip(m.savedCount(r.count),m.savedCount(r.count),m.savedHelp(r.count),'link'):m.saved+' · '+r.count]
   if(remaining&&!training&&!plain)totals.push(left+' · '+remaining)
   // The bar under the count needs words too: it fills up to the next learning run.
   if(remaining&&!training&&plain){
    const done=goal-remaining,first=!r.usable&&!r.ready
    const label=first?tr('Saved before learning starts: '+done+' of '+goal,'Сохранено до начала обучения: '+done+' из '+goal):tr('New phrases for the next learning: '+done+' of '+goal,'Новых фраз для следующего обучения: '+done+' из '+goal)
    totals.push(chip(label,label,[tr('The bar below shows how many new phrases you have saved'+(first?'':' since the last learning')+'. When it is full ('+goal+' phrases), the app '+(first?'starts learning':'learns')+' your voice'+(first?'':' again')+' by itself.'+(first?'':' An empty bar means the app has just learned from all your phrases.'),'Полоска под надписью показывает, сколько новых фраз вы сохранили'+(first?'':' после прошлого обучения')+'. Когда она заполнится (фраз: '+goal+'), приложение само '+(first?'начнёт учиться':'снова поучится')+' вашему голосу.'+(first?'':' Пустая полоска значит, что приложение только что поучилось на всех ваших фразах.')),
     tr('Phrases left: '+remaining+'.','Осталось фраз: '+remaining+'.')],'link'))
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
    if(report.wordScore!=null)lines.push(plain?tr('Single words right: ','Отдельных слов понято верно: ')+report.wordScore+'%':words+' · '+report.wordScore+'%')
    if(report.warnings)lines.push(tr('Flipped “no” (like “I want” instead of “I don’t want”): ','Перепутано отрицание («хочу» вместо «не хочу»): ')+report.warnings)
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
    say('saving',tr('Upload pending · Retry above','Не отправлено · Повторите выше'))
    say('sync',tr('Encrypted on this device until uploaded.','До отправки хранится на устройстве в зашифрованном виде.'))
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
  say('allow',steps[lang]?tr('Allow and ','Разрешить и ')+action.toLowerCase():action)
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
  authorize, canTalk, tr,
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
    if(active)say('saving',tr('Could not save encrypted features. Please retry.','Ошибка памяти. Запись не сохранена.'))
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
    async test(){
     const decode=await saved
     await flush()
     if(!enabled()||!ready)throw Error()
     await api('test',{clip,job:ready,consent:'modal-v1'})
     for(let i=0;i<90&&active;i++){
      await new Promise(resolve=>setTimeout(resolve,2000))
      const r=await api('result',{clip})
      if(!r.pending)return decode(r.text)
     }
     return ''
    }
   }
  }
 }
}
