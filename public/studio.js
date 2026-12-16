import {prepareInput,sealInput} from './secure-input.js'
import {minimum,requiredMatches} from './training.js'
import {steps,privacyLabels,welcome,adaptive,copy,guide,practiceActions,coaching} from './studio-locales.js'
import {packs} from './packs.js'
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
 let active=true,ready,flushing,poll,stored,requesting=false,revision=0
 const supported=Object.hasOwn(packs,lang)
 const c=copy[lang]?.split('|')
 root.hidden=!supported
 $('profileActions').hidden=!!profile
 $('studioControls').hidden=!profile
 $('meter').max=minimum
 $('meter').value=0
 $('retry').hidden=$('requestTrain').hidden=true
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
 let saving=!!profile&&supported&&localStorage.getItem(key)==='yes'
 const enabled=()=>saving&&active
 const canTalk=()=>active&&!!ready
 // A request in a pending state is resubmitted: the server now starts training at once.
 const canRequest=()=>active&&!!profile&&stored?.remaining===0&&stored.state!=='training'&&!requesting
 // Plain-language model card. Long explanations exist in English and Russian only;
 // other languages keep their translated short labels.
 const plain=['en','ru'].includes(lang)
 const m={
  title:tr('Your voice model','Ваша модель голоса'),
  collecting:tr('Collecting phrases','Сбор фраз'),
  trainable:tr('Ready to train','Можно обучать'),
  training:c?.[6]||tr('Training…','Обучается…'),
  ready:c?.[7]||tr('Ready','Готова'),
  error:tr('Error','Ошибка'),
  collect:n=>tr('Save '+n+' more '+(n===1?'phrase':'phrases')+'. Then you can train a model that learns your voice.','Сохраните ещё несколько фраз (осталось: '+n+'). Затем можно обучить модель на вашем голосе.'),
  more:n=>tr('Your model works. Save '+n+' more '+(n===1?'phrase':'phrases')+' to update it.','Модель работает. Чтобы её обновить, сохраните ещё фраз: '+n+'.'),
  first:tr('You have saved enough phrases. Training teaches Whisper your voice from them, then tests it on phrases it did not learn from. It takes up to an hour, and you can keep practising.',
   'Фраз уже достаточно. При обучении Whisper учится понимать ваш голос, а затем проверяется на фразах, которых не слышал. Это занимает до часа, практиковаться можно дальше.'),
  update:tr('Train again so the model also learns from your new phrases. The current model keeps working meanwhile.','Обучите модель ещё раз, чтобы она учла новые фразы. Текущая модель пока продолжит работать.'),
  confirm:tr('The last test passed. Train once more so it is confirmed on new phrases.','Последняя проверка пройдена. Обучите ещё раз, чтобы подтвердить результат на новых фразах.'),
  retrain:tr('The last test did not pass yet. Train again with your new phrases.','Последняя проверка пока не пройдена. Обучите модель ещё раз с новыми фразами.'),
  running:tr('Learning from your recordings, then testing on ones it has not heard. This can take up to an hour. You can keep practising: this card updates by itself.','Модель учится на ваших записях, затем проверяется на тех, что не слышала. Это может занять до часа. Можно продолжать практику: статус обновится сам.'),
  broken:tr('Training stopped with an error. Your recordings are safe. Try again.','Обучение остановилось из-за ошибки. Записи сохранены. Попробуйте снова.'),
  train:c?.[2]||tr('Train my model','Обучить модель'),
  refresh:c?.[4]||tr('Update my model','Обновить модель'),
  again:tr('Try again','Попробовать снова'),
  saved:c?.[8]||tr('Saved','Сохранено'),
  result:(score,size,passed,need)=>tr('Last test: '+score+' of '+size+' phrases recognised exactly · '+(passed?'passed':'needs '+need),
   'Последняя проверка: без ошибок '+score+' из '+size+' · '+(passed?'пройдена':'нужно '+need))
 }
 say('modelTitle',m.title)
 function indicator(){
  say('upload',practiceActions[lang][1])
  $('upload').hidden=!enabled()
  $('workspace').hidden=!profile
  $('requestTrain').hidden=!canRequest()
  const state=stored?.state,remaining=stored?.remaining
  const failed=['failed','rejected'].includes(state)
  const chip=!stored?'':state==='training'?m.training:failed?m.error:remaining===0?m.trainable:ready?m.ready:m.collecting
  say('modelState',chip)
  $('modelState').className=state==='training'?'busy':failed?'bad':ready&&remaining?'good':''
  const info=!stored?'':state==='training'?m.running:failed?m.broken:
   remaining?(ready?m.more(remaining):m.collect(remaining)):
   stored.confirm?m.confirm:ready?m.update:stored.report?m.retrain:m.first
  say('studioInfo',plain?info:state==='training'||failed?states[state]:stored?.confirm?confirmation:ready&&remaining?coaching[lang][0]:'')
  say('requestTrain',failed?m.again:ready&&!stored?.confirm?m.refresh:m.train)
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
   ready=r.count>=minimum&&r.ready
   indicator()
   const {report,goal,remaining}=r
   const training=r.state==='training'
   $('meter').max=goal||minimum
   // An indeterminate bar while training: there is no reliable progress to show.
   if(training)$('meter').removeAttribute('value')
   else $('meter').value=goal?goal-remaining:0
   $('meter').hidden=!training&&(!goal||!remaining)
   const totals=[m.saved+' · '+r.count]
   if(remaining&&!training)totals.push((steps[lang]?(ready?tr('Until update','До обновления'):tr('Until training','До обучения')):left)+' · '+remaining)
   $('progress').replaceChildren(...totals.map(value=>{
    const span=document.createElement('span')
    span.textContent=value
    return span
   }))
   const lines=[]
   if(report){
    const percent=Math.floor(100*report.score/report.size)
    lines.push(exact+' · '+report.score+' / '+report.size+' ('+percent+'%)')
    if(report.wordScore!=null)lines.push(words+' · '+report.wordScore+'%')
    if(report.warnings)lines.push(tr('Negation changed','Изменено отрицание')+' · '+report.warnings)
    if(report.stalled)lines.push(stalled)
   }
   say('report',lines.filter(Boolean).join('\n'))
   say('lastTest',report&&!training&&plain?m.result(report.score,report.size,report.passed,requiredMatches(report.size)):'')
   clearTimeout(poll)
   if(training)poll=setTimeout(refresh,30000)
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
   await api(item.op,{clip:item.clip},bytes)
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
 async function enqueue(op,clip,bytes){
  const encrypted=bytes
  localStorage.setItem(id,'outbox')
  await queue('put',prefix+clip+':'+op,{op,clip,encrypted})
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
 $('requestTrain').onclick=async()=>{
  if(!canRequest()||!await authorize($('requestTrain').textContent)||!canRequest())return
  requesting=true
  $('requestTrain').hidden=true
  try{
   await flush()
   if(enabled())await api('request',{consent:'modal-v1'})
  }catch{if(active)say('sync',packs[lang][80])}
  finally{requesting=false;await refresh()}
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
  get model(){return {ready:!!ready&&enabled(),state:stored?.state,remaining:stored?.remaining}},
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
    async label(text){
     await saved
     if(!enabled())throw Error(unavailable)
     await enqueue('label',clip,await sealInput(profile.profileId,lang,clip,'label',new TextEncoder().encode(text)))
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
