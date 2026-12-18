import {coaching} from './studio-locales.js'
import {username,labels} from './username.js'
import {t} from './language.js'
import {lang,phrases,setup,voiceFor} from './language.js'
import {studio,clearUploads} from './studio.js'
let session,priorProfile,priorLang,recording
import {connect,newCode} from './cloud.js'
import {features,microphone} from './sound.js'
import {measure,trim,wav,difference,change} from './history.js'
import {score,standing,compare,closest} from './score.js'
import {hear} from './listen.js'
const $=id=>document.getElementById(id)
const text=(id,value)=>$(id).textContent=value
const status=v=>text('status',v)
const norm=s=>s.toLowerCase().trim().replace(/[.!?]+$/,'')
let allRows=[]
function selectRows(){rows=allRows.filter(r=>(r.lang||'ru')===lang)}
let cloud,rows=[],practice=true,target=phrases[0],signature,take,finish,timer,busy=false
const tx=o=>o[lang]||o.en
const L={
 history:{en:'History',ru:'История'},
 past:{en:'Earlier recordings',ru:'Прошлые записи'},
 again:{en:'Record this phrase again',ru:'Записать фразу ещё раз'},
 play:{en:'Play',ru:'Слушать'},
 first:{en:'First recording',ru:'Первая запись'},
 loading:{en:'Loading recording…',ru:'Загружаю запись…'},
 unplayable:{en:'Could not play this recording.',ru:'Не удалось воспроизвести запись.'},
 since:{en:'Latest compared with the first recording',ru:'Последняя запись по сравнению с первой'},
 speech:{en:'Speaking time',ru:'Длительность речи'},
 pauses:{en:'Pauses',ru:'Паузы'},
 level:{en:'Loudness',ru:'Громкость'},
 diff:{en:'Sound difference (0 = same as first)',ru:'Отличие звучания (0 = как в первой)'},
 only:{en:'This is the first recording. Record the phrase again on another day to compare.',ru:'Это первая запись. Запишите фразу ещё раз в другой день, чтобы сравнить.'},
 slower:{en:'Speech is slower than in the first recording.',ru:'Речь медленнее, чем в первой записи.'},
 faster:{en:'Speech is faster than in the first recording.',ru:'Речь быстрее, чем в первой записи.'},
 quieter:{en:'The voice is quieter than in the first recording.',ru:'Голос тише, чем в первой записи.'},
 morePauses:{en:'There are more pauses than in the first recording.',ru:'Пауз больше, чем в первой записи.'},
 steady:{en:'No large change from the first recording.',ru:'Заметных изменений по сравнению с первой записью нет.'},
 caveat:{en:'The microphone, the room and the distance also change these numbers. Record the same way each time and look at the trend across several recordings, not at one.',ru:'Микрофон, помещение и расстояние тоже влияют на эти числа. Записывайте одинаково и смотрите на изменения за несколько записей, а не по одной.'},
 seconds:{en:'s',ru:'с'},
 general:{en:'General Whisper',ru:'Обычный Whisper'},
 generalNote:{en:'on this device, not trained on your voice',ru:'на этом устройстве, не обучен на вашем голосе'},
 own:{en:'Your model',ru:'Ваша модель'},
 ownNote:{en:'trained on your recordings',ru:'обучена на ваших записях'},
 olderNote:{en:'previous version, a new one is training',ru:'прошлая версия, новая обучается'},
 heard:{en:'Heard:',ru:'Услышал:'},
 nothing:{en:'nothing recognised',ru:'ничего не распознано'},
 word:{en:'word',ru:'слово'},
 missKey:{en:'not heard',ru:'не услышано'},
 subKey:{en:'heard as a different word',ru:'услышано как другое слово'},
 extraKey:{en:'extra word, not in the phrase',ru:'лишнее слово, его нет во фразе'},
 subTitle:{en:'In the phrase: «{w}»',ru:'Во фразе: «{w}»'},
 starting:{en:'Listening… The first time takes longer while Whisper loads.',ru:'Слушает… В первый раз дольше: Whisper загружается.'},
 listening:{en:'Listening…',ru:'Слушает…'},
 remote:{en:'Listening… This can take up to a minute.',ru:'Слушает… Это может занять до минуты.'},
 failed:{en:'Could not recognise this recording.',ru:'Не удалось распознать запись.'},
 notYet:{en:'Not ready yet. After {n} more saved phrases the app starts learning your voice, and its score appears here.',ru:'Пока не готово. Когда вы сохраните ещё фраз: {n}, приложение начнёт учиться вашему голосу, и оценка появится здесь.'},
 offerLine:{en:'In Talk it would offer: «{p}»',ru:'В «Разговоре» оно предложит: «{p}»'},
 offer:{en:'Which phrase did you mean? Tap it to say it aloud.',ru:'Какую фразу вы имели в виду? Нажмите её, чтобы озвучить.'},
 heardRaw:{en:'The app heard: «{p}»',ru:'Приложение услышало: «{p}»'},
 noOffer:{en:'No close phrase found. Type the message or try again.',ru:'Похожих фраз не нашлось. Напишите текст или попробуйте ещё раз.'},
 askTraining:{en:'Not ready yet. The app starts learning your voice by itself, and its score appears here.',ru:'Пока не готово. Приложение само начнёт учиться вашему голосу, и оценка появится здесь.'},
 firstTraining:{en:'The app is learning your voice. This score appears here when it is done.',ru:'Приложение учится понимать ваш голос. Оценка появится здесь, когда обучение закончится.'},
 newBest:{en:'New best for this phrase: {n}!',ru:'Новый рекорд для этой фразы: {n}!'},
 best:{en:'Best for this phrase: {n}.',ru:'Лучший результат для этой фразы: {n}.'},
 firstScore:{en:'First score for this phrase. Record it again another day to see your progress.',ru:'Первая оценка для этой фразы. Запишите её снова в другой день, чтобы увидеть прогресс.'},
 sinceFirst:{en:'{n} since the first recording.',ru:'{n} с первой записи.'},
 gain:{en:'Your model understands you {n} points better than general Whisper.',ru:'Ваша модель понимает вас на {n} п. лучше обычного Whisper.'},
 perfect:{en:'Every word understood!',ru:'Поняты все слова!'},
 streak:{en:'🔥 {n} days in a row',ru:'🔥 {n} дн. подряд'},
 today:{en:'Today: {n}',ru:'Сегодня: {n}'},
 clarity:{en:'Clarity {n}',ru:'Понятность {n}'},
 improved:{en:'{n} since you started',ru:'{n} с начала'},
 clarityHelp:{en:'Clarity: share of words general Whisper understood, average of your last 10 saved recordings.',ru:'Понятность: доля слов, которые понял обычный Whisper, в среднем за последние 10 сохранённых записей.'},
 scoreTrend:{en:'Clarity (general Whisper)',ru:'Понятность (обычный Whisper)'},
 ownTrend:{en:'Your model',ru:'Ваша модель'},
 scoring:{en:'Scoring the recording…',ru:'Оцениваю запись…'},
 points:{en:'pts',ru:'п.'},
 collecting:{en:'Collecting your voice',ru:'Собираем ваш голос'},
 collectNote:{en:'At first the app won’t understand you, and that’s normal. Save this phrase to teach it your voice. Phrases left before it starts learning by itself: {n}.',ru:'Сначала приложение не будет вас понимать, и это нормально. Сохраните эту фразу, чтобы научить его вашему голосу. Ещё фраз: {n}, и оно само начнёт учиться.'},
 collectReady:{en:'At first the app won’t understand you, and that’s normal. Save this phrase: you have enough, and the app starts learning your voice by itself.',ru:'Сначала приложение не будет вас понимать, и это нормально. Сохраните эту фразу: фраз уже достаточно, и приложение само начнёт учиться вашему голосу.'},
 learningNow:{en:'The app is learning your voice from the phrases you saved. Until it finishes, it can’t understand you yet. You can keep saving phrases: they help next time.',ru:'Приложение учится по сохранённым фразам. Пока обучение не закончится, оно ещё не может вас понять. Можно продолжать сохранять фразы: они пригодятся в следующий раз.'},
 ordinary:{en:'What ordinary speech recognition heard',ru:'Что услышало обычное распознавание речи'},
 ordinaryNote:{en:'Ordinary speech recognition is not made for voices affected by illness. That’s why the app learns yours.',ru:'Обычное распознавание речи не рассчитано на голос, изменённый болезнью. Поэтому приложение учится понимать именно ваш.'},
 savedLeft:{en:'✓ Saved. Phrases left before the app starts learning your voice: {n}.',ru:'✓ Сохранено. Ещё фраз: {n}, и приложение начнёт учиться вашему голосу.'},
 savedEnough:{en:'✓ Saved. That’s enough: the app is starting to learn your voice.',ru:'✓ Сохранено. Фраз достаточно: приложение начинает учиться вашему голосу.'},
 talkLock:{en:'🔒 Talk opens after the app learns your voice.',ru:'🔒 «Разговор» откроется, когда приложение выучит ваш голос.'}
}
// Before the first model, practice is collecting: no score, no red, and a plain reason why recognition is poor.
const collecting=()=>!!cloud&&!!session&&!session.canTalk()
const find=s=>rows.find(r=>norm(r.text)===norm(s))
const fill=(o,n)=>tx(o).replace('{n}',n)
const plus=n=>(n>0?'+':n<0?'−':'±')+Math.abs(n)
function button(label,fn){
 const b=document.createElement('button')
 b.textContent=label;b.onclick=fn
 return b
}
let practiceCount=0,lastSave=0
function rest(paused){
 $('activity').hidden=paused
 $('rest').hidden=!paused
 if(paused){
  window.speechSynthesis?.cancel()
  $('resume').focus()
 }
}
$('pause').onclick=()=>rest(true)
$('resume').onclick=()=>{rest(false);$('record').focus()}
function refresh(){
 if(!session||priorProfile!==cloud||priorLang!==lang){
  session?.close()
  practiceCount=0
  text('pause',coaching[lang][2])
  text('restMessage',coaching[lang][3])
  text('resume',coaching[lang][4])
  priorProfile=cloud;priorLang=lang
  session=studio(cloud,lang,allowed=>{
   // Talk stays visible but locked, with the reason, so people know it is coming.
   $('modes').hidden=false
   $('talk').disabled=busy||!allowed
   $('talkLock').hidden=allowed
   text('talkLock',tx(L.talkLock))
   if(!allowed&&!practice)mode(true)
   scoreboard()
  })
 }
 text('profile',cloud?.username?'@'+cloud.username:cloud?t(42)+' · '+rows.length:t(2))
 text('handle',cloud?.username?'@'+cloud.username:'')
 text('usernameLabel',labels[lang][0])
 text('usernameHint',labels[lang][2])
 text('claim',labels[lang][0]+' ✓')
 text('rememberLabel',t(35))
 $('claim').hidden=!cloud
 $('nameEntry').hidden=!cloud||!!cloud.username
 $('registration').hidden=true
 text('reveal',t(33))
 text('stats',t(43)+' '+rows.length)
 $('signedIn').hidden=!cloud
 $('signedOut').hidden=!!cloud
 $('remember').checked=!!cloud&&localStorage.getItem('voiceKey')===cloud.code
 text('caption',rows.length?t(44):t(18))
 const shortcuts=rows.length?rows.slice(0,6).map(r=>r.text):[t(45),t(46),t(47),t(48)]
 $('quick').replaceChildren(...shortcuts.map(t=>button(t,()=>choose(t))))
 scoreboard()
}
// Practice progress: streak, recordings today, average clarity and the change since the start.
function scoreboard(){
 const s=standing(rows),parts=[]
 if(s.streak>1)parts.push(fill(L.streak,s.streak))
 if(s.today)parts.push(fill(L.today,s.today))
 // Clarity is general Whisper's score: before the first model it only says what ordinary recognition misses.
 if(s.clarity!=null&&!collecting())parts.push(fill(L.clarity,s.clarity))
 if(s.improvement&&!collecting())parts.push(fill(L.improved,plus(s.improvement)))
 $('scoreboard').replaceChildren(...parts.map(p=>{const span=document.createElement('span');span.textContent=p;return span}))
 $('scoreboard').title=s.clarity!=null?tx(L.clarityHelp):''
 $('scoreboard').hidden=!cloud||!practice||!parts.length
}
// What each model heard for the latest recording, scored against the phrase in the text box.
let attempt=0,heardBy=null,stockDone=null
function judge(samples){
 const mine=++attempt,model=session.model,first=!stockDone
 heardBy={stock:{pending:true,first}}
 if(model.ready)heardBy.own={pending:true,older:model.state==='training'}
 else if(cloud)heardBy.own={absent:true,state:model.state,remaining:model.remaining}
 const settle=(key,r)=>{if(mine===attempt){heardBy[key]={...heardBy[key],pending:false,...r};showScores()}}
 stockDone=hear(samples,lang).then(text=>settle('stock',{text}),()=>settle('stock',{failed:true}))
 if(model.ready)recording.test().then(text=>settle('own',text?{text}:{failed:true}),()=>settle('own',{failed:true}))
 showScores()
}
function heardLine(ops){
 const p=document.createElement('p')
 p.className='heard'
 p.dir='auto'
 p.append(tx(L.heard)+' ')
 if(!ops.some(o=>o.heard)){const i=document.createElement('i');i.textContent=tx(L.nothing);p.append(i)}
 for(const o of ops){
  if(o.type==='miss'&&!ops.some(o=>o.heard))continue
  const span=document.createElement('span')
  span.className=o.type
  span.textContent=o.type==='miss'?o.word:o.heard
  if(o.type==='sub')span.title=tx(L.subTitle).replace('{w}',()=>o.word)
  if(o.type==='miss')span.title=tx(L.missKey)
  if(o.type==='extra')span.title=tx(L.extraKey)
  p.append(span,' ')
 }
 // A key for the marks this line uses: a crossed-out word reads as "done" unless it is explained.
 const shown=ops.some(o=>o.heard)?ops:[]
 const marks=[['miss',L.missKey],['sub',L.subKey],['extra',L.extraKey]].filter(([type])=>shown.some(o=>o.type===type))
 if(!marks.length)return p
 const key=document.createElement('p')
 key.className='heardKey'
 marks.forEach(([type,label],i)=>{
  const sample=document.createElement('span')
  sample.className=type
  sample.textContent=tx(L.word)
  if(i)key.append(' · ')
  key.append(sample,' '+tx(label))
 })
 const both=document.createDocumentFragment()
 both.append(p,key)
 return both
}
// Phrases Talk can offer: her own saved phrases. Fewer candidates means fewer lookalikes
// (on one speaker's test recordings: 20 of 60 right with their own 60 phrases, 16 with the 100-phrase practice list added).
// Until she has 20 saved phrases, the practice list for this language fills in.
const talkPhrases=()=>rows.length>=20?rows.map(r=>r.text):[...rows.map(r=>r.text),...phrases]
function card(name,note,result){
 const box=document.createElement('article')
 box.className='score'
 const head=document.createElement('header'),h=document.createElement('h3'),small=document.createElement('small')
 h.textContent=name;small.textContent=note;h.append(small);head.append(h);box.append(head)
 if(result.value!=null){
  const b=document.createElement('b')
  b.textContent=result.value
  if(result.value<50)b.className='low'
  head.append(b)
  const meter=document.createElement('div'),bar=document.createElement('i')
  meter.className='meter';meter.setAttribute('aria-hidden','true');bar.style.width=result.value+'%'
  meter.append(bar);box.append(meter,heardLine(result.ops))
  if(result.offer){
   const p=document.createElement('p')
   p.className='offerLine'+(result.right?' right':'')
   p.textContent=tx(L.offerLine).replace('{p}',()=>result.offer)+(result.right?' ✓':'')
   box.append(p)
  }
 }else{
  const p=document.createElement('p')
  p.className='wait'
  p.textContent=result.message
  box.append(p)
 }
 return box
}
// Scores for the phrase as written now, so a corrected transcript is scored too.
function scored(){
 const phrase=$('draft').value.trim()||target,out={}
 for(const key of ['stock','own']){
  const r=heardBy?.[key]
  if(r&&!r.pending&&!r.failed&&r.text!=null){
   const s=score(phrase,r.text,lang)
   out[key]={value:s.score,ops:s.ops,text:r.text}
   // Show what Talk would offer, so progress is visible before exact transcripts are.
   if(key==='own'){out.own.offer=closest(r.text,talkPhrases(),1)[0];out.own.right=!!out.own.offer&&score(phrase,out.own.offer,lang).exact}
  }
 }
 return out
}
function showScores(){
 if(!heardBy||!practice)return $('scores').hidden=true
 const values=scored(),cards=[]
 const wait=(r,remote)=>r.failed?tx(L.failed):remote?tx(L.remote):r.first?tx(L.starting):tx(L.listening)
 if(heardBy.own?.absent)return showCollecting(values.stock,wait(heardBy.stock),heardBy.own)
 cards.push(card(tx(L.general),tx(L.generalNote),values.stock||{message:wait(heardBy.stock)}))
 const own=heardBy.own
 if(own){
  const note=own.older?tx(L.olderNote):tx(L.ownNote)
  const message=!own.absent?wait(own,true):['pending','training'].includes(own.state)?tx(L.firstTraining):
   own.remaining?fill(L.notYet,own.remaining):tx(L.askTraining)
  cards.push(card(tx(L.own),note,values.own||{message}))
 }
 const cheer=document.createElement('p')
 cheer.id='cheer'
 cheer.textContent=encouragement(values)
 $('scores').replaceChildren(...cards,cheer)
 $('scores').hidden=false
}
function showCollecting(stock,waiting,own){
 const box=document.createElement('article'),h=document.createElement('h3'),p=document.createElement('p')
 box.className='score collecting'
 h.textContent=tx(L.collecting)
 p.textContent=['pending','training'].includes(own.state)?tx(L.learningNow):own.remaining?fill(L.collectNote,own.remaining):tx(L.collectReady)
 const more=document.createElement('details'),summary=document.createElement('summary'),note=document.createElement('p')
 summary.textContent=tx(L.ordinary)
 note.className='wait'
 note.textContent=tx(L.ordinaryNote)
 more.append(summary,stock?heardLine(stock.ops):Object.assign(document.createElement('p'),{className:'wait',textContent:waiting}),note)
 box.append(h,p,more)
 $('scores').replaceChildren(box)
 $('scores').hidden=false
}
function encouragement({stock,own}){
 if(!stock)return ''
 const lines=[]
 const past=find($('draft').value.trim()||target)?.history
 const c=compare(past,stock.value)
 if(stock.value===100)lines.push(tx(L.perfect))
 if(c.first)lines.push(tx(L.firstScore))
 else{
  lines.push(c.record?fill(L.newBest,stock.value):fill(L.best,c.best))
  if(c.since)lines.push(fill(L.sinceFirst,plus(c.since)))
 }
 if(own&&own.value>stock.value)lines.push(fill(L.gain,own.value-stock.value))
 return lines.join(' ')
}
let sequence=0
// Where a Talk phrase's text came from: 'talk' as offered, 'picked' after the person tapped or edited it.
let source='talk'
function interrupt(){sequence++}
$('draft').oninput=()=>{interrupt();source='picked';if(heardBy)showScores()}
// Talk: offer the closest saved phrases as big buttons. One tap says it aloud.
function offer(heard){
 const options=closest(heard,talkPhrases())
 source='talk'
 $('draft').value=(options[0]||heard).slice(0,240)
 text('offerTitle',options.length?tx(L.offer):tx(L.noOffer))
 $('suggestions').replaceChildren(...options.map(p=>{
  const b=document.createElement('button')
  b.textContent=p
  b.onclick=()=>{
   $('draft').value=p
   source='picked'
   for(const other of $('suggestions').children)other.setAttribute('aria-pressed',String(other===b))
   speak(p)
  }
  return b
 }))
 text('heardRaw',heard?tx(L.heardRaw).replace('{p}',()=>heard):'')
 $('offer').hidden=false
 status(heard?'':t(59))
}
function reset(){
 interrupt()
 $('offer').hidden=true
 $('activity').classList.remove('reviewing')
 attempt++
 heardBy=null
 $('scores').hidden=true
 text('record',t(10))
 recording=null
 signature=null
 take=null
 source='talk'
 $('options').hidden=$('learn').hidden=true
 $('message').hidden=practice
 $('draft').value=''
}
function choose(s){
 if(practice)mode(true,s)
 else{interrupt();$('draft').value=s;source='picked';status(t(49))}
}
function mode(isPractice,s=target){
 if(!isPractice&&!session.canTalk())return
 rest(false)
 practice=isPractice
 $('shortcuts').hidden=practice
 $('clear').hidden=practice
 text('learn',practice?({ru:'Сохранить фразу',en:'Save phrase'}[lang]||t(16)):t(16))
 $('pause').hidden=!practice
 $('speak').hidden=practice
 $('studio').hidden=!practice
 window.speechSynthesis?.cancel()
 reset()
 target=s
 $('practice').setAttribute('aria-pressed',String(practice))
 $('talk').setAttribute('aria-pressed',String(!practice))
 $('training').hidden=$('pick').hidden=!practice
 text('past',tx(L.past))
 text('pick',t(39))
 $('past').hidden=!practice||!find(s)?.history?.length
 text('tag',practice?t(50):t(5))
 text('title',practice?s:t(6))
 scoreboard()
 if(practice)$('draft').value=s
 status(practice?({ru:'Можно остановиться после любой фразы и продолжить в другой день.',en:'You can stop after any phrase and come back another day.'}[lang]||t(51)):t(9))
}
$('practice').onclick=()=>mode(true)
$('talk').onclick=()=>mode(false)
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
$('speak').onclick=()=>session.canTalk()&&!practice&&speak($('draft').value)
$('hear').onclick=()=>speak(target)
function lock(value){
 busy=value
 document.querySelectorAll('button:not(#languages button),textarea,input').forEach(el=>el.disabled=value)
 $('talk').disabled=value||!session.canTalk()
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
  signature=features(samples)
  const measured=measure(samples)
  take={...measured,audio:trim(samples,measured)}
  recording=session.record(samples)
  $('pause').hidden=true
  $('message').hidden=$('learn').hidden=false
  $('options').hidden=practice
  if(practice){
   $('draft').value=target
   $('activity').classList.add('reviewing')
   text('record',({ru:'Записать заново',en:'Record again'}[lang]||t(10)))
   status(({ru:'Вы сказали именно это? Если нужно, исправьте текст и сохраните фразу.',en:'Is this what you said? Edit the words if needed, then save.'}[lang]||t(55)))
   if(recording)judge(samples)
  }else{
   const turn=++sequence
   status(t(56))
   recording.test().catch(()=>'').then(result=>{
    if(sequence!==turn)return
    offer(result)
   })
  }
 }catch(e){status(e.message==='short-audio'?t(97):e.message)}
 finally{lock(false)}
}
$('record').onclick=async()=>{
 if(finish)return stop()
 if(busy||(!practice&&!session.canTalk()))return
 if(!await session.authorize(t(10)))return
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
 const item={lang,text:label,samples:[signature,...(old?.samples||[])].slice(0,3),date:Date.now(),
  baseline:old?.baseline,history:old?.history||[]}
 const saved=take
 lock(true)
 status(t(69))
 try{
  await recording.label(label,practice?'practice':source)
  // Every saved recording is kept. The first one stays the reference for later comparisons.
  if(cloud&&saved){
   // Wait briefly for general Whisper so the saved recording keeps its clarity score.
   if(heardBy?.stock?.pending){
    status(tx(L.scoring))
    await Promise.race([stockDone,new Promise(r=>setTimeout(r,20000))])
   }
   const {stock,own}=scored()
   const id=crypto.randomUUID()
   await cloud.recordings.keep(lang,id,wav(saved.audio))
   item.baseline??=signature
   const {speech,pause,level}=saved
   const take={id,date:item.date,speech,pause,level,diff:difference(item.baseline,signature)}
   if(stock)Object.assign(take,{stock:stock.value,stockText:stock.text.slice(0,240)})
   if(own)Object.assign(take,{own:own.value,ownText:own.text.slice(0,240)})
   item.history=[take,...item.history]
  }
  await update([item,...rows.filter(r=>r!==old)])
  signature=null
  $('learn').hidden=true
  if(practice){
   mode(true,nextPhrase())
   const now=Date.now()
   if(now-lastSave>=10*60*1000)practiceCount=0
   lastSave=now
   if(++practiceCount%10===0)rest(true)
  }
  text('saving','')
  const {remaining}=session.model
  status(collecting()&&remaining!=null?remaining?fill(L.savedLeft,remaining):tx(L.savedEnough):t(70))
 }catch(e){status(t(72)+' '+e.message)}
 finally{lock(false)}
}
function nextPhrase(){return phrases.find(s=>!find(s))||phrases[(phrases.indexOf(target)+1)%phrases.length]}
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
   if(row.history?.length){
    const past=button(tx(L.history)+' · '+row.history.length,()=>{$('library').close();showHistory(row)})
    past.className='takes'
    div.append(past)
   }
   const del=button('×',async()=>{
    if(!confirm(t(74)+' «'+s+'»?'))return
    lock(true)
    try{
     await update(rows.filter(r=>r!==row))
     for(const h of row.history||[])cloud?.recordings.forget(lang,h.id).catch(()=>{})
     library()
    }catch(e){alert(e.message)}
    finally{lock(false)}
   })
   del.ariaLabel=t(75)+' '+s
   div.append(del)
  }
  return div
 }))
}
let player,shown
const heard=new Map()
const signed=(n,unit)=>(n>0?'+':n<0?'−':'±')+Math.abs(n)+' '+unit
const when=d=>new Date(d).toLocaleString(lang,{dateStyle:'medium',timeStyle:'short'})
function summary(list){
 if(list.length<2)return [tx(L.only)]
 const first=list.at(-1),d=change(first,list[0])
 const notes=[]
 if(d.speech>=15)notes.push(tx(L.slower))
 if(d.speech<=-15)notes.push(tx(L.faster))
 if(d.pause>=10)notes.push(tx(L.morePauses))
 if(d.level<=-6)notes.push(tx(L.quieter))
 const trend=[]
 for(const [key,label] of [['stock',L.scoreTrend],['own',L.ownTrend]]){
  const values=list.filter(h=>Number.isFinite(h[key]))
  if(values.length>1)trend.push(tx(label)+': '+values.at(-1)[key]+' → '+values[0][key]+' ('+plus(values[0][key]-values.at(-1)[key])+')')
 }
 return [...trend,tx(L.since)+' ('+when(first.date)+'):',
  tx(L.speech)+' '+signed(d.speech,'%'),tx(L.pauses)+' '+signed(d.pause,tx(L.points)),
  tx(L.level)+' '+signed(d.level,'dB'),tx(L.diff)+' '+d.diff,
  ...(notes.length?notes:[tx(L.steady)])]
}
async function play(id){
 player?.pause()
 text('historyStatus',tx(L.loading))
 try{
  if(!heard.has(id))heard.set(id,URL.createObjectURL(new Blob([await cloud.recordings.play(lang,id)],{type:'audio/wav'})))
  player=new Audio(heard.get(id))
  await player.play()
  text('historyStatus','')
 }catch{text('historyStatus',tx(L.unplayable))}
}
function showHistory(row){
 shown=row
 const list=row.history||[]
 text('historyTitle',row.text)
 text('historyStatus','')
 text('again',tx(L.again))
 text('caveat',tx(L.caveat))
 $('trend').replaceChildren(...summary(list).map(line=>{
  const span=document.createElement('span')
  span.textContent=line
  return span
 }))
 $('takes').replaceChildren(...list.map((h,i)=>{
  const li=document.createElement('li')
  const b=button(tx(L.play)+' · '+when(h.date),()=>play(h.id))
  const meta=document.createElement('small')
  meta.textContent=[i===list.length-1?tx(L.first):'',
   Number.isFinite(h.stock)?tx(L.general)+' '+h.stock:'',Number.isFinite(h.own)?tx(L.own)+' '+h.own:'',
   h.stockText!=null?tx(L.heard)+' «'+h.stockText+'»':'',h.speech+' '+tx(L.seconds),tx(L.pauses)+' '+h.pause+'%',
   h.level+' dB',tx(L.diff).split(' (')[0]+' '+h.diff].filter(Boolean).join(' · ')
  b.append(meta)
  li.append(b)
  return li
 }))
 $('archive').showModal()
}
$('archive').onclose=()=>player?.pause()
$('again').onclick=()=>{$('archive').close();mode(true,shown.text);$('record').focus()}
$('past').onclick=()=>{const row=find(target);if(row)showHistory(row)}
$('pick').onclick=$('all').onclick=()=>{
 $('search').value='';library();$('library').showModal()
}
$('custom').onclick=()=>{$('library').close();choose($('search').value.trim())}
$('search').oninput=library
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close())
function accountMode(create){
 text('notice','')
 $('loginForm').hidden=create
 $('registration').hidden=$('nameEntry').hidden=!create
 $('showLogin').setAttribute('aria-pressed',String(!create))
 $('showCreate').setAttribute('aria-pressed',String(create))
 if(create)$('key').value=''
 $('account').scrollTop=0
}
function openAccount(create=false){
 text('notice','')
 if(!cloud)accountMode(create)
 $('account').showModal()
 $('account').scrollTop=0
 if(!cloud)$(create?'username':'key').focus()
}
$('profile').onclick=$('openProfile').onclick=()=>openAccount()
$('openCreate').onclick=()=>openAccount(true)
$('showCreate').onclick=()=>{accountMode(true);$('username').focus()}
$('showLogin').onclick=()=>{accountMode(false);$('key').focus()}
function cleanKey(value){
 return value.replace(/[\s\u200b-\u200f\ufeff]/g,'').toLowerCase()
}
$('username').onpaste=e=>{
 const value=cleanKey(e.clipboardData.getData('text'))
 if(!/^[a-f0-9]{40}$/.test(value))return
 e.preventDefault()
 if(cloud)return
 accountMode(false)
 $('key').value=value
 $('key').focus()
}
function hideSecret(){
 $('secret').hidden=true;text('secret','');text('reveal',t(33))
 $('key').value=''
}
$('account').onclose=()=>{hideSecret();$('rememberLogin').checked=false}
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
 catch(e){
  if(!cloud&&e.message===labels[lang][1]){
   accountMode(false)
   $('key').focus()
   text('notice',t(29)+' '+t(30))
  }else text('notice',e.message||t(80))
 }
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
  mode(true,nextPhrase())
  return t(83)
 })
}
async function signIn(code,remember=false){
 const profile=await connect(code)
 if(remember)localStorage.setItem('voiceKey',code)
 cloud=profile;allRows=profile.rows;selectRows()
 registration=null
 $('username').value=''
 hideSecret();mode(true,nextPhrase())

 $('account').close()
}
$('loginForm').onsubmit=e=>{
 e.preventDefault()
 if(busy||cloud)return
 const code=cleanKey($('key').value)
 const remember=$('rememberLogin').checked
 task(()=>signIn(code,remember))
}
$('reload').onclick=()=>task(async()=>{
 allRows=await cloud.read();selectRows()
 status(t(85))
 return t(86)
})
function leave(){
 localStorage.removeItem('voiceKey');hideSecret()
 cloud=null;allRows=[];rows=[];target=phrases[0]
 player?.pause();heard.forEach(url=>URL.revokeObjectURL(url));heard.clear()
 mode(true)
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
 selectRows()
 mode(true,phrases.find(s=>!find(s))||phrases[0])
 refresh()
})
const saved=localStorage.getItem('voiceKey')
if(saved)task(async()=>{
 try{await signIn(saved)}catch{status(t(90))}
}).then(openLoginLink)
else openLoginLink()
function openLoginLink(){
 if(location.hash!=='#login'||cloud)return
 if($('languages').open)$('languages').addEventListener('close',openLoginLink,{once:true})
 else openAccount()
}
