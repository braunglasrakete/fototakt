export function nextDate(p,now=new Date()){
 const d=new Date(now)
 d.setDate(d.getDate()+p.days)
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
// Before 1.2 the plan stored only the number of calendar days.
export function intervalOf(p){
 if(p.interval)return p.interval
 return p.days%7===0?{count:p.days/7,unit:'weeks'}:{count:p.days,unit:'days'}
}
function localSlot(ms){
 const d=new Date(ms)
 return {date:nextDate({days:0},d),time:d.toTimeString().slice(0,5)}
}
export function displayedSlot(p){
 return Number.isFinite(p.nextAt)?localSlot(p.nextAt):{date:p.date,time:p.time}
}
export function setSchedule(p,count,unit,date,time){
 if(!Number.isInteger(count)||count<1||count>24||!['hours','days','weeks'].includes(unit))throw Error('changed')
 const old=displayedSlot(p)
 if(unit!=='hours'||old.date!==date||old.time!==time)delete p.nextAt
 p.interval={count,unit}
 delete p.days
 p.date=date
 p.time=time
}
export function advance(p,now=new Date()){
 const {unit,count}=intervalOf(p)
 if(unit==='hours'){
  // Keep the instant as well as local time to distinguish repeated DST hours.
  p.nextAt=now.getTime()+count*3600000
  Object.assign(p,localSlot(p.nextAt))
 }else{
  delete p.nextAt
  p.date=nextDate({days:count*(unit==='weeks'?7:1)},now)
 }
}
export function due(p,now=new Date()){
 return !p.hidden && p.active && !p.error && p.queue.length>0 &&
  (p.nextAt??Date.parse(p.date+'T'+p.time))<=now.getTime()
}
const initial=()=>({user:'',active:false,days:1,date:nextDate({days:0}),time:'10:00',queue:[],history:[],square:false})
let dbPromise
function openDatabase(){
 return dbPromise??=new Promise((resolve,reject)=>{
  const req=indexedDB.open('fototakt',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('local')
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
 })
}
export async function data(fn){
 const conn=await openDatabase()
 return new Promise((resolve,reject)=>{
  const tx=conn.transaction('local',fn?'readwrite':'readonly',{durability:'strict'})
  const store=tx.objectStore('local'), req=store.get('plans')
  let plans
  req.onsuccess=()=>{
   plans=req.result||[initial(),initial()]
   if(fn)try{fn(plans,store);store.put(plans,'plans')}catch(e){reject(e);tx.abort()}
  }
  tx.oncomplete=()=>resolve(plans)
  tx.onabort=()=>reject(tx.error)
 })
}
export async function photo(id){
 const conn=await openDatabase()
 return new Promise((resolve,reject)=>{
  const r=conn.transaction('local').objectStore('local').get(id)
  r.onsuccess=()=>resolve(r.result)
  r.onerror=()=>reject(r.error)
 })
}
export function size(w,h,square){
 const ratio=square?1:Math.max(.75,Math.min(1.91,w/h))
 return [1080,Math.ceil(1080/ratio)]
}

export function resize(plans,count){
 if(!Number.isInteger(count)||count<1||count>5)throw RangeError('1–5')
 if(plans.slice(count).some(p=>p.busy||p.uncertain))throw Error('locked')
 while(plans.length<count)plans.push(initial())
 plans.forEach((p,i)=>{
  p.hidden=i>=count
  if(p.hidden&&p.active){p.active=false;p.status='Pausiert'}
 })
}
export function normalizeUser(input,plans,index){
 const user=input.trim().replace(/^@/,'').toLowerCase()
 if(!/^[a-z0-9._]{1,30}$/.test(user)||plans.some((p,i)=>i!==index&&p.user===user))throw Error('invalid')
 return user
}
export function removeSelected(p,store,ids){
 if(p.active||p.busy||p.uncertain||p.hidden)throw Error('locked')
 const selected=p.queue.filter(item=>ids.has(item.id))
 if(selected.length!==ids.size)throw Error('changed')
 for(const item of selected)store.delete(item.id)
 p.queue=p.queue.filter(item=>!ids.has(item.id))
}
