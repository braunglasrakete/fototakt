import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {nextDate,due,size,advance,setSchedule,intervalOf} from './Fototakt/data.js'
import {instagram} from './Fototakt/instagram.js'
for(let n=1;n<=24;n++)for(const unit of [1,7]){
 const days=n*unit
 const date=nextDate({days},new Date(2026,2,28,23,15))
 assert.equal(Date.parse(date)-Date.parse('2026-03-28'),days*86400000)
}
assert.equal(nextDate({days:1},new Date(2028,1,28)),'2028-02-29')
assert.equal(nextDate({days:1},new Date(2026,11,31)),'2027-01-01')
for(const [w,h,expected] of [[100,900,1440],[300,400,1440],[300,300,1080],[900,100,566],[1800,1200,720]]){
 assert.deepEqual(size(w,h,false),[1080,expected])
 assert.deepEqual(size(w,h,true),[1080,1080])
}
const plan=user=>({user,active:true,date:'2020-01-01',time:'13:10',days:2,queue:[{id:1},{id:2}],history:[]})
assert(!due(plan('a'),new Date(2020,0,1,13,9)))
assert(due(plan('a'),new Date(2020,0,1,13,10)))
let plans,events=[],failure
const data=async fn=>{fn?.(plans,{delete(){}});return plans}
const listener={addListener(){}}
const chrome={runtime:{onStartup:listener,onMessage:listener,onInstalled:listener},alarms:{onAlarm:listener},action:{onClicked:listener,setBadgeText(){}},
 tabs:{create:async opts=>{assert.equal(opts.active,false);return {id:1}},get:async()=>({status:'complete',url:'https://www.instagram.com/'}),remove:()=>events.push('close')},
 scripting:{executeScript:async({args:[step,user]})=>{
  events.push(step+user)
  if(step===failure)return [{result:{error:'failure'}}]
  return [{result:step==='share'?'posted':'ready'}]
 }}}
const code=readFileSync('Fototakt/worker.js','utf8').replace(/^import .*$/gm,'').replace(/const sleep=.*/, 'const sleep=async()=>{}')
const check=Function('data','due','advance','photo','instagram','chrome',code+'\nreturn check')(data,due,advance,async()=>1,instagram,chrome)
plans=[plan('a'),plan('b')]
await Promise.all([check(),check()])
await check()
assert.deepEqual(events,['logina','preparea','sharea','close','loginb','prepareb','shareb','close'])
assert(plans.every(p=>p.queue.length===1&&p.history.length===1))
plans=[plan('a'),plan('b')];events=[]
plans[0].active=plans[1].active=false
plans[0].error=true
await check(0)
assert.equal(plans[0].error,false)
assert.equal(plans[0].active,false)
assert.deepEqual(events,['logina','preparea','close'])
assert.equal(plans[0].queue.length,2)
plans[0].active=true;failure='prepare';events=[]
await check()
assert(!plans[0].active&&!plans[0].uncertain&&!events.includes('sharea'))
plans[0].active=true;plans[0].error=false;failure='share'
await check();await check()
assert(plans[0].uncertain&&!plans[0].active&&plans[0].queue.length===2)
assert.equal(events.filter(v=>v==='sharea').length,1)
plans[1].busy=true;plans[1].active=true;await check()
assert(!plans[1].active&&plans[1].error)
console.log('OK: schedules, sizing, missed dates, two queues, concurrent checks, dry run, errors, restart')
const savedTimeout=globalThis.setTimeout
globalThis.setTimeout=fn=>fn()
globalThis.getComputedStyle=()=>({visibility:'visible'})
globalThis.DataTransfer=class{items={add:f=>this.files=[f]}}
let phase=0,who='a',editor='a',clicked=0
const button=(innerText,click)=>({innerText,click,getClientRects:()=>[1],getAttribute:()=>null,closest(sel){return sel.startsWith('button')?this:null},querySelectorAll:()=>[]})
const input={dispatchEvent(e){if(e.type==='change')phase=2}}
const modal={...button(''),querySelector:()=>input,querySelectorAll(sel){
 if(sel.startsWith('span,'))return [button(editor)]
 return [[],[],[button('Zuschnitt auswählen',()=>phase=3),button('Weiter',()=>phase=5)],[button('Original',()=>phase=4)],[button('Weiter',()=>phase=5)],[button('Weiter',()=>phase=6)],[button('Teilen',()=>{clicked++;modal.innerText='Dein Beitrag wurde geteilt.'})]][phase]
}}
globalThis.document={querySelectorAll(sel){
 if(sel==='input[type=password]')return []
 if(sel==='a[href]')return [{...button('Profil'),pathname:'/'+who+'/'}]
 if(sel.startsWith('[role=dialog]'))return phase?[modal]:[]
 return [button('Erstellen',()=>phase=1)]
}}
assert.equal(await instagram('login','a'),'ready')
assert.equal(await instagram('prepare','a','YQ==',false),'ready')
assert.equal(clicked,0)
who='b'
assert((await instagram('share','a')).error)
who='a';editor='b'
assert((await instagram('share','a')).error)
assert.equal(clicked,0)
editor='a'
assert.equal(await instagram('share','a'),'posted')
assert.equal(clicked,1)
const sample='Abendlicht 🌇\n\n#Berlin & <Foto> @kamera'
const normalQuery=modal.querySelectorAll.bind(modal)
let editorField=null
modal.querySelectorAll=sel=>sel.startsWith('textarea,')?(editorField?[editorField]:[]):normalQuery(sel)
globalThis.InputEvent=Event
globalThis.HTMLTextAreaElement=class{
 get value(){return this.text||''}
 set value(v){this.text=v}
}
editorField=Object.assign(new HTMLTextAreaElement(),button(''),{
 tagName:'TEXTAREA',focus(){},blur(){},dispatchEvent(){},
 getAttribute:k=>k==='placeholder'?'Bildunterschrift verfassen …':null
})
const prepareWithCaption=async()=>{
 phase=0
 return instagram('prepare','a','YQ==',false,false,false,sample)
}
const shareWithCaption=()=>instagram('share','a',null,false,false,false,sample)
assert.equal(await prepareWithCaption(),'ready')
assert.equal(editorField.value,sample)
editorField.value='abgeschnitten'
assert.equal((await shareWithCaption()).notShared,true)
assert.equal(clicked,1)
editorField=null
assert.ok((await prepareWithCaption()).error)
assert.equal(clicked,1)
editorField={...button(''),children:[],getAttribute:k=>k==='aria-label'?'Write a caption…':null,focus(){},blur(){}}
globalThis.window={getSelection:()=>({removeAllRanges(){},addRange(){}})}
document.createRange=()=>({selectNodeContents(){}})
document.execCommand=(method,ui,text)=>{
 assert.equal(method,'insertText')
 editorField.innerText=text
}
assert.equal(await prepareWithCaption(),'ready')
assert.equal(editorField.innerText,sample)
assert.equal(await shareWithCaption(),'posted')
assert.equal(clicked,2)
editorField.innerText=''
editorField.blur=()=>{editorField.innerText=''}
assert.ok((await prepareWithCaption()).error)
assert.equal(clicked,2)
console.log('OK: caption textarea, rich editor, missing field, lost or truncated text before share')
globalThis.setTimeout=savedTimeout
console.log('OK: simulated editor, Original, account mismatches and confirmation')

// Simulate asynchronous IndexedDB requests, including a cold photo read.
const records=new Map([['image','YWJj']])
let opens=0
globalThis.indexedDB={open(){
 opens++
 const request={result:{transaction(name){
  assert.equal(name,'local')
  const tx={objectStore:()=>({get(key){
   const read={result:records.get(key)}
   queueMicrotask(()=>{read.onsuccess();tx.oncomplete?.()})
   return read
  },put(value,key){records.set(key,value)}})}
  return tx
 }}}
 queueMicrotask(()=>request.onsuccess())
 return request
}}
const storage=await import('./Fototakt/data.js')
assert.equal(await storage.photo('image'),'YWJj')
await storage.data(([a],store)=>{a.user='demo';store.put('jpeg','second')})
assert.equal(await storage.photo('second'),'jpeg')
assert.equal(await storage.photo('missing'),undefined)
assert.equal((await storage.data())[0].user,'demo')
assert.equal(opens,1)
console.log('OK: simulated IndexedDB, cold and cached photo reads')

const steps=[]
let screen='home',autofill=false,loginName='other'
const chooseButton=(label,next)=>button(label,()=>{steps.push(label);screen=next})
const form={
 querySelector:()=>({value:loginName}),
 querySelectorAll:()=>[chooseButton('Anmelden','done')]
}
const field={...button(''),form,matches:s=>s===':-webkit-autofill'&&autofill}
const picker={...button(''),querySelectorAll:()=>[chooseButton('Bei einem anderen Konto anmelden','form')]}
const nav={...button(''),querySelectorAll:()=>[chooseButton('Mehr','menu')]}
globalThis.document={querySelectorAll(sel){
 if(sel==='a[href]')return [{...button('Profil'),pathname:screen==='done'?'/b/':'/a/'}]
 if(sel==='input[type=password]')return screen==='form'?[field]:[]
 if(sel.startsWith('nav,'))return [nav]
 if(sel.startsWith('[role=dialog]'))return screen==='picker'?[picker]:[]
 if(sel.startsWith('button,'))return [chooseButton('Wechseln','wrong'),...(screen==='menu'?[chooseButton('Konto wechseln','picker')]:[])]
 return []
}}
assert.equal(await instagram('login','b'),'missingSwitch')
assert.equal(await instagram('findSwitch','b'),'signin')
assert.equal(await instagram('signin','b'),'opening')
autofill=true
assert.equal(await instagram('form','b'),'choose')
loginName='b';autofill=false
assert.equal(await instagram('form','b'),'choose')
autofill=true
assert.equal(await instagram('form','b'),'submitted')
assert.equal(await instagram('confirm','b'),'ready')
assert.equal(await instagram('confirm','a'),'waiting')
assert.deepEqual(steps,['Mehr','Konto wechseln','Bei einem anderen Konto anmelden','Anmelden'])
console.log('OK: menu, Chrome autofill, wrong login, target verification')

events=[];plans=[plan('a'),plan('b')]
plans[0].active=plans[1].active=false
let actions=['signin','opening','choose','submitted','ready','ready']
chrome.tabs.update=async(id,opts)=>{assert.equal(opts.active,true); events.push('focus')}
chrome.scripting.executeScript=async({args:[step]})=>{
 events.push(step)
 return [{result:actions.shift()}]
}
await check(1)
assert.deepEqual(events,['login','signin','form','focus','form','confirm','prepare','close'])
assert.equal(plans[1].queue.length,2)
assert.equal(plans[1].error,false)
console.log('OK: assisted account switch, dry run without publishing')

globalThis.location={origin:'https://www.instagram.com',pathname:'/'}
const avatar=(name,area,label='')=>({...button(label),pathname:'/'+name+'/',origin:location.origin,
 closest:sel=>area&&sel.split(',').includes(area)?{}:null,
 querySelectorAll:sel=>sel==='img,svg'?[button('')]:[]})
let links=[avatar('demo','article','Profil'),avatar('demo','main')],edit=false
globalThis.document={querySelectorAll(sel){
 if(sel==='a[href]')return links
 if(sel.startsWith('main header')&&edit)return [{...button(''),pathname:'/accounts/edit/',origin:location.origin}]
 return []
}}
assert.equal(await instagram('identify','demo'),'unknown')
links.push(avatar('Demo','nav'),avatar('explore','nav'))
assert.equal(await instagram('identify','demo'),'ready')
links.push(avatar('other','nav'))
assert.equal(await instagram('identify','demo'),'unknown')
links=[avatar('demo',null,'Dein Profil')]
assert.equal(await instagram('identify','demo'),'ready')
links=[];location.pathname='/demo/'
assert.equal(await instagram('identify','demo'),'unknown')
edit=true
assert.equal(await instagram('identify','demo'),'ready')
events=[];actions=['unknown','unknown','ready','ready']
await check(1)
assert.deepEqual(events,['login','identify','focus','identify','prepare','close'])
console.log('OK: compact navigation, feed exclusion, ambiguous profiles, own page and tab recovery')

globalThis.setTimeout=fn=>fn()
steps.length=0
screen='home'
let available=true
const feedMore={...chooseButton('Mehr','wrong'),closest:sel=>sel.includes('article')?{}:null}
const wrongMenu={...button(''),querySelectorAll:()=>[chooseButton('Abmelden','wrong')]}
const popup={...chooseButton('Konto\u00a0\nwechseln\u200e','picker'),closest:()=>null}
globalThis.document={querySelectorAll(sel){
 if(sel==='a[href]')return [avatar('a','nav','Profil')]
 if(sel.startsWith('[role=menu]'))return [wrongMenu]
 if(sel.startsWith('button,'))return [chooseButton('Mehr','menu'),feedMore,
  ...(available&&screen==='menu'&&sel.includes(',div,')?[popup]:[])]
 return []
}}
assert.equal(await instagram('login','b'),'missingSwitch')
assert.equal(await instagram('findSwitch','b'),'signin')
assert.deepEqual(steps,['Mehr',popup.innerText])
available=false;screen='home'
assert.equal(await instagram('login','b'),'missingSwitch')
assert.equal(await instagram('findSwitch','b'),'missingSwitch')
assert.equal(screen,'menu')
globalThis.setTimeout=savedTimeout
events=[];actions=['missingMore','missingMore','missingSwitch','missingSwitch','signin','selected','ready','ready']
await check(1)
assert.deepEqual(events,['login','identify','identify','findSwitch','findSwitch','signin','form','prepare','close'])
assert.equal(plans[1].queue.length,2)
assert.equal(plans[1].error,false)
console.log('OK: feed decoy, unrelated menu, detached div, delayed menu without focus')

steps.length=0
const savedRow=name=>({...chooseButton(name,'changing'),contains:()=>false,matches:()=>false})
const savedLogin=chooseButton('Bei bestehendem Konto anmelden','form')
let saved=[savedRow('kamera'),savedRow('reise.fotos'),savedRow('reise.fotos2')]
const switcher={...button('Konto wechseln\nkamera\nreise.fotos\nBei bestehendem Konto anmelden'),
 contains:node=>saved.includes(node),
 querySelectorAll:sel=>sel.startsWith('button,')?[savedLogin]:saved}
screen='picker'
globalThis.document={querySelectorAll(sel){
 if(sel==='a[href]')return [avatar(screen==='done'?'reise.fotos':'kamera','nav','Profil')]
 if(sel.startsWith('[role=dialog]')&&screen==='picker')return [switcher]
 if(sel==='input[type=password]'&&screen==='form')return [field]
 return []
}}
assert.equal(await instagram('login','reise.fotos'),'signin')
assert.equal(await instagram('signin','reise.fotos'),'selected')
assert.equal(await instagram('form','reise.fotos'),'waiting')
screen='picker'
assert.equal(await instagram('form','reise.fotos'),'waiting')
assert.deepEqual(steps,['reise.fotos'])
screen='done'
assert.equal(await instagram('form','reise.fotos'),'ready')
screen='picker'
saved.push(savedRow('reise.fotos'))
assert.equal(await instagram('signin','reise.fotos'),'waiting')
assert.equal(await instagram('signin','reise'),'loadingList')
assert.equal(await instagram('fallback','reise'),'opening')
assert.deepEqual(steps,['reise.fotos','Bei bestehendem Konto anmelden'])
loginName='reise'
assert.equal(await instagram('form','reise'),'submitted')
events=[];actions=['signin','selected','waiting','ready','ready']
await check(1)
assert.deepEqual(events,['login','signin','form','form','prepare','close'])
assert.equal(plans[1].queue.length,2)
console.log('OK: saved account selection, no repeated click, delayed switch, duplicate and missing entries, autofill')

screen='home';steps.length=0
let shown=false
const hamburgerButton={...chooseButton('Mehr','menu'),matches:()=>false}
const svg={...button(''),querySelector:()=>({textContent:'Einstellungen'}),
 closest:sel=>sel.startsWith('button')?hamburgerButton:null}
const compactNav={...button(''),querySelectorAll:sel=>sel==='svg'&&shown?[svg]:[]}
globalThis.document={querySelectorAll(sel){
 if(sel==='a[href]')return [avatar('a','nav','Profil')]
 if(sel.startsWith('nav,'))return [compactNav]
 if(sel.startsWith('button,'))return [feedMore,...(screen==='menu'?[popup]:[])]
 return []
}}
assert.equal(await instagram('login','b'),'missingMore')
assert.equal(await instagram('identify','b'),'missingMore')
shown=true
assert.equal(await instagram('identify','b'),'missingSwitch')
assert.equal(await instagram('findSwitch','b'),'signin')
assert.deepEqual(steps,['Mehr',popup.innerText])
const clock=Date.now
let ms=0
Date.now=()=>ms+=4000
events=[];actions=['missingMore','missingMore','missingMore','missingSwitch','signin','selected','ready','ready']
try{await check(1)}finally{Date.now=clock}
assert.deepEqual(events,['login','identify','identify','focus','identify','findSwitch','signin','form','prepare','close'])
console.log('OK: delayed icon-only menu, background retries and continued detection after focus')

// Both the More popup and account picker may have role=dialog.
steps.length=0
screen='home'
const switchEntry=chooseButton('Konto wechseln','picker')
const menuEntries=[chooseButton('Einstellungen','wrong'),switchEntry,chooseButton('Abmelden','wrong')]
const moreDialog={...button(menuEntries.map(e=>e.innerText).join('\n')),
 querySelectorAll:sel=>sel.startsWith('h1,h2,h3,[role=heading],span')||sel.startsWith('button,')?menuEntries:[]}
saved=[savedRow('kamera'),savedRow('reise.fotos')]
globalThis.document={querySelectorAll(sel){
 if(sel==='a[href]')return [avatar(screen==='done'?'reise.fotos':'kamera','nav','Profil')]
 if(sel.startsWith('nav,'))return [nav]
 if(sel.startsWith('[role=dialog]')||sel.startsWith('[role=menu],'))return screen==='menu'?[moreDialog]:screen==='picker'?[switcher]:[]
 if(sel.startsWith('button,')&&screen==='menu')return menuEntries
 return []
}}
assert.equal(await instagram('login','reise.fotos'),'missingSwitch')
assert.equal(screen,'menu')
assert.equal(await instagram('findSwitch','reise.fotos'),'signin')
assert.equal(screen,'picker','Konto wechseln must be clicked before choosing a saved account')
assert.equal(await instagram('signin','reise.fotos'),'selected')
assert.deepEqual(steps,['Mehr','Konto wechseln','reise.fotos'])
screen='done'
assert.equal(await instagram('form','reise.fotos'),'ready')
console.log('OK: More popup and account picker both use dialog role')

screen='menu'
assert.equal(await instagram('signin','reise.fotos'),'menuStillOpen')
events=[];ms=0
Date.now=()=>ms+=4000
actions=['missingSwitch','signin','menuStillOpen','signin','menuStillOpen','selected','ready','ready']
try{await check(1)}finally{Date.now=clock}
assert.deepEqual(events,['login','findSwitch','signin','findSwitch','signin','signin','form','prepare','close'])
assert.equal(plans[1].queue.length,2)
console.log('OK: one retry for open menu, dry run without manual focus or share')

steps.length=0
const saveBox={...button('',()=>{saveBox.checked=true;steps.push('save')}),
 checked:false,labels:[{innerText:'Login-Informationen speichern'}],matches:()=>true}
const username={...button(''),value:'kamera',getAttribute:key=>key==='aria-label'?'Telefonnummer, Benutzername oder E-Mail-Adresse':null}
const loginForm={...button(''),querySelector:()=>null,querySelectorAll:s=>{
 if(s.startsWith('input:not'))return [username]
 if(s.startsWith('input[type=checkbox]'))return [saveBox]
 if(s.startsWith('button,'))return [chooseButton('Anmelden','prompt')]
 return []
}}
const pw={...field,form:loginForm,get value(){throw Error('Password must never be read')}}
const stayBtn=chooseButton('Im Browser angemeldet bleiben','done')
const stayDialog={...button('Im Browser angemeldet bleiben?'),querySelectorAll:s=>s.startsWith('h1,')?[button('Im Browser angemeldet bleiben?')]:[stayBtn]}
screen='login';autofill=true
globalThis.document={querySelectorAll:s=>{
 if(s==='input[type=password]'&&screen==='login')return [pw]
 if(s.startsWith('[role=dialog]')&&screen==='prompt')return [stayDialog]
 if(s==='a[href]'&&screen==='done')return [avatar('kamera','nav','Profil')]
 return []
}}
assert.equal(await instagram('form','other',null,false,true),'choose')
assert.equal(await instagram('form','kamera',null,false,true),'boxSet')
assert.equal(saveBox.checked,true)
assert.equal(await instagram('form','kamera',null,false,true),'submitted')
assert.equal(await instagram('confirm','kamera'),'confirmation')
assert.equal(await instagram('signin','kamera',null,false,true),'confirmation')
assert.equal(await instagram('confirm','kamera',null,false,true),'remembered')
assert.equal(await instagram('confirm','kamera'),'ready')
assert.deepEqual(steps,['save','Anmelden','Im Browser angemeldet bleiben'])
screen='login';saveBox.checked=false
assert.equal(await instagram('form','kamera'),'submitted')
assert.equal(saveBox.checked,false)
events=[];actions=['signin','selected','boxSet','submitted','remembered','ready','ready']
await check(1)
assert.deepEqual(events,['login','signin','form','form','confirm','confirm','prepare','close'])
events=[];actions=['signin','selected','submitted','confirmation','confirmation','ready','ready']
await check(1)
assert.deepEqual(events,['login','signin','form','confirm','focus','confirm','confirm','prepare','close'])
console.log('OK: opt-in, already checked box, target login, confirmation and manual resume')

const {normalizeUser,resize,removeSelected}=storage
const users=['urban.sky_12','trailcam7','photo_journal','film.lab','alpha099']
plans=users.slice(0,2).map(plan)
const oldQueue=structuredClone(plans[1].queue)
resize(plans,1)
assert.ok(!plans[1].active&&plans[1].hidden)
assert.deepEqual(plans[1].queue,oldQueue)
assert.throws(()=>normalizeUser('@TRAILCAM7',plans,0),/invalid/)
for(const n of [1,2,3,4,5]){
 resize(plans,n)
 assert.equal(plans.filter(p=>!p.hidden).length,n)
}
assert.deepEqual(plans[1].queue,oldQueue)
assert.equal(plans[1].active,false)
assert.throws(()=>resize(plans,0))
assert.throws(()=>resize(plans,6))
plans[4].busy=true
assert.throws(()=>resize(plans,4),/locked/)
plans[4].busy=false
for(const [i,name] of users.entries()){
 const normalized=normalizeUser(' @'+name.toUpperCase()+' ',plans,i)
 assert.equal(normalized,name)
 Object.assign(plans[i],plan(normalized))
}
assert.throws(()=>normalizeUser('URBAN.sky_12',plans,4))
for(const bad of ['','@','name space','x'.repeat(31),'foo@example.com'])assert.throws(()=>normalizeUser(bad,plans,2))
events=[]
chrome.scripting.executeScript=async({args:[step,user]})=>{
 events.push(step+' '+user)
 return [{result:step==='share'?'posted':'ready'}]
}
await check()
assert.deepEqual(events,users.flatMap(u=>['login '+u,'prepare '+u,'share '+u,'close']))
assert.ok(plans.every(p=>p.history[0].user===p.user&&p.queue.length===1))
resize(plans,2)
events=[]
await check(4)
assert.deepEqual(events,[])
resize(plans,5)
await check(4)
assert.deepEqual(events,['login alpha099','prepare alpha099','close'])
console.log('OK: 1–5 accounts, arbitrary handles, legacy queues, duplicate and hidden-account protection')

const batch={queue:['a','b','c','d'].map(id=>({id}))}
const deleted=[],storeMock={delete:id=>deleted.push(id)}
const ids=new Set(['b','d'])
batch.queue.reverse()
removeSelected(batch,storeMock,ids)
assert.deepEqual(batch.queue.map(x=>x.id),['c','a'])
assert.deepEqual(deleted,['d','b'])
assert.throws(()=>removeSelected(batch,storeMock,new Set(['c','missing'])),/changed/)
assert.deepEqual(deleted,['d','b'])
for(const flag of ['busy','active','uncertain','hidden'])assert.throws(()=>removeSelected({...batch,[flag]:true},storeMock,new Set(['c'])),/locked/)
removeSelected(batch,storeMock,new Set(['a','c']))
assert.deepEqual(batch.queue,[])
assert.deepEqual(deleted,['d','b','c','a'])
console.log('OK: bulk delete, selected IDs after reorder, stale selection, full clear, locked queue')

const {languages,translate,statusText}=await import('./Fototakt/locale.js')
assert.deepEqual(Object.keys(languages),['de','en'])
const rows=readFileSync('Fototakt/locale.js','utf8').split('`')[1].trim().split('\n').map(l=>l.split('|'))
const keys=new Set(rows.map(r=>r[0]))
assert.equal(keys.size,rows.length)
for(const [key,...columns] of rows){
 assert.equal(columns.length,Object.keys(languages).length,key)
 for(const [i,lang] of Object.keys(languages).entries()){
  assert.ok(columns[i].trim(),key)
  assert.equal(translate(lang,key,7),columns[i].replace('{}','7'))
  assert.equal(columns[i].includes('{}'),columns[0].includes('{}'),key)
 }
}
for(const [,key] of readFileSync('Fototakt/plan.html','utf8').matchAll(/data-t="([^"]+)"/g))assert.ok(keys.has(key),key)
for(const [,key] of readFileSync('Fototakt/plan.js','utf8').matchAll(/\bt\('([^']+)'/g))assert.ok(keys.has(key),key)
assert.equal(statusText('en','Probelauf erfolgreich · nichts veröffentlicht'),'Test passed · nothing published')
console.log('OK:',keys.size,'messages in',Object.keys(languages).length,'languages')

for(const user of users){
 globalThis.document={querySelectorAll:s=>s==='a[href]'?[avatar(user,'nav','Profil')]:[]}
 assert.equal(await instagram('login',user),'ready')
 assert.equal(await instagram('confirm',user),'ready')
 assert.equal(await instagram('confirm',user+'_wrong'),'waiting')
 screen='picker'
 saved=[savedRow(user+'_other'),savedRow(user)]
 globalThis.document={querySelectorAll:s=>s.startsWith('[role=dialog]')?[switcher]:[]}
 assert.equal(await instagram('signin',user),'selected')
 assert.equal(steps.at(-1),user)
}
console.log('OK: exact profile verification and saved account picker for five alternative usernames')

assert.deepEqual(intervalOf({days:49}),{unit:'weeks',count:7})
assert.deepEqual(intervalOf({days:3}),{unit:'days',count:3})
for(const unit of ['hours','days','weeks'])for(let n=1;n<=24;n++){
 const p=plan('demo')
 setSchedule(p,n,unit,'2020-01-01','13:10')
 assert.deepEqual(intervalOf(structuredClone(p)),{unit,count:n})
 const posted=new Date(2026,11,31,23,15,12)
 advance(p,posted)
 if(unit==='hours'){
  assert.equal(p.nextAt,+posted+n*3600000)
  assert.equal(p.date,'2027-01-01')
  assert.equal(p.time,String(n-1).padStart(2,'0')+':15')
  assert.ok(!due(p,new Date(p.nextAt-1)))
  assert.ok(due(p,new Date(p.nextAt)))
  setSchedule(p,1,'days',p.date,'10:00')
  assert.equal(p.nextAt,undefined)
 }else{
  assert.equal(p.time,'13:10')
  assert.equal(Date.parse(p.date)-Date.parse('2026-12-31'),n*(unit==='days'?1:7)*86400000)
 }
}
for(const n of [0,25,1.5])assert.throws(()=>setSchedule({},n,'hours','2026-01-01','00:00'))
const prevTZ=process.env.TZ
process.env.TZ='Europe/Berlin'
const hourly=plan('clock'),daily=plan('calendar')
setSchedule(hourly,1,'hours','2026-10-25','02:15')
advance(hourly,new Date('2026-10-25T02:15:00+02:00'))
assert.equal(hourly.time,'02:15')
assert.ok(!due(hourly,new Date('2026-10-25T02:45:00+02:00')))
assert.ok(due(hourly,new Date('2026-10-25T02:15:00+01:00')))
const before=new Date(2026,2,28,12,30)
setSchedule(hourly,24,'hours','2026-03-28','12:30')
setSchedule(daily,1,'days','2026-03-28','12:30')
advance(hourly,before);advance(daily,before)
assert.equal(hourly.time,'13:30')
assert.equal(daily.time,'12:30')
if(prevTZ===undefined)delete process.env.TZ
else process.env.TZ=prevTZ
plans=[plan('clock')]
setSchedule(plans[0],3,'hours','2020-01-01','10:00')
events=[]
await check();await check()
assert.equal(plans[0].queue.length,1)
assert.equal(plans[0].nextAt,plans[0].history[0].at+10800000)
console.log('OK: 72 intervals, old plans, missed run, year rollover and both Berlin DST transitions')

plans=[plan('kamera')]
plans[0].queue[0].caption=sample
plans[0].queue[1].caption='Second photo'
let sent=[]
chrome.scripting.executeScript=async({args})=>{
 const [step]=args
 sent.push([step,args[6]])
 return [{result:step==='share'?{notShared:true,error:'Caption mismatch'}:'ready'}]
}
await check(0)
assert.deepEqual(sent,[['login',''],['prepare',sample]])
assert.equal(plans[0].queue.length,2)
sent=[]
await check()
assert.deepEqual(sent,[['login',''],['prepare',sample],['share',sample]])
assert.equal(plans[0].queue[0].caption,sample)
assert.ok(!plans[0].active&&!plans[0].uncertain&&plans[0].error)
console.log('OK: dry run and publication use the first caption, queue retained on verification failure')

// A tab can report complete even though the previous document was destroyed.
for(const fault of ['login','signin','prepare','empty','loop','share','other']){
 plans=[plan('clock')]
 const calls=[]
 chrome.scripting.executeScript=async({args:[step]})=>{
  calls.push(step)
  if(step==='prepare'&&fault==='empty'&&calls.filter(s=>s===step).length===1)return []
  if(step==='prepare'&&fault==='other')throw Error('Permission denied')
  if((step===fault&&calls.filter(s=>s===step).length===1)||(step==='prepare'&&fault==='loop'))
   throw Error('Frame with ID 0 was removed.')
  return [{result:step==='login'?'signin':step==='signin'?'selected':step==='share'?'posted':'ready'}]
 }
 await check()
 const failed=['loop','share','other'].includes(fault)
 assert.equal(calls.filter(s=>s==='share').length,['loop','other'].includes(fault)?0:1)
 assert.equal(plans[0].queue.length,failed?2:1)
 assert.equal(!!plans[0].uncertain,fault==='share')
 assert.equal(plans[0].active,!failed)
 assert.equal(calls.filter(s=>s==='prepare').length,fault==='loop'?4:['prepare','empty'].includes(fault)?2:1)
 assert.equal(calls.filter(s=>s==='signin').length,1)
}
console.log('OK: lost main frame during login, account switch, editor and Share, missing result, bounded retries, unrelated error')
