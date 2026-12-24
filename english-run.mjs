import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {due,advance} from './Fototakt/data.js'
import {instagram} from './Fototakt/instagram.js'
const code=readFileSync('Fototakt/worker.js','utf8').replace(/^import .*$/gm,'')
globalThis.setTimeout=f=>f()
globalThis.getComputedStyle=()=>({visibility:'visible'})
globalThis.DataTransfer=class{items={add:f=>this.files=[f]}}
globalThis.location={origin:'https://www.instagram.com',pathname:'/'}
globalThis.InputEvent=Event
globalThis.HTMLTextAreaElement=class{get value(){return this.text||''}set value(v){this.text=v}}
for(const mode of ['dry','saved','login','wrong profile','lost caption','no confirmation']){
 const log=[],deleted=[],user='studio.42',text='Evening light 🌇\n\n#sunset @camera'
 let phase='feed',account='camera',calls=0
 const p={user,remember:true,active:mode!=='dry',date:'2020-01-01',time:'10:00',interval:{unit:'hours',count:3},history:[],queue:[{id:1,name:'photo.jpg',square:false,caption:text},{id:2}]}
 const data=async fn=>{fn?.([p],{delete:id=>deleted.push(id)});return [p]}
 const el=(innerText='',target)=>({innerText,getClientRects:()=>[1],getAttribute:()=>null,querySelectorAll:()=>[],closest(sel){return sel.startsWith('button')?this:null},matches:()=>false,contains:()=>false,click(){log.push(innerText);if(typeof target==='function')target();else phase=target}})
 const activate=()=>{account=user;phase='feed'}
 const save={...el('Save login info',()=>save.checked=true),checked:false,labels:[{innerText:'Save login info'}],matches:()=>true}
 const form={querySelectorAll:s=>s.startsWith('input:not')?[{...el(),matches:()=>true,value:user}]:s.startsWith('input[type=checkbox]')?[save]:[el('Log in','stay')]}
 const pw={...el(),form,matches:s=>s===':-webkit-autofill'}
 const cap=Object.assign(new HTMLTextAreaElement(),el(),{tagName:'TEXTAREA',getAttribute:k=>k==='aria-label'?'Write a caption…':null,focus(){},blur(){},dispatchEvent(){}})
 const input={dispatchEvent(e){if(e.type==='change'){assert.equal(this.files[0].type,'image/jpeg');log.push('file');phase='crop'}}}
 const states={
  menu:[el('Settings'),el('Switch accounts','picker'),el('Log out')],
  picker:[el('camera'),...(mode==='login'?[]:[el(user,activate)]),el('Log into an existing account','login')],
  stay:[el('Stay logged in on this browser',activate)],create:[el('Post','file')],
  crop:[el('Select aspect ratio','aspect'),el('Next','filter')],aspect:[el('Original','cropped')],
  cropped:[el('Next','filter')],filter:[el('Next','details')],
  details:[el(user),el('Share',()=>{assert.equal(account,user);assert.equal(cap.value,text);phase=mode==='no confirmation'?'pending':'success'})]
 }
 const dialog={...el(),contains:()=>true,querySelector:s=>phase==='file'&&s.startsWith('input[type=file]')?input:null,
 querySelectorAll(s){if(s.startsWith('textarea,'))return phase==='details'?[cap]:[];return states[phase]||[]}}
 Object.defineProperty(dialog,'innerText',{get:()=>phase==='success'?'Your post has been shared.':phase==='picker'?'Switch accounts\n'+user:(states[phase]||[]).map(e=>e.innerText).join('\n')})
 globalThis.document={querySelector:()=>null,querySelectorAll(s){
  if(s==='a[href]')return ['stay','login'].includes(phase)?[]:[{...el('Profile'),pathname:'/'+account+'/'}]
  if(s==='input[type=password]')return phase==='login'?[pw]:[]
  if(s.startsWith('[role=dialog]')||s.startsWith('[role=menu],'))return phase==='feed'?[]:[dialog]
  if(s.startsWith('button,'))return [el('More','menu'),el('Create','create'),...(states[phase]||[])]
  return []
 }}
 const listener={addListener(){}}
 const chrome={runtime:{onStartup:listener,onMessage:listener,onInstalled:listener},alarms:{onAlarm:listener},action:{onClicked:listener,setBadgeText(){}},
 tabs:{create:async()=>({id:1}),get:async()=>({status:'complete',url:'https://www.instagram.com/'}),remove:()=>log.push('closed')},
 scripting:{executeScript:async({func,args})=>{
  if(++calls>30)throw Error('stuck at '+phase)
  if(args[0]==='share'){if(mode==='wrong profile')account='camera';if(mode==='lost caption')cap.value='short'}
  const result=await func(...args)
  return [{result}]
 }}}
 const check=Function('data','due','advance','photo','instagram','chrome',code+'\nreturn check')(data,due,advance,async()=>'/9j/2Q==',instagram,chrome)
 await check(mode==='dry'?0:undefined)
 console.log(mode,log.join(' > '),p.status)
 assert.equal(cap.value,mode==='lost caption'?'short':text)
 assert.ok(log.includes('Original')&&log.includes('Switch accounts')&&log.at(-1)==='closed')
 if(mode==='login')assert.ok(save.checked&&log.includes('Log in')&&log.includes('Stay logged in on this browser'))
 const success=['saved','login'].includes(mode)
 assert.equal(log.filter(v=>v==='Share').length,Number(success||mode==='no confirmation'))
 assert.equal(p.queue.length,success?1:2)
 assert.equal(p.history.length,success?1:0)
 assert.deepEqual(deleted,success?[1]:[])
 if(success)assert.equal(p.nextAt,p.history[0].at+10800000)
 else if(mode!=='dry')assert.ok(!p.active&&p.error)
 else assert.equal(p.error,false)
 assert.equal(!!p.uncertain,mode==='no confirmation')
}
