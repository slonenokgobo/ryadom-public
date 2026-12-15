import {trainingEnabled,prepareInput,sealInput} from './secure-input.js'
import {copy} from './studio-locales.js'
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
 for(const lang of Object.keys(packs))localStorage.removeItem(id+':'+lang +':enabled-v2')
 if(!localStorage.getItem(id))return
 await queue('delete',IDBKeyRange.bound(id,id+'~'))
 localStorage.removeItem(id)
}
export function studio(profile,lang){
 const tr=(en,ru)=>lang==='ru'?ru:en
 const root=$('studio')
 let active=true,ready,flushing,poll,stored,requesting=false,revision=0
 const supported=trainingEnabled&&Object.hasOwn(packs,lang)
 const c=copy[lang]?.split('|')
 root.hidden=!supported
 $('openProfile').hidden=!!profile
 $('studioControls').hidden=!profile
 $('testVoice').hidden=true
 $('retry').hidden=$('requestTrain').hidden=true
 for(const id of ['sync','saving','progress'])say(id,'')
 const note=c?.[0]||tr('Audio stays in browser memory. Each recording sends encrypted speech features to Netlify. The training Mac can process them and confirmed text. Delete the profile to erase them. Save example confirms a caption.',
 'Аудио остаётся в памяти браузера. В Netlify отправляются зашифрованные признаки речи. Компьютер обучения обрабатывает их и подтверждённый текст. Для удаления данных удалите профиль. Подтвердите текст кнопкой «Запомнить пример».')
 say('studioTitle',tr('Personal Whisper','Личная модель Whisper'))
 say('studioInfo',profile||c?note:tr('Sign in to save recordings and request a personal model.','Войдите в профиль, чтобы сохранять записи и запросить обучение.'))
 say('openProfile',c?packs[lang][2]:tr('My profile','Мой профиль'))
 $('openProfile').onclick=()=>$('profile').click()
 say('testVoice',c?.[3]||tr('Test','Тест'))
 say('uploadText',c?.[1]||tr('Automatically send encrypted speech features from this device','Отправлять зашифрованные признаки речи с этого устройства'))
 say('retry',tr('Retry upload','Повторить отправку'))
 say('requestTrain',c?.[2]||tr('Request Train','Запросить обучение'))
 say('check',c?.[4]||tr('Refresh','Обновить'))
 const states={
  idle:tr('Save a verified example to start.','Сохраните пример с верной подписью.'),
  pending:c?.[5]||tr('Waiting for owner approval','Ожидает одобрения владельца'),
  training:c?.[6]||tr('Training in progress','Идёт обучение'),
  ready:c?.[7]||tr('Model ready · Choose Test above','Модель готова · Выберите «Тест» вверху'),
  failed:tr('Training failed. Request another run.','Ошибка обучения. Отправьте новый запрос.'),
  rejected:tr('Request declined','Запрос отклонён')
 }
 const id=profile?.localId
 const prefix=id+':'+lang+':'
 const key=prefix+'enabled-v2'
 $('upload').checked=!!profile&&supported&&localStorage.getItem(key)==='yes'
 const enabled=()=>!!profile&&supported&&$('upload').checked&&active
 function indicator(){
  say('uploadMode',enabled()?(c?c[1]+' ✓':tr('● Auto-upload on','● Автозагрузка включена')):'')
 }
 indicator()
 const api=(op,extra,body)=>profile.voice(op,lang,extra,body)
 const unavailable=tr('Server unavailable. Refresh to retry.','Сервер недоступен. Нажмите «Обновить».')
 async function refresh(){
  if(!active||!profile||!supported)return
  try{
   const turn=++revision
   const r=await api('status')
   if(!active||turn!==revision)return
   stored=r
   ready=r.ready
   $('testVoice').hidden=!ready||!enabled()
   $('requestTrain').hidden=!enabled()||!r.count||['pending','training'].includes(r.state)||requesting
   const info=c?c[8]+': '+r.saved+' · '+c[9]+': '+r.count:tr(r.saved+' saved · '+r.count+' confirmed', 'Сохранено: '+r.saved+' · Подтверждено: '+r.count)
   if(c)states.idle=packs[lang][16]
   const reference=r.state==='pending'?' · '+r.reference:''
   say('progress',info+reference+'\n'+(!c&&r.state==='idle'&&r.count?tr('Ready to request training','Можно запросить обучение'):states[r.state]))
   clearTimeout(poll)
   if(['pending','training'].includes(r.state))poll=setTimeout(refresh,30000)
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
   if($('saving').textContent)say('saving',tr('Saved to server','Сохранено на сервере'))
   say('sync','')
  }catch(e){
   if(active){
    $('retry').hidden=false
    say('saving',tr('Upload pending · Retry below','Не отправлено · Повторите ниже'))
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
 $('upload').onchange=()=>{
  if(enabled()&&!confirm(note))$('upload').checked=false
  localStorage.setItem(key,enabled()?'yes':'no')
  indicator()
  if(!enabled()){
   $('testVoice').hidden=$('requestTrain').hidden=true
   if($('testVoice').getAttribute('aria-pressed')==='true')$('talk').click()
   say('saving','')
  }else retry()
  refresh()
 }
 $('retry').onclick=retry
 $('check').onclick=refresh
 $('requestTrain').onclick=async()=>{
  if(requesting||!enabled()||!stored?.count)return
  requesting=true
  $('requestTrain').hidden=true
  try{
   await flush()
   if(enabled())await api('request')
  }catch{if(active)say('sync',unavailable)}
  finally{requesting=false;await refresh()}
 }
 window.addEventListener('online',retry)
 refresh()
 if(enabled())queue('getAllKeys',IDBKeyRange.bound(prefix,prefix+'~')).then(keys=>{if(keys.length)retry()}).catch(()=>{})
 return {
  close(){active=false;clearTimeout(poll);window.removeEventListener('online',retry)},
  enabled, tr,
  record(samples){
   if(!enabled())return
   const clip=crypto.randomUUID()
   const copy=samples.slice()
   say('saving',tr('Securing speech features…','Шифруем признаки речи…'))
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
     await api('test',{clip,job:ready})
     for(let i=0;i<30&&active;i++){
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
