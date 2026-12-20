import {data,size,intervalOf,setSchedule,displayedSlot,resize,normalizeUser,removeSelected} from './data.js'
import {languages,translate,statusText} from './locale.js'
async function convert(file,square){
 const img=await createImageBitmap(file)
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
 const [w,h]=size(img.width,img.height,square)
 canvas.width=w;canvas.height=h
 ctx.fillStyle='white';ctx.fillRect(0,0,w,h)
 ctx.imageSmoothingQuality='high'
 const s=Math.min(w/img.width,h/img.height),x=img.width*s,y=img.height*s
 ctx.drawImage(img,(w-x)/2,(h-y)/2,x,y)
 img.close()
 const jpg=canvas.toDataURL('image/jpeg',.94).split(',')[1]
 const thumb=document.createElement('canvas')
 thumb.width=128;thumb.height=Math.round(h*128/w)
 thumb.getContext('2d').drawImage(canvas,0,0,128,thumb.height)
 return [{id:crypto.randomUUID(),name:file.name,caption:'',square:square||w===h,preview:thumb.toDataURL('image/jpeg')},jpg]
}
const count=document.querySelector('#accounts'),language=document.querySelector('#language')
const cards=new Map()
for(let n=1;n<=5;n++)count.add(new Option(n,n))
for(const [code,name] of Object.entries(languages))language.add(new Option(name,code))
const preferred=localStorage.getItem('language')
language.value=Object.hasOwn(languages,preferred)?preferred:(navigator.language.split('-')[0]==='de'?'de':'en')
if(preferred&&preferred!==language.value)localStorage.setItem('language',language.value)
const t=(key,value)=>translate(language.value,key,value)
const show=err=>alert(t(err.message||err))
const stamp=time=>new Date(time).toLocaleString(language.value,{dateStyle:'short',timeStyle:'short'})
function localize(root){
 for(const e of root.querySelectorAll('[data-t]'))e.textContent=t(e.dataset.t)
}
async function message(msg){
 const err=await chrome.runtime.sendMessage(msg)
 if(err)alert(statusText(language.value,err))
}
function card(i){
 const el=document.querySelector('template').content.firstElementChild.cloneNode(true)
 localize(el)
 document.querySelector('main').append(el)
 const q=s=>el.querySelector(s),f=q('form'),fields=f.elements,file=q('[type=file]')
 for(let n=1;n<=24;n++)fields.count.add(new Option(n,n))
 let last='',dirty=false,adding=false
 // Keep edits across redraws. Commit by photo ID, including before any action.
 const drafts=new Map()
 let timer,saving
 function flush(){
  clearTimeout(timer)
  if(saving)return saving.then(flush)
  if(!drafts.size)return Promise.resolve()
  const edits=new Map(drafts)
  saving=data(plans=>{
   const plan=plans[i]
   if(!plan||plan.hidden||plan.active||plan.busy||plan.uncertain)throw Error('locked')
   for(const [id,edit] of edits){
    const current=plan.queue.find(entry=>entry.id===id)
    if(!current||(current.caption??'')!==(edit.item.caption??''))throw Error('changed')
    current.caption=edit.text
   }
  }).then(()=>{
   for(const [id,edit] of edits){
    edit.item.caption=edit.text
    if(drafts.get(id)===edit){
     drafts.delete(id)
     edit.note.textContent=t('captionSaved')
    }
   }
   last=JSON.stringify(edits.values().next().value.plan)
  }).finally(()=>{saving=null})
  return saving
 }
 function autosave(){
  flush().catch(err=>{
   for(const edit of drafts.values())edit.note.textContent=t('captionError')+' '+t(err.message)
  })
 }
 const selected=new Set()
 f.oninput=()=>{dirty=true}
 async function change(fn,allowDirty=false){
  await flush()
  if(dirty&&!allowDirty)throw Error('saveFirst')
  await data((plans,store)=>{
   const p=plans[i]
   if(!p||p.hidden||p.active||p.busy||p.uncertain)throw Error('locked')
   fn(p,store,plans)
  })
  dirty=false;last='';await refresh()
 }
 fields.user.oninput=()=>{fields.remember.checked=false}
 f.onsubmit=e=>{
  e.preventDefault()
  change((p,store,plans)=>{
   const user=normalizeUser(fields.user.value,plans,i)
   if(p.user!==user&&p.queue.length)throw Error('emptyFirst')
   setSchedule(p,Number(fields.count.value),fields.unit.value,fields.date.value,fields.time.value)
   Object.assign(p,{user,square:fields.square.checked,remember:fields.remember.checked,status:'Plan gespeichert',error:false})
  },true).catch(show)
 }
 file.onchange=async()=>{
  const files=[...file.files];file.value=''
  if(dirty)return show('saveFirst')
  adding=true;file.disabled=true;count.disabled=true
  try{
   const owner=(await data())[i].user
   for(const input of files){
    const [item,jpeg]=await convert(input,fields.square.checked)
    await change((p,store)=>{
     if(!owner||owner!==p.user)throw Error('changed')
     store.add(jpeg,item.id);p.queue.push(item)
    })
   }
  }catch(e){show(e)}finally{adding=false;last='';await refresh()}
 }
 function button(parent,label,fn,disabled=false,primary=false){
  const b=document.createElement('button')
  b.textContent=label;b.disabled=disabled;b.className=primary?'primary':''
  b.onclick=async()=>{b.disabled=true;try{await flush();await fn()}catch(e){show(e)}finally{last='';await refresh()}}
  parent.append(b)
  return b
 }
 function draw(p,force){
  const key=JSON.stringify(p)
  if(drafts.size||(!force&&last===key))return
  last=key
  const locked=p.active||p.busy||p.uncertain
  q('strong').textContent=p.user?'@'+p.user:t('account')+' 0'+(i+1)
  q('em').textContent=t(p.busy?'running':p.error?'check':p.active?'active':'paused')
  q('em').className=p.active?'on':''
  if(!dirty||locked){
   const interval=intervalOf(p),slot=displayedSlot(p)
   fields.user.value=p.user;fields.date.value=slot.date;fields.time.value=slot.time
   fields.unit.value=interval.unit;fields.count.value=interval.count
   fields.remember.checked=!!p.remember;fields.square.checked=p.square;dirty=false
  }
  for(const field of fields)field.disabled=Boolean(locked||adding)
  file.disabled=Boolean(locked||adding||!p.user)
  q('.upload').style.display=file.disabled?'none':'block'
  q('.status').textContent=(p.status?statusText(language.value,p.status,p.user):t('start'))+(p.history.length?' · '+t('last')+' '+stamp(p.history[0].at):'')
  q('.status').className='status'+(p.error?' error':'')
  const actions=q('.actions');actions.replaceChildren()
  if(p.busy){
  }else if(p.uncertain){
   for(const resolve of ['posted','retry'])
    button(actions,t(resolve),()=>{if(confirm(t(resolve)+' · '+t('verified')))return message({resolve,i})})
  }else if(p.active)button(actions,t('pause'),()=>data(plans=>{plans[i].active=false;plans[i].status='Pausiert'}))
  else if(p.queue.length){
   button(actions,t('test'),()=>{if(dirty)throw Error('saveFirst');return message({test:i})},adding)
   button(actions,t('activate'),async()=>{
    if(!confirm(t('confirmPost','@'+p.user)))return
    await change(a=>{if(JSON.stringify(a)!==JSON.stringify(p))throw Error('changed');a.active=true;a.error=false;a.status='Zeitplan aktiv'})
    await message({})
   },adding,true)
  }
  q('h3').textContent=t('queue')+' · '+p.queue.length
  const list=q('.queue'),bulk=q('.bulk'),offset=list.scrollTop
  list.replaceChildren();bulk.replaceChildren()
  const ids=new Set(p.queue.map(item=>item.id))
  for(const id of selected)if(!ids.has(id)||locked)selected.delete(id)
  const boxes=[]
  let all,remove
  function sync(){
   all.textContent=t(selected.size===ids.size?'none':'all')
   remove.disabled=!selected.size
   remove.textContent=t('remove')+' ('+selected.size+')'
  }
  p.queue.forEach((item,n)=>{
   const row=document.createElement('div'),image=new Image(),label=document.createElement('span')
   row.className='item';image.src=item.preview;image.alt='';label.textContent=(n+1)+'. '+item.name
   if(!locked&&!adding){
    const box=document.createElement('input')
    box.type='checkbox';box.checked=selected.has(item.id)
    box.setAttribute('aria-label',label.textContent)
    box.onchange=()=>{if(box.checked)selected.add(item.id);else selected.delete(item.id);sync()}
    boxes.push(box);row.append(box)
   }
   row.append(image,label);list.append(row)
   if(!locked&&!adding)for(const [title,delta] of [['↑',-1],['↓',1]]){
    button(row,title,()=>change(a=>{
     if(a.queue[n]?.id!==item.id||!a.queue[n+delta])throw Error('changed')
     const [obj]=a.queue.splice(n,1)
     a.queue.splice(n+delta,0,obj)
    }),n+delta<0||n+delta>=p.queue.length)
   }
   const cap=document.createElement('textarea'),note=document.createElement('small')
   cap.className='caption';cap.rows=2;cap.placeholder=t('caption')
   cap.setAttribute('aria-label',t('caption')+' · '+item.name)
   cap.value=item.caption??'';cap.readOnly=!!(locked||adding)
   note.className='capnote';note.setAttribute('role','status')
   cap.oninput=()=>{
    drafts.set(item.id,{item,text:cap.value,note,plan:p})
    note.textContent=t('captionSaving')
    clearTimeout(timer);timer=setTimeout(autosave,400)
   }
   cap.onblur=autosave
   row.append(cap,note)
  })
  list.scrollTop=offset
  if(!locked&&!adding&&ids.size){
   all=button(bulk,'',()=>{
    if(selected.size===ids.size)selected.clear()
    else for(const id of ids)selected.add(id)
    boxes.forEach((box,n)=>{box.checked=selected.has(p.queue[n].id)})
    sync()
   })
   remove=button(bulk,'',async()=>{
    const targets=new Set(selected)
    if(!targets.size||!confirm('@'+p.user+' · '+t('delete',targets.size)))return
    await change((a,store)=>removeSelected(a,store,targets))
   })
   sync()
  }
  q('details div').replaceChildren(...p.history.map(h=>{
   const line=document.createElement('p');line.textContent=stamp(h.at)+' · @'+h.user+' · '+h.name;return line
  }))
 }
 return {draw,el,flush,pending:()=>dirty||adding||drafts.size,adding:()=>adding}
}
let revision=0
async function refresh(force=false){
 const r=++revision,plans=await data()
 if(r!==revision)return
 const n=plans.filter(p=>!p.hidden).length
 count.value=n
 for(const [i,c] of cards)if(i>=n){c.el.remove();cards.delete(i)}
 for(let i=0;i<n;i++){
  if(!cards.has(i))cards.set(i,card(i))
  cards.get(i).draw(plans[i],force)
 }
 count.disabled=[...cards.values()].some(c=>c.adding())
}
count.onchange=async()=>{
 const n=+count.value
 try{
  await Promise.all([...cards.values()].map(c=>c.flush()))
  if(n<cards.size){
   if([...cards].some(([i,c])=>i>=n&&c.pending()))throw Error('saveFirst')
   if(!confirm(t('hide')))return
  }
  await data(plans=>resize(plans,n))
 }catch(e){show(e)}finally{await refresh()}
}
function languageChanged(){
 document.documentElement.lang=language.value
 document.title='Fototakt · '+t('title')
 localize(document)
 return refresh(true)
}
language.onchange=async()=>{
 try{
  await Promise.all([...cards.values()].map(c=>c.flush()))
  localStorage.setItem('language',language.value)
  await languageChanged()
 }catch(e){language.value=document.documentElement.lang;show(e)}
}
globalThis.addEventListener?.('pagehide',()=>{for(const c of cards.values())c.flush().catch(()=>{})})
const risk=document.querySelector('#risk')
const acknowledged='riskNoticeAcknowledged'
function dismissNotice(){
 localStorage.setItem(acknowledged,'yes')
 risk.close()
}
document.querySelector('#acknowledge').onclick=dismissNotice
risk.oncancel=event=>event.preventDefault()
globalThis.addEventListener?.('storage',event=>{
 if(event.key===acknowledged&&event.newValue==='yes'&&risk.open)risk.close()
})
await languageChanged()
if(localStorage.getItem(acknowledged)!=='yes')risk.showModal()
setInterval(refresh,2000)
