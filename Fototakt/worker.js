import {data,photo,due,advance} from './data.js'
import {instagram} from './instagram.js'
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
let busy=false
async function execute(i,test){
 let tab,job
 const update=fn=>data((plans,store)=>fn(plans[i],store))
 try{
  await update(p=>{
   if(!p||p.hidden||p.busy||p.uncertain||!p.queue.length||!p.user||(!test&&!due(p)))return
   p.busy=true
   p.status=test?'Probelauf läuft …':'Übertragung läuft …'
   job=structuredClone(p)
  })
  if(!job)return
  const item=job.queue[0]
  const jpeg=await photo(item.id)
  if(!jpeg)throw Error('Lokale Datei fehlt.')
  tab=await chrome.tabs.create({url:'https://www.instagram.com/',active:false})
  let boxSet=false,remembered=false
  async function run(step){
   const caption=step==='prepare'||step==='share'?(item.caption??''):''
   const args=[step,job.user,step==='prepare'?jpeg:null,item.square,!!job.remember&&!remembered,boxSet,caption]
   const [res]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:instagram,args})
   if(step==='share'&&res?.result?.notShared){
    await update(p=>{p.uncertain=false})
    throw Error(res.result.error)
   }
   if(!res?.result||res.result.error)throw Error(res?.result?.error||'Instagram hat die Seite gewechselt.')
   if(res.result==='boxSet')boxSet=true
   if(res.result==='remembered')remembered=true
   return res.result
  }
  async function loaded(){
   for(let k=0;k<60;k++){
    await sleep(500)
    const t=await chrome.tabs.get(tab.id)
    if(t.status==='complete'&&t.url?.startsWith('https://www.instagram.com/'))return
   }
   throw Error('Instagram lädt nicht.')
  }
  await loaded()
  const login=await run('login')
  if(login!=='ready'){
   function nextStage(state){
    if(state==='missingMore'||state==='unknown')return 'identify'
    if(state==='missingSwitch')return 'findSwitch'
    return 'signin'
   }
   let stage=nextStage(login),focused=false,ready=false
   const menuReason=state=>state==='menuStillOpen'?'„Konto wechseln“ angeklickt, Menü weiterhin offen.':state==='missingMore'?'„Mehr“ nicht erkannt.':state==='missingSwitch'?'„Mehr“ angeklickt, „Konto wechseln“ nicht erkannt.':'Kontoliste nicht erkannt.'
   async function showMenuHelp(state){
    await update(p=>{p.status=menuReason(state)+' Bitte im Instagram-Tab „Mehr → Konto wechseln“ öffnen und @'+job.user+' auswählen. Fototakt prüft weiter.'})
    await chrome.tabs.update(tab.id,{active:true})
    focused=true
   }
   async function askForLogin(){
    await update(p=>{p.status='Bitte Anmeldung für @'+job.user+' im geöffneten Tab prüfen und die Rückfrage selbst beantworten. Fototakt wartet auf Instagram.'})
    if(!focused)await chrome.tabs.update(tab.id,{active:true})
    focused=true
   }
   let stageStart=Date.now(),lastState=login
   if(login==='confirmation')await askForLogin()
   let listChecks=0,retriedSwitch=false
   const deadline=Date.now()+120000
   while(Date.now()<deadline){
    await sleep(750)
    const t=await chrome.tabs.get(tab.id)
    if(t.status!=='complete')continue
    if(!t.url?.startsWith('https://www.instagram.com/')){
     if(lastState!=='external')await askForLogin()
     lastState='external'
     continue
    }
    let state
    try{state=await run(stage)}
    catch(e){
     if((await chrome.tabs.get(tab.id)).status==='loading')continue
     throw e
    }
    if(state==='confirmation'&&lastState!=='confirmation')await askForLogin()
    lastState=state
    if(state==='confirmation'||state==='boxSet'||state==='remembered')continue
    if(state==='ready'){ready=true;break}
    if(state==='missingMore'||state==='missingSwitch'||state==='signin'){
     const next=nextStage(state)
     if(next!==stage)stageStart=Date.now()
     stage=next
     if(!focused&&state!=='signin'&&Date.now()-stageStart>=15000)await showMenuHelp(state)
     continue
    }
    // Retry once only while the original menu is still visible.
    if(stage==='signin'&&state==='menuStillOpen'){
     if(!retriedSwitch&&Date.now()-stageStart>=3000){
      retriedSwitch=true
      stage='findSwitch'
     }else if(!focused&&Date.now()-stageStart>=15000)await showMenuHelp(state)
     continue
    }
    if(state==='loadingList'&&++listChecks>=4)stage='fallback'
    if(state==='opening'||state==='selected'){stage='form';stageStart=Date.now();continue}
    if(state==='submitted'){stage='confirm';stageStart=Date.now();continue}
    if(!focused&&stage==='signin'&&state==='waiting'&&Date.now()-stageStart>=15000){await showMenuHelp(state);continue}
    if(!focused&&(state==='unknown'||state==='choose'||(stage!=='signin'&&Date.now()-stageStart>10000))){
     await update(p=>{p.status=state==='unknown'?'Profil unklar. Im Instagram-Tab das eigene Profil öffnen oder anmelden. Ziel: @'+job.user+' (2 Minuten).':'Für @'+job.user+' den gespeicherten Chrome-Login auswählen und ggf. bestätigen (2 Minuten).'})
     await chrome.tabs.update(tab.id,{active:true})
     focused=true
    }
   }
   if(!ready&&['external','confirmation'].includes(lastState))throw Error('Anmeldebestätigung ausstehend. Bitte Anmeldung für @'+job.user+' abschließen und erneut testen.')
   if(!ready&&['missingMore','missingSwitch','menuStillOpen'].includes(lastState))throw Error(menuReason(lastState)+' Zeitlimit beim Kontowechsel erreicht.')
   if(!ready&&stage==='identify')throw Error('Profil nicht eindeutig. Instagram im breiten Desktopfenster öffnen, Hinweise schließen und Probelauf wiederholen.')
   if(!ready)throw Error('Anmeldung für @'+job.user+' nicht bestätigt. Bitte Chrome-Login prüfen und erneut testen.')
  }
  await run('prepare')
  if(test){
   await update(p=>{p.status='Probelauf erfolgreich · nichts veröffentlicht';p.busy=p.error=false})
   return
  }
  await update(p=>{p.uncertain=true})
  if(await run('share')!=='posted')throw Error('Bestätigung fehlt.')
  await update((p,store)=>finish(p,store))
 }catch(e){
  if(job)await update(p=>{
   p.busy=false;p.active=false;p.error=true
   p.status=(p.uncertain?'Bitte Profil auf Veröffentlichung prüfen. ':'')+e.message
  })
 }finally{
  if(tab)try{
   const t=await chrome.tabs.get(tab.id)
   if(t.url?.startsWith('https://www.instagram.com/'))await chrome.tabs.remove(tab.id)
  }catch{}
 }
}
function finish(p,store){
 const item=p.queue.shift()
 store.delete(item.id)
 p.history.unshift({name:item.name,at:Date.now(),user:p.user})
 p.history.length=Math.min(30,p.history.length)
 advance(p,new Date(p.history[0].at))
 p.busy=p.error=p.uncertain=false
 p.status='Veröffentlicht'
}
async function check(test){
 if(busy)return 'Es läuft bereits eine Prüfung. Bitte kurz warten.'
 busy=true
 const timer=setInterval(()=>chrome.runtime.getPlatformInfo(),20000)
 try{
  const snapshot=await data(plans=>plans.forEach(p=>{
   if(p.busy){p.busy=p.active=false;p.error=true;p.status='Unterbrochen. Bitte Instagram prüfen.'}
  }))
  if(test!==undefined)await execute(test,true)
  else for(const [i,p] of snapshot.entries())if(!p.hidden&&due(p))await execute(i,false)
  await chrome.action.setBadgeText({text:(await data()).some(p=>!p.hidden&&p.error)?'!':''})
 }finally{clearInterval(timer);busy=false}
}
async function start(){
 await chrome.alarms.create('check',{periodInMinutes:1})
 await check()
}
chrome.runtime.onStartup.addListener(start)
chrome.runtime.onInstalled.addListener(start)
chrome.alarms.onAlarm.addListener(()=>check())
chrome.action.onClicked.addListener(()=>chrome.runtime.openOptionsPage())
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(sender.url!==chrome.runtime.getURL('plan.html'))return
 async function handle(){
  if(msg.resolve)await data((plans,store)=>{
   const p=plans[msg.i]
   if(!p.busy&&p.uncertain){
    if(msg.resolve==='posted')finish(p,store)
    else{p.uncertain=p.error=false;p.status='Erneut eingeplant · pausiert'}
   }
  })
  return check(msg.test)
 }
 handle().then(reply,e=>reply(e.message))
 return true
})
