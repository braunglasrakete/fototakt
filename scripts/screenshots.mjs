import {testNavigation} from './navigation.mjs'
// Run from the repository root with Chrome and playwright-core installed.
// An isolated local origin keeps the sample plans separate from extension data.
import {chromium} from 'playwright-core'
import {readFile,mkdir} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:execFileSync('which',['google-chrome'],{encoding:'utf8'}).trim()})
try{
 await testNavigation(browser)
 const page=await browser.newPage({viewport:{width:1060,height:1600},locale:'en-GB',timezoneId:'Europe/Berlin'})
 const origin='http://localhost'
 const files={'plan.html':'text/html','style.css':'text/css','plan.js':'text/javascript','data.js':'text/javascript','locale.js':'text/javascript'}
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url()),file=url.pathname.slice(1)
  if(url.origin!==origin||!Object.hasOwn(files,file))return route.abort()
  const body=await readFile('Fototakt/'+file)
  await route.fulfill({contentType:files[file]+'; charset=utf-8',body})
 })
 await page.goto(origin+'/plan.html')
 await page.waitForSelector('section')
 const warning=page.locator('#risk')
 await warning.waitFor({state:'visible'})
 assert.match(await warning.innerText(),/permanent bans/)
 await page.getByRole('button',{name:'I understand'}).click()
 await page.reload()
 await page.waitForSelector('section')
 assert.equal(await warning.isVisible(),false)
 await page.locator('#language').selectOption('de')
 await page.waitForFunction(()=>localStorage.getItem('language')==='de')
 await page.reload()
 await page.waitForSelector('section')
 assert.equal(await warning.isVisible(),false)
 await page.evaluate(()=>localStorage.removeItem('riskNoticeAcknowledged'))
 await page.reload()
 await warning.waitFor({state:'visible'})
 assert.match(await warning.innerText(),/dauerhaften Kontosperren/)
 await page.getByRole('button',{name:'Verstanden'}).click()
 console.log('Verified the first-use notice in English and German and persistence across reloads and language changes.')
 await page.evaluate(async()=>{
  const {data,setSchedule}=await import('/data.js')
  localStorage.setItem('language','en')
  function item(id,name,caption,colors){
   const [sky,sun,hill,land]=colors
   const c=document.createElement('canvas'),g=c.getContext('2d')
   c.width=128;c.height=144
   g.fillStyle=sky;g.fillRect(0,0,128,144)
   g.fillStyle=sun;g.beginPath();g.arc(id%2?40:86,44,23,0,Math.PI*2);g.fill()
   for(const [color,y,dx] of [[hill,76,0],[land,105,47]]){
    g.fillStyle=color;g.beginPath();g.moveTo(0,144)
    for(let x=0;x<=128;x++)g.lineTo(x,y+20*Math.sin((x+dx+id*13)/26))
    g.lineTo(128,144);g.fill()
   }
   return {id,name,caption,preview:c.toDataURL(),square:false}
  }
  await data(([a,b])=>{
   setSchedule(a,2,'days','2027-01-08','09:30')
   setSchedule(b,6,'hours','2027-01-09','16:00')
   Object.assign(a,{user:'demo.north',status:'Plan gespeichert',queue:[
    item(1,'first-light.jpg','First light over the ridge. #morning',['#ffdfae','#ff945f','#ca6253','#603649']),
    item(2,'blue-hour.jpg','The last ferry home. #bluehour',['#acdaea','#fff6cf','#4685a6','#154861'])]})
   Object.assign(b,{user:'demo.coast',square:true,active:true,status:'Zeitplan aktiv',queue:[
    item(3,'headland.jpg','A slow walk along the coast.',['#addfd0','#ffefc2','#47928b','#114a50']),
    item(4,'dunes.jpg','Wind on the dunes. #coast',['#fed99d','#fff3d4','#df885d','#8e493a'])]})
  })
 })
 await page.reload()
 await page.getByText('@demo.north',{exact:true}).waitFor({timeout:10000})
 await page.locator('.queue img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())))
 assert.equal(await page.locator('.caption').count(),4)
 assert.equal(await page.locator('#language').inputValue(),'en')
 const left=page.locator('section').first()
 await left.locator('.item input[type=checkbox]').first().check()
 assert.equal(await left.locator('.bulk button').last().innerText(),'Remove (1)')
 await mkdir('docs',{recursive:true})
 const top=await left.locator('.actions').boundingBox()
 const bottom=await left.locator('.bulk').boundingBox()
 const shot=(name,y,end)=>page.screenshot({path:'docs/'+name+'.png',clip:{x:0,y,width:1060,height:Math.ceil(end-y)}})
 await shot('planner',0,top.y+top.height+10)
 await shot('queue',Math.floor(top.y-12),bottom.y+bottom.height+16)
 console.log('Captured the English planner with two accounts, four images and one selected item.')
}finally{await browser.close()}
