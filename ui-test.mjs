// Exercise the actual planner module with a lightweight DOM and IndexedDB stand-in.
import assert from 'node:assert/strict'
class Element{
 constructor(){this.children=[];this.style={};this.dataset={};this.value=''}
 append(...children){this.children.push(...children)}
 add(e){this.append(e)}
 remove(){main.children=main.children.filter(e=>e!==this)}
 replaceChildren(...children){this.children=children}
 querySelector(key){return this.nodes[key]}
 querySelectorAll(){return []}
 setAttribute(k,v){this[k]=v}
}
function makeCard(){
 const root=new Element()
 root.nodes=Object.fromEntries(['form','[type=file]','strong','em','.upload','.status','.actions','h3','.queue','.bulk','details div'].map(k=>[k,new Element()]))
 const fields=['user','date','time','unit','count','remember','square'].map(k=>[k,new Element()])
 root.nodes.form.elements=Object.assign(fields.map(([,e])=>e),Object.fromEntries(fields))
 return root
}
const risk={open:false,showModal(){this.open=true},close(){this.open=false}}
const acknowledgement=new Element()
const main=new Element(),language=new Element(),accounts=new Element()
globalThis.document=Object.assign(new Element(),{
 documentElement:{},createElement:()=>new Element(),
 nodes:{main,'#risk':risk,'#acknowledge':acknowledgement,'#language':language,'#accounts':accounts,template:{content:{firstElementChild:{cloneNode:makeCard}}}}
})
globalThis.Option=globalThis.Image=Element
let stored='fr'
Object.defineProperty(globalThis,'navigator',{value:{language:'de-DE'},configurable:true})
const values=new Map()
globalThis.localStorage={getItem:key=>key==='language'?stored:values.get(key),setItem:(key,v)=>{if(key==='language')stored=v;else values.set(key,v)}}
globalThis.alert=msg=>assert.fail(msg)
let accept=true
globalThis.confirm=()=>accept
let poll
globalThis.setInterval=fn=>{poll=fn}
const legacy={user:'other.name',queue:[{id:'one',name:'1'},{id:'two',name:'2'},{id:'three',name:'3'}],history:[],days:1,time:'16:00',date:'2026-01-01'}
const db=new Map([['plans',[legacy,{...legacy,user:'camera.two',queue:[]}]],['one',1],['two',2],['three',3]])
globalThis.indexedDB={open(){
 const req={result:{transaction(){
  const tx={objectStore:()=>({
   get(key){
    const read={result:structuredClone(db.get(key))}
    queueMicrotask(()=>{read.onsuccess();tx.oncomplete()})
    return read
   },put(value,key){db.set(key,structuredClone(value))},delete(id){db.delete(id)}
  })}
  return tx
 }}}
 queueMicrotask(()=>req.onsuccess())
 return req
}}
await import('./Fototakt/plan.js')
assert.equal(risk.open,true)
acknowledgement.onclick()
assert.equal(risk.open,false)
assert.equal(values.get('riskNoticeAcknowledged'),'yes')
assert.equal(language.children.length,2)
assert.equal(language.value,'de')
assert.equal(stored,'de')
assert.equal(main.children.length,2)
accounts.value='5'
await accounts.onchange()
assert.equal(main.children.length,5)
const view=main.children[0].nodes
const list=view['.queue'],bulk=view['.bulk']
assert.equal(list.children.length,3)
assert.equal(bulk.children.length,2)
assert.ok(bulk.children[1].disabled)
const select=n=>{const box=list.children[n].children[0];box.checked=true;box.onchange()}
const captionAt=n=>list.children[n].children.at(-2)
assert.equal(captionAt(1).value,'')
const caption='Reise 🌍\n#unterwegs'
captionAt(1).value=caption
captionAt(1).oninput()
select(1)
await list.children[1].children[3].onclick()
assert.equal(list.children[0].children[0].checked,true)
assert.equal(captionAt(0).value,caption)
assert.equal(db.get('plans')[0].queue[0].caption,caption)
assert.equal(captionAt(1).value,'')
captionAt(0).value=''
captionAt(0).oninput()
captionAt(0).onblur()
await new Promise(r=>setImmediate(r))
assert.equal(db.get('plans')[0].queue[0].caption,'')
console.log('OK: old item, caption autosave, reorder and clear')
select(2)
accept=false
await bulk.children[1].onclick()
assert.equal(list.children.length,3)
accept=true
await bulk.children[1].onclick()
assert.ok(!db.has('two')&&!db.has('three')&&db.has('one'))
assert.equal(list.children.length,1)
await bulk.children[0].onclick()
assert.equal(bulk.children[0].textContent,'Auswahl aufheben')
await bulk.children[1].onclick()
assert.equal(bulk.children.length,0)
assert.equal(list.children.length,0)
const fifth=main.children[4].nodes.form
fifth.elements.user.value='@New_Test.5'
fifth.oninput()
language.value='en'
await language.onchange()
assert.equal(stored,'en')
await new Promise(r=>setImmediate(r))
assert.equal(fifth.elements.user.value,'@New_Test.5')
assert.ok(main.children[4].nodes.strong.textContent.startsWith('Account'))
fifth.onsubmit({preventDefault(){}})
await new Promise(r=>setImmediate(r))
assert.equal(db.get('plans')[4].user,'new_test.5')
accounts.value='1';await accounts.onchange()
assert.equal(main.children.length,1)
accounts.value='5';await accounts.onchange()
await poll()
assert.equal(main.children[4].nodes.strong.textContent,'@new_test.5')
console.log('OK: simulated UI — resize, select, reorder, cancel, remove, select all, change language, edit and restore fifth account')
const form=main.children[4].nodes.form
assert.equal(form.elements.count.children.length,24)
for(const unit of ['hours','days','weeks']){
 for(const count of [1,7,24]){
  form.elements.count.value=String(count)
  form.elements.unit.value=unit
  form.oninput()
  form.onsubmit({preventDefault(){}})
  await new Promise(r=>setImmediate(r))
  assert.deepEqual(db.get('plans')[4].interval,{count,unit})
  assert.equal(form.elements.unit.value,unit)
  assert.equal(Number(form.elements.count.value),count)
 }
}
console.log('OK: interval dropdown and round trip of hours, days and weeks')
