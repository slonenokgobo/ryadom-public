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
import {chip,explain} from './explain.js'
const $=id=>document.getElementById(id)
const text=(id,value)=>$(id).textContent=value
const status=v=>text('status',v)
const norm=s=>s.toLowerCase().trim().replace(/[.!?]+$/,'')
let allRows=[]
function selectRows(){rows=allRows.filter(r=>(r.lang||'ru')===lang)}
let cloud,rows=[],practice=true,target=phrases[0],signature,take,finish,timer,busy=false
const L={
 history:"История",
 recordings:"Записей: {n}",
 savedOn:"Последний раз сохранено {d}",
 past:"Прошлые записи",
 again:"Записать фразу ещё раз",
 play:"Слушать",
 first:"Первая запись",
 loading:"Загружаю запись…",
 unplayable:"Не удалось воспроизвести запись.",
 since:"Последняя запись по сравнению с первой",
 speech:"Речь",
 pauses:"Паузы",
 level:"Громкость",
 diff:"Отличие звучания",
 longer:"Речь дольше на {n}%",
 shorter:"Речь короче на {n}%",
 sameLength:"Речь такой же длины, как в первой",
 speechHelp:["Сколько длилась сама речь, без тишины до и после: {a} с в первой записи, {b} с в последней.","Дольше обычно значит, что речь медленнее или паузы длиннее."],
 pauseLine:"Паузы: {a}% → {b}% времени",
 pauseHelp:["Какую часть речи занимает тишина между словами (паузы от 0,2 с): {a}% в первой записи, {b}% в последней."],
 louder:"Громче на {n} дБ",
 softer:"Тише на {n} дБ",
 sameLevel:"Громкость как в первой",
 levelHelp:["Насколько громко звучит голос в записи, в децибелах (дБ), по сравнению с первой записью.","6 дБ — примерно вдвое громче или тише. Если держать телефон ближе или дальше, число сильно меняется."],
 diffLine:"Отличие звучания: {n}",
 diffHelp:["Насколько последняя запись звучит иначе, чем первая запись этой фразы. 0 — звучат одинаково, чем больше число, тем больше разница.","Хорошего или плохого значения нет: сравнивайте между записями. На число влияют голос, микрофон и помещение."],
 trendLine:"{name}: {a}% → {b}% слов",
 trendStock:["Доля слов этой фразы, которые обычное распознавание поняло правильно: {a}% в первой оценённой записи, {b}% в последней.","Обычное распознавание не обучено на вашем голосе. Это не оценка вашей речи."],
 trendOwn:["Доля слов этой фразы, которые ваша модель поняла правильно: {a}% в первой оценённой записи, {b}% в последней.","Ваша модель обучена на сохранённых вами фразах, поэтому с новыми фразами она обычно понимает лучше."],
 numbers:"Что значат эти числа?",
 numbersHelp:["У каждой записи: сколько слов правильно поняли обычное распознавание и ваша модель, что было услышано, сколько длилась речь в секундах (с), какую часть заняли паузы, громкость в децибелах (дБ) и насколько звучание отличается от первой записи (0 — так же).","Нажмите строку над списком, чтобы узнать о ней подробнее."],
 only:"Это первая запись. Запишите фразу ещё раз в другой день, чтобы сравнить.",
 slower:"Речь медленнее, чем в первой записи.",
 faster:"Речь быстрее, чем в первой записи.",
 quieter:"Голос тише, чем в первой записи.",
 morePauses:"Пауз больше, чем в первой записи.",
 steady:"Заметных изменений по сравнению с первой записью нет.",
 caveat:"Микрофон, помещение и расстояние тоже влияют на эти числа. Записывайте одинаково и смотрите на изменения за несколько записей, а не по одной.",
 seconds:"с",
 db:"дБ",
 general:"Обычное распознавание",
 generalNote:"не обучено на вашем голосе",
 own:"Ваша модель",
 ownNote:"обучена на ваших записях",
 olderNote:"прошлая версия, новая обучается",
 heard:"Услышал:",
 nothing:"ничего не распознано",
 word:"слово",
 missKey:"не услышано",
 subKey:"услышано как другое слово",
 extraKey:"лишнее слово, его нет во фразе",
 subTitle:"Во фразе: «{w}»",
 starting:"Слушает… В первый раз дольше: сервер распознавания просыпается.",
 listening:"Слушает…",
 remote:"Слушает… Это может занять до минуты.",
 failed:"Не удалось распознать запись.",
 notYet:"Пока не готово. Когда вы сохраните ещё фраз: {n}, приложение начнёт учиться вашему голосу, и оценка появится здесь.",
 offerLine:"В «Разговоре» оно предложит: «{p}»",
 offer:"Нажмите, чтобы сказать вслух:",
 maybe:"Или, может быть:",
 heardRaw:"Приложение услышало: «{p}»",
 noOffer:"Похожих фраз не нашлось. Напишите текст или попробуйте ещё раз.",
 askTraining:"Пока не готово. Приложение само начнёт учиться вашему голосу, и оценка появится здесь.",
 firstTraining:"Приложение учится понимать ваш голос. Оценка появится здесь, когда обучение закончится.",
 newBest:"Обычное распознавание: {n}% слов, ваш лучший результат для этой фразы!",
 best:"Ваш лучший результат для этой фразы: {n}% слов.",
 firstScore:"Первая запись этой фразы. Запишите её снова в другой день, чтобы сравнить.",
 sinceFirst:"В первой записи: {a}%, сейчас: {b}%.",
 gain:"Ваша модель поняла {a}% слов, обычное распознавание — {b}%.",
 perfect:"Поняты все слова!",
 streak:"🔥 Дней подряд: {n}",
 streakHelp:["Столько дней подряд вы сохраняли хотя бы одну фразу: {n}.","Если пропустить день, счёт начнётся заново. Это только для поддержки: отдыхайте, когда нужно."],
 today:"Сохранено сегодня: {n}",
 todayHelp:["Фраз, сохранённых сегодня: {n}.","Каждая сохранённая фраза помогает приложению выучить ваш голос. Дневной нормы нет."],
 pair:"Ваша модель: {a}% слов, обычное: {b}%",
 pairTitle:"Ваша модель и обычное распознавание",
 pairNow:"В ваших последних сохранённых записях ({k}) ваша модель правильно поняла {a} слов из каждых 100, а обычное распознавание — {b}.",
 clarityWhat:["Ваша модель — это распознавание, которое приложение обучило на ваших записях. Обычное распознавание есть у всех: оно не обучено на вашем голосе.","Эти числа — не оценка вашей речи. Они показывают, насколько лучше приложение понимает вас после того, как выучило ваш голос."],
 clarityNoise:"На эти числа влияют и микрофон, помещение, расстояние до телефона и выбранные фразы.",
 scoreTrend:"Обычное распознавание",
 cardTitle:"{name}: {n}% слов",
 cardWords:"{c} из {t} слов",
 cardCount:"Правильно понято слов: {c} из {t}.",
 cardExtra:"Оно услышало и лишние слова, поэтому оценка считается из {t} услышанных слов.",
 cardStock:"Обычное распознавание — то, что есть у всех. Оно не обучено на вашем голосе.",
 cardOwn:"Ваша модель — это приложение, обученное на сохранённых вами фразах. В «Разговоре» ему не нужны все слова: оно предлагает самые похожие из ваших фраз, а вы нажимаете нужную.",
 cardOffer:"Строка «В «Разговоре» оно предложит» показывает, какую из ваших фраз оно поставит первой. ✓ значит, что это правильная фраза.",
 cardMarks:"Под числом слова отмечены: зачёркнуто — не услышано; выделено — услышано как другое слово или лишнее слово.",
 ownTrend:"Ваша модель",
 scoring:"Оцениваю запись…",
 collecting:"Собираем ваш голос",
 collectNote:"Сохраните фразу: так приложение учит ваш голос. До начала обучения ещё фраз: {n}.",
 collectReady:"Сохраните фразу: фраз уже достаточно, и приложение начнёт учиться вашему голосу.",
 learningNow:"Приложение сейчас учится. Сохраните фразу: она пригодится в следующий раз.",
 ordinary:"Что услышало обычное распознавание речи",
 ordinaryNote:"Обычное распознавание речи не рассчитано на голос, изменённый болезнью. Поэтому приложение учится понимать именно ваш.",
 savedLeft:"✓ Сохранено. Ещё фраз: {n}, и приложение начнёт учиться вашему голосу.",
 savedEnough:"✓ Сохранено. Фраз достаточно: приложение начинает учиться вашему голосу.",
 understood:"Приложение поняло:",
 offerRight:"✓ В «Разговоре» оно предложит «{p}»",
 offerWrong:"В «Разговоре» оно предложит «{p}». Сохраните фразу, чтобы оно училось.",
 marked:"Выделены слова, понятые неверно.",
 missed:"Не все слова услышаны.",
 details:"Подробнее",
 keep:"Сохранить запись для обучения",
 edit:"Исправить текст",
 write:"✎ Написать текст",
 talkLock:"🔒 «Разговор» откроется, когда приложение выучит ваш голос."
}
// Before the first model, practice is collecting: no score, no red, and a plain reason why recognition is poor.
const collecting=()=>!!cloud&&!!session&&!session.canTalk()
const find=s=>rows.find(r=>norm(r.text)===norm(s))
const fill=(o,n)=>o.replace('{n}',n)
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
$('resume').onclick=()=>{rest(false);$('record').focus()}
function refresh(){
 if(!session||priorProfile!==cloud||priorLang!==lang){
  session?.close()
  practiceCount=0
  text('restMessage',coaching[lang][3])
  text('resume',coaching[lang][4])
  priorProfile=cloud;priorLang=lang
  session=studio(cloud,lang,(allowed,first)=>{
   // Talk stays visible but locked, with the reason, so people know it is coming.
   $('modes').hidden=false
   $('talk').disabled=busy||!allowed
   $('talkLock').hidden=allowed
   text('talkLock',L.talkLock)
   if(!allowed&&!practice)mode(true)
   // Once the app understands the person, Talk is what they came for: open it first.
   else if(allowed&&first&&practice&&!busy&&!finish&&!heardBy)mode(false)
   scoreboard()
  })
 }
 // The profile button is a round initial; its full name is for screen readers and the tooltip.
 text('profile',(cloud?.username||'').slice(0,1).toUpperCase()||'👤')
 $('profile').ariaLabel=$('profile').title=t(2)+(cloud?.username?' @'+cloud.username:'')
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
// Practice progress: streak, recordings today, and your model beside ordinary recognition.
const lines=(o,values)=>[].concat(o).map(line=>line.replace(/\{(\w+)\}/g,(m,k)=>values[k]??m))
// Every badge is a button: a tap explains it in plain words.
function scoreboard(){
 const s=standing(rows),parts=[]
 if(s.streak>1)parts.push(chip(fill(L.streak,s.streak),fill(L.streak,s.streak),lines(L.streakHelp,{n:s.streak})))
 if(s.today)parts.push(chip(fill(L.today,s.today),fill(L.today,s.today),lines(L.todayHelp,{n:s.today})))
 // Your model beside ordinary recognition: it shows the app learning. Ordinary recognition's own
 // change over time is not shown here: with ALS it mostly falls and is no use to see every day.
 if(s.pair&&!collecting()){
  const label=lines(L.pair,{a:s.pair.own,b:s.pair.stock})[0]
  parts.push(chip(label,L.pairTitle,[lines(L.pairNow,{k:s.pair.count,a:s.pair.own,b:s.pair.stock})[0],...[].concat(L.clarityWhat),L.clarityNoise]))
 }
 $('scoreboard').replaceChildren(...parts)
 $('scoreboard').hidden=!cloud||!practice||!parts.length
}
// What each model heard for the latest recording, scored against the phrase in the text box.
// One request to Modal returns both: ordinary GigaAM, and the person's own model once there is one.
let attempt=0,heardBy=null,stockDone=null
function judge(){
 const mine=++attempt,model=session.model,first=!stockDone
 heardBy={stock:{pending:true,first}}
 if(model.ready)heardBy.own={pending:true,older:model.state==='training'}
 else if(cloud)heardBy.own={absent:true,state:model.state,remaining:model.remaining}
 const settle=(key,r)=>{if(mine===attempt){heardBy[key]={...heardBy[key],pending:false,...r};showScores()}}
 const heard=(key,text)=>settle(key,text!=null?{text}:{failed:true})
 stockDone=recording.test().then(r=>{heard('stock',r.stock);if(model.ready)heard('own',r.own)},
  ()=>{heard('stock');if(model.ready)heard('own')})
 showScores()
}
function heardLine(ops,label=L.heard,legend=true){
 const p=document.createElement('p')
 p.className='heard'
 p.dir='auto'
 // In the short result the label sits on its own small line, so the words themselves stand out.
 if(legend)p.append(label+' ')
 else p.append(Object.assign(document.createElement('small'),{textContent:label}))
 if(!ops.some(o=>o.heard)){const i=document.createElement('i');i.textContent=L.nothing;p.append(i)}
 for(const o of ops){
  if(o.type==='miss'&&!ops.some(o=>o.heard))continue
  const span=document.createElement('span')
  span.className=o.type
  span.textContent=o.type==='miss'?o.word:o.heard
  if(o.type==='sub')span.title=L.subTitle.replace('{w}',()=>o.word)
  if(o.type==='miss')span.title=L.missKey
  if(o.type==='extra')span.title=L.extraKey
  p.append(span,' ')
 }
 // A key for the marks this line uses: a crossed-out word reads as "done" unless it is explained.
 const shown=ops.some(o=>o.heard)?ops:[]
 const marks=[['miss',L.missKey],['sub',L.subKey],['extra',L.extraKey]].filter(([type])=>shown.some(o=>o.type===type))
 if(!marks.length||!legend)return p
 const key=document.createElement('p')
 key.className='heardKey'
 marks.forEach(([type,label],i)=>{
  const sample=document.createElement('span')
  sample.className=type
  sample.textContent=L.word
  if(i)key.append(' · ')
  key.append(sample,' '+label)
 })
 const both=document.createDocumentFragment()
 both.append(p,key)
 return both
}
// Phrases Talk can offer: her own saved phrases. Fewer candidates means fewer lookalikes
// (on one speaker's test recordings: 20 of 60 right with their own 60 phrases, 16 with the 100-phrase practice list added).
// Until she has 20 saved phrases, the practice list for this language fills in.
const talkPhrases=()=>rows.length>=20?rows.map(r=>r.text):[...rows.map(r=>r.text),...phrases]
function card(name,note,result,own){
 const box=document.createElement('article')
 box.className='score'
 const head=document.createElement('header'),h=document.createElement('h3'),small=document.createElement('small')
 h.textContent=name;small.textContent=note;h.append(small);head.append(h);box.append(head)
 if(result.value!=null){
  const {correct,total,said}=result
  const b=chip(result.value+'%',lines(L.cardTitle,{name,n:result.value})[0],[
   lines(L.cardCount,{c:correct,t:total})[0],total>said?lines(L.cardExtra,{t:total})[0]:'',
   own?L.cardOwn:L.cardStock,own?L.cardOffer:'',L.cardMarks],'chip value'+(result.value<50?' low':''))
  const count=document.createElement('small')
  count.className='count'
  count.textContent=lines(L.cardWords,{c:correct,t:total})[0]
  b.append(count)
  head.append(b)
  const meter=document.createElement('div'),bar=document.createElement('i')
  meter.className='meter';meter.setAttribute('aria-hidden','true');bar.style.width=result.value+'%'
  meter.append(bar);box.append(meter,heardLine(result.ops))
  if(result.offer){
   const p=document.createElement('p')
   p.className='offerLine'+(result.right?' right':'')
   p.textContent=L.offerLine.replace('{p}',()=>result.offer)+(result.right?' ✓':'')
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
   out[key]={value:s.score,ops:s.ops,text:r.text,correct:s.correct,total:s.total,said:s.said}
   // Show what Talk would offer, so progress is visible before exact transcripts are.
   if(key==='own'){out.own.offer=closest(r.text,talkPhrases(),1)[0];out.own.right=!!out.own.offer&&score(phrase,out.own.offer,lang).exact}
  }
 }
 return out
}
// After a recording: one line with what the app understood, one verdict, and the full comparison behind «Подробнее».
function showScores(){
 if(!heardBy||!practice)return $('scores').hidden=true
 const values=scored()
 const wait=(r,remote)=>r.failed?L.failed:remote?L.remote:r.first?L.starting:L.listening
 if(heardBy.own?.absent)return showCollecting(values.stock,wait(heardBy.stock),heardBy.own)
 const own=heardBy.own,useOwn=own&&!own.failed
 const main=useOwn?values.own:values.stock,pending=useOwn?own.pending:heardBy.stock.pending
 const box=document.createElement('article')
 box.className='score result'
 if(!main){
  const p=document.createElement('p')
  p.className='wait'
  p.textContent=pending?wait(useOwn?own:heardBy.stock,useOwn):L.failed
  box.append(p)
 }else{
  const quiet=main.ops.filter(o=>o.type!=='miss')
  box.append(heardLine(quiet.length?quiet:main.ops,useOwn?L.understood:L.heard,false))
  const verdict=document.createElement('p')
  verdict.className='verdict'+(main.value===100||main.right?' good':'')
  verdict.textContent=main.value===100?L.perfect:main.right?L.offerRight.replace('{p}',()=>main.offer):
   main.offer?L.offerWrong.replace('{p}',()=>main.offer):main.ops.some(o=>o.type==='sub'||o.type==='extra')?L.marked:L.missed
  if(verdict.textContent)box.append(verdict)
 }
 // Both recognisers, the numbers and the legend, for those who want them.
 const more=document.createElement('details'),summary=document.createElement('summary')
 summary.textContent=L.details
 more.append(summary,card(L.general,L.generalNote,values.stock||{message:wait(heardBy.stock)}))
 if(own)more.append(card(L.own,own.older?L.olderNote:L.ownNote,values.own||{message:wait(own,true)},true))
 const cheer=document.createElement('p')
 cheer.id='cheer'
 cheer.textContent=encouragement(values)
 more.append(cheer)
 more.open=openDetails
 more.ontoggle=()=>openDetails=more.open
 box.append(more)
 $('scores').replaceChildren(box)
 $('scores').hidden=false
}
let openDetails=false
function showCollecting(stock,waiting,own){
 const box=document.createElement('article'),p=document.createElement('p')
 box.className='score collecting'
 p.textContent=['pending','training'].includes(own.state)?L.learningNow:own.remaining?fill(L.collectNote,own.remaining):L.collectReady
 const more=document.createElement('details'),summary=document.createElement('summary'),note=document.createElement('p')
 summary.textContent=L.ordinary
 note.className='wait'
 note.textContent=L.ordinaryNote
 more.append(summary,stock?heardLine(stock.ops):Object.assign(document.createElement('p'),{className:'wait',textContent:waiting}),note)
 box.append(p,more)
 $('scores').replaceChildren(box)
 $('scores').hidden=false
}
function encouragement({stock,own}){
 if(!stock)return ''
 const out=[]
 const past=find($('draft').value.trim()||target)?.history
 const c=compare(past,stock.value)
 if(stock.value===100)out.push(L.perfect)
 if(c.first)out.push(L.firstScore)
 else{
  out.push(c.record?fill(L.newBest,stock.value):fill(L.best,c.best))
  if(c.since)out.push(lines(L.sinceFirst,{a:stock.value-c.since,b:stock.value})[0])
 }
 if(own&&own.value>stock.value)out.push(lines(L.gain,{a:own.value,b:stock.value})[0])
 return out.join(' ')
}
let sequence=0
// Where a Talk phrase's text came from: 'talk' as offered, 'picked' after the person tapped or edited it.
let source='talk'
function interrupt(){sequence++}
$('draft').oninput=()=>{interrupt();source='picked';if(heardBy)showScores()}
// Talk: what the app heard comes first, as a big button; one tap says it aloud.
// Saved phrases that sound alike follow, for when recognition got it wrong.
// An exact match with a phrase shows that phrase alone, in its own spelling.
function offer(heard){
 heard=heard.trim()
 const near=closest(heard,talkPhrases(),3)
 const same=near.find(p=>score(p,heard,lang).exact)
 const said=same||(heard?heard[0].toUpperCase()+heard.slice(1):'')
 const others=same?[]:near.filter(p=>!score(p,heard,lang).exact).slice(0,2)
 source='talk'
 $('draft').value=said.slice(0,240)
 text('offerTitle',said?L.offer:L.noOffer)
 const say=(p,main)=>{
  const b=document.createElement('button')
  b.textContent=main?'🔊 '+p:p
  if(main)b.className='said'
  b.onclick=()=>{
   $('draft').value=p
   source='picked'
   for(const other of $('suggestions').querySelectorAll('button'))other.setAttribute('aria-pressed',String(other===b))
   speak(p)
  }
  return b
 }
 const list=said?[say(said,true)]:[]
 if(others.length)list.push(Object.assign(document.createElement('p'),{className:'maybe',textContent:L.maybe}),...others.map(p=>say(p)))
 $('suggestions').replaceChildren(...list)
 text('heardRaw','')
 $('offer').hidden=false
 status(heard?'':t(59))
}
function reset(){
 interrupt()
 openDetails=false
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
 $('learn').hidden=true
 $('message').hidden=true
 $('edit').hidden=practice
 text('edit',practice?L.edit:L.write)
 $('draft').value=''
}
function choose(s){
 if(practice)mode(true,s)
 // In Talk a quick phrase is said at once: that is what it is for.
 else{interrupt();$('draft').value=s;source='picked';speak(s)}
}
$('edit').onclick=()=>{$('edit').hidden=true;$('message').hidden=false;$('draft').focus()}
function mode(isPractice,s=target){
 if(!isPractice&&!session.canTalk())return
 rest(false)
 practice=isPractice
 $('shortcuts').hidden=practice
 $('clear').hidden=practice
 text('learn',practice?'Сохранить фразу':L.keep)
 // In Talk, keeping an example is a small extra, not a second big button.
 $('learn').className=practice?'main':'link'
 $('speak').hidden=practice
 $('studio').hidden=!practice
 window.speechSynthesis?.cancel()
 reset()
 target=s
 $('practice').setAttribute('aria-pressed',String(practice))
 $('talk').setAttribute('aria-pressed',String(!practice))
 $('training').hidden=$('pick').hidden=!practice
 text('past',L.past)
 $('past').hidden=!practice||!find(s)?.history?.length
 text('tag',practice?t(50):t(5))
 text('title',practice?s:t(6))
 scoreboard()
 if(practice)$('draft').value=s
 status('')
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
 document.querySelectorAll('button,textarea,input').forEach(el=>el.disabled=value)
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
  $('learn').hidden=false
  $('edit').hidden=false
  if(practice){
   $('draft').value=target
   $('activity').classList.add('reviewing')
   text('record','Записать заново')
   status('')
   if(recording)judge()
  }else{
   const turn=++sequence
   status(t(56))
   recording.test().catch(()=>({})).then(result=>{
    if(sequence!==turn)return
    offer(result.own??'')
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
   // Wait briefly for ordinary recognition so the saved recording keeps its clarity score.
   // It runs on Modal now, so allow for a server that is still waking up.
   if(heardBy?.stock?.pending){
    status(L.scoring)
    await Promise.race([stockDone,new Promise(r=>setTimeout(r,45000))])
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
  status(collecting()&&remaining!=null?remaining?fill(L.savedLeft,remaining):L.savedEnough:t(70))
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
   // "Examples: 3" counted stored sound fingerprints, which means nothing to people: show when it was saved.
   const day=new Date(row.date).toLocaleDateString(lang)
   meta.textContent=L.savedOn.replace('{d}',day)
   select.append(meta)
   if(row.history?.length){
    const past=button(fill(L.recordings,row.history.length),()=>{$('library').close();showHistory(row)})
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
const when=d=>new Date(d).toLocaleString(lang,{dateStyle:'medium',timeStyle:'short'})
// The trend lines of one phrase, each a button that explains itself.
function summary(list){
 if(list.length<2)return [L.only]
 const first=list.at(-1),latest=list[0],d=change(first,latest)
 const notes=[]
 if(d.speech>=15)notes.push(L.slower)
 if(d.speech<=-15)notes.push(L.faster)
 if(d.pause>=10)notes.push(L.morePauses)
 if(d.level<=-6)notes.push(L.quieter)
 const trend=[]
 for(const [key,label,help] of [['stock',L.scoreTrend,L.trendStock],['own',L.ownTrend,L.trendOwn]]){
  const values=list.filter(h=>Number.isFinite(h[key]))
  if(values.length<2)continue
  const v={name:label,a:values.at(-1)[key],b:values[0][key]}
  trend.push(chip(lines(L.trendLine,v)[0],label,lines(help,v),'line'))
 }
 const speech=d.speech>0?fill(L.longer,d.speech):d.speech<0?fill(L.shorter,-d.speech):L.sameLength
 const level=d.level>0?fill(L.louder,d.level):d.level<0?fill(L.softer,-d.level):L.sameLevel
 const pause={a:first.pause,b:latest.pause}
 return [...trend,L.since+' ('+when(first.date)+'):',
  chip(speech,L.speech,lines(L.speechHelp,{a:first.speech,b:latest.speech}),'line'),
  chip(lines(L.pauseLine,pause)[0],L.pauses,lines(L.pauseHelp,pause),'line'),
  chip(level,L.level,L.levelHelp,'line'),
  chip(fill(L.diffLine,d.diff),L.diff,L.diffHelp,'line'),
  ...(notes.length?notes:[L.steady])]
}
async function play(id){
 player?.pause()
 text('historyStatus',L.loading)
 try{
  if(!heard.has(id))heard.set(id,URL.createObjectURL(new Blob([await cloud.recordings.play(lang,id)],{type:'audio/wav'})))
  player=new Audio(heard.get(id))
  await player.play()
  text('historyStatus','')
 }catch{text('historyStatus',L.unplayable)}
}
function showHistory(row){
 shown=row
 const list=row.history||[]
 text('historyTitle',row.text)
 text('historyStatus','')
 text('again',L.again)
 text('caveat',L.caveat)
 $('trend').replaceChildren(...summary(list).map(line=>{
  if(typeof line!=='string')return line
  const span=document.createElement('span')
  span.textContent=line
  return span
 }),...list.length?[chip(L.numbers,L.numbers,L.numbersHelp,'link')]:[])
 $('takes').replaceChildren(...list.map((h,i)=>{
  const li=document.createElement('li')
  const b=button(L.play+' · '+when(h.date),()=>play(h.id))
  const meta=document.createElement('small')
  meta.textContent=[i===list.length-1?L.first:'',
   Number.isFinite(h.stock)?L.general+' '+h.stock+'%':'',Number.isFinite(h.own)?L.own+' '+h.own+'%':'',
   h.stockText!=null?L.heard+' «'+h.stockText+'»':'',L.speech+' '+h.speech+' '+L.seconds,L.pauses+' '+h.pause+'%',
   L.level+' '+h.level+' '+L.db,L.diff+' '+h.diff].filter(Boolean).join(' · ')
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
 openAccount()
}
