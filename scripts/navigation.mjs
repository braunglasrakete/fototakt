// Exercise real document replacement in Chrome. All pages are local fixtures.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {instagram} from '../Fototakt/instagram.js'
import {advance,due} from '../Fototakt/data.js'
export async function testNavigation(browser){
 const code=(await readFile('Fototakt/worker.js','utf8')).replace(/^import .*$/gm,'')
 for(const direct of [true,false])for(const de of [true,false]){
  const page=await browser.newPage()
  const origin='http://localhost'
  const bar=direct&&de?'div':'nav'
  const html=`<!doctype html><meta charset="utf-8">
   <article><button onclick="document.body.dataset.decoy='yes'">${de?'Beitrag':'Post'}</button></article>
   <${bar}>
    <a href="/demo/">${de?'Profil':'Profile'}</a>
    ${direct?`<div><span>${de?'Neu erstellen':'Create new'}</span></div>
     <div role="button" tabindex="0" id="post"><span>${de?'Beitrag':'Post'}</span></div>`:
     `<button id="create"><svg width="24" height="24"><title>${de?'Neuen Beitrag erstellen':'Create new post'}</title></svg></button>`}
   </${bar}><main id="mount"></main><script>
    function openEditor(){
     if(location.pathname==='/first'){location.replace('/second');return}
     document.body.dataset.clicks=String(Number(document.body.dataset.clicks||0)+1)
     mount.innerHTML='<div role="dialog"><h2>${de?'Neuen Beitrag erstellen':'Create new post'}</h2><p>${de?'Ziehe Fotos und Videos hierher':'Drag photos and videos here'}</p><button>${de?'Vom Computer auswählen':'Select from computer'}</button></div>'
     setTimeout(()=>{
      const input=document.createElement('input')
      input.type='file'
      input.hidden=true
      if(!${direct&&de})input.accept='image/jpeg,video/mp4'
      mount.firstChild.append(input)
      input.onchange=()=>{
       if(input.files.length!==1||input.files[0].type!=='image/jpeg')throw Error('Missing JPEG')
       mount.innerHTML='<div role="dialog"><button>${de?'Weiter':'Next'}</button></div>'
       mount.querySelector('button').onclick=()=>{
        mount.innerHTML='<div role="dialog"><span>demo</span><button>${de?'Teilen':'Share'}</button></div>'
        mount.querySelector('button').onclick=()=>document.body.dataset.shared='yes'
       }
      }
     },550)
    }
    if(${direct})document.querySelector('#post').onclick=openEditor
    else document.querySelector('#create').onclick=()=>{
     if(location.pathname==='/first'){location.replace('/second');return}
     setTimeout(()=>{
      mount.innerHTML='<div role="menu"><button id="post">${de?'Beitrag':'Post'}</button></div>'
      document.querySelector('#post').onclick=openEditor
     },1200)
    }
   </script>`
  await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?
   route.fulfill({contentType:'text/html; charset=utf-8',body:html}):route.abort())
  const p={user:'demo',active:false,queue:[{id:1,square:true}],history:[]}
  const listener={addListener(){}}
  let attempts=0,losses=0
  const chrome={runtime:{onInstalled:listener,onMessage:listener,onStartup:listener},action:{onClicked:listener,setBadgeText(){}},
   alarms:{onAlarm:listener},tabs:{create:async()=>{await page.goto(origin+'/first');return {id:1}},
    get:async()=>({status:'complete',url:'https://www.instagram.com/'}),remove:async()=>{}},
   scripting:{executeScript:async({args})=>{
    if(args[0]==='prepare')attempts++
    try{
     const result=await page.evaluate('('+instagram.toString()+')(...'+JSON.stringify(args)+')')
     return [{result}]
    }catch(e){
     if(!/context was destroyed/i.test(e.message))throw e
     losses++
     await page.waitForURL(origin+'/second')
     throw Error('Frame with ID 0 was removed.')
    }
   }}}
  const data=async fn=>{fn?.([p]);return [p]}
  const check=Function('data','due','advance','photo','instagram','chrome',code+'\nreturn check')(data,due,advance,async()=>'/9j/2Q==',instagram,chrome)
  await check(0)
  assert.equal(p.error,false,p.status)
  assert.equal(attempts,2)
  assert.equal(losses,1)
  assert.equal(p.queue.length,1)
  assert.equal(await page.locator('body').getAttribute('data-shared'),null)
  assert.equal(await page.locator('body').getAttribute('data-clicks'),'1')
  assert.equal(await page.locator('body').getAttribute('data-decoy'),null)
  await page.close()
  console.log('Chrome navigation recovery passed:',direct?'direct Post':'legacy Create menu',de?'German':'English')
 }
}
