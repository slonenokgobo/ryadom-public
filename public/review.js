const $=id=>document.getElementById(id)
let key=''
function signOut(){
 key=''
 $('owner').value=''
 $('access').hidden=false
 $('actions').hidden=true
 $('requests').replaceChildren()
 $('notice').textContent=''
}
async function request(op,{profile,lang,job}={}){
 const params=new URLSearchParams({op,review:'modal-v1'})
 if(job)for(const [k,v] of Object.entries({profile,lang,job}))params.set(k,v)
 const res=await fetch('/api/voice?'+params,{method:'POST',headers:{Authorization:'Bearer '+key},
   cache:'no-store',signal:AbortSignal.timeout(28000)})
 if(!res.ok)throw Error(String(res.status))
 return res.json()
}
function row(item){
 const section=document.createElement('section')
 const title=document.createElement('h2')
 title.textContent=item.profile.slice(0,12)+' · '+item.lang.toUpperCase()
 const info=document.createElement('p')
 info.textContent=(item.check?'Recognition check':item.update?'Update':'Training and verification')+' · '+item.count+' confirmed recordings'
 const actions=document.createElement('div')
 actions.className='row'
 for(const [op,label] of [['approve','Approve'],['reject','Decline']]){
  const button=document.createElement('button')
  button.textContent=label
  button.onclick=async()=>{
   if(!confirm(label+' '+title.textContent+'?'))return
   actions.hidden=true
   try{
    await request(op,item)
    section.remove()
    $('notice').textContent=op==='approve'?'Training requested on Modal.':'Request declined.'
   }catch{
    $('notice').textContent='Could not confirm the decision. Refresh to check the queue.'
   }
  }
  actions.append(button)
 }
 section.append(title,info,actions,document.createElement('hr'))
 return section
}
async function refresh(){
 const current=key
 try{
  const items=await request('queue')
  if(!current||current!==key)return
  $('access').hidden=true
  $('actions').hidden=false
  $('notice').textContent=items.length?'':'No pending requests.'
  $('requests').replaceChildren(...items.map(row))
 }catch{
  signOut()
  $('notice').textContent='Could not open requests. Check your reviewer key and connection.'
 }
}
$('access').onsubmit=e=>{
 e.preventDefault()
 key=$('owner').value.trim()
 $('owner').value=''
 refresh()
}
$('refresh').onclick=refresh
$('exit').onclick=signOut
window.addEventListener('pagehide',signOut)
