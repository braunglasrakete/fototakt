// Runs in Chrome's isolated world. No session tokens or password values are read.
export async function instagram(step,user,jpeg,square,remember=false,boxSet=false,caption='',assisted=false){
 const sleep=ms=>new Promise(r=>setTimeout(r,ms))
 const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'
 const all=(selector,root=document)=>Array.from(root.querySelectorAll(selector)).filter(visible)
 const dialog=()=>all('[role=dialog],dialog').at(-1)
 const norm=s=>(s||'').trim().toLowerCase()
 const labels=e=>[e.innerText,e.getAttribute('aria-label'),e.getAttribute('alt')].map(norm)
 function control(re,root=document){
  const node=all('button,[role=button],[role=menuitem],a,[aria-label],span',root).find(e=>labels(e).some(v=>re.test(v)))
  return node?.closest('button,[role=button],[role=menuitem],a')||node
 }
 async function wait(fn,msg,n=55){
  while(n--){
   const result=fn()
   if(result)return result
   await sleep(350)
  }
  throw Error(msg)
 }
 function account(){
  const names=new Set()
  const profileName=path=>{
   const name=path?.match(/^\/([\w.]{1,30})\/?$/)?.[1]?.toLowerCase()
   return /^(explore|reels?|direct|accounts|stories|create|notifications|search|p|about|settings|tv|archive|saved)$/.test(name)?null:name
  }
  for(const a of all('a[href]')){
   const name=profileName(a.pathname)
   if(!name||a.origin&&a.origin!==location.origin||a.closest('article,[role=article],[role=dialog],dialog,footer'))continue
   const icons=all('img,svg',a)
   const texts=[a,...icons,...all('span,[aria-label]',a)].flatMap(labels)
   const explicit=texts.some(t=>/^(profil|profile|dein profil|your profile|mein profil|my profile|eigenes profil)$/.test(t))
   if(explicit){names.add(name);continue}
   // A feed avatar alone is never evidence of the signed-in account.
   if(!icons.length||a.closest('main,[role=main],aside'))continue
   let bar=a.closest('nav,[role=navigation]')
   for(let p=a.parentElement;!bar&&p&&p!==document.body;p=p.parentElement){
    if(p.querySelector('main,[role=main],article'))break
    if(p.querySelector('a[href="/"]')&&p.querySelector('a[href^="/explore"],a[href^="/direct/"],a[href^="/reels"]'))bar=p
   }
   if(bar)names.add(name)
  }
  // An own-profile header provides a second way to identify an icon-only layout.
  const current=profileName(globalThis.location?.pathname)
  if(current&&all('main header a[href^="/accounts/edit"]').some(a=>/^\/accounts\/edit\/?$/.test(a.pathname)&&a.origin===location.origin))names.add(current)
  return names.size===1?[...names][0]:null
 }
 const exact=root=>root&&all('span,b,strong,a,div',root).find(e=>!e.closest('[contenteditable],textarea')&&norm(e.innerText)===user)
 const missingCaption='Feld für die Bildunterschrift nicht gefunden. Bitte erneut testen.'
 const invalidCaption='Bildunterschrift nicht vollständig übernommen. Bitte prüfen.'
 const cleanText=value=>value.replace(/\r\n?/g,'\n').replace(/\u00a0/g,' ')
 const expected=cleanText(caption)
 function captionField(){
  const root=dialog()
  if(!root)return
  const fields=all('textarea,[contenteditable="true"],[contenteditable="plaintext-only"]',root)
   .filter(e=>!e.disabled&&!e.readOnly&&!e.closest('[role=combobox]'))
  const named=fields.filter(e=>['aria-label','aria-placeholder','placeholder','data-placeholder']
   .some(key=>/caption|bildunterschrift|bildbeschreibung/i.test(e.getAttribute(key)||'')))
  if(named.length===1)return named[0]
  // Instagram's rich text editor may have only a separate placeholder.
  if(fields.length===1&&fields[0].getAttribute('data-lexical-editor')==='true'&&
     /caption|bildunterschrift|bildbeschreibung/i.test(root.innerText))return fields[0]
 }
 function readCaption(field){
  if(field.tagName==='TEXTAREA')return cleanText(field.value)
  // Browser innerText adds extra paragraph breaks between Lexical blocks.
  const blocks=Array.from(field.children)
  if(blocks.length&&blocks.every(e=>e.tagName==='P')){
   return blocks.map(e=>e.innerHTML.toLowerCase()==='<br>'?'':cleanText(e.innerText)).join('\n')
  }
  return cleanText(field.innerText)
 }
 function verifyCaption(){
  if(!expected)return
  const field=captionField()
  if(!field)throw Error(missingCaption)
  if(readCaption(field)!==expected)throw Error(invalidCaption)
 }
 async function writeCaption(){
  if(!expected)return
  const field=await wait(captionField,missingCaption,18)
  if(readCaption(field)===expected)return
  field.focus()
  if(field.tagName==='TEXTAREA'){
   const setter=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set
   setter.call(field,expected)
   field.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:expected}))
   field.dispatchEvent(new Event('change',{bubbles:true}))
  }else{
   const range=document.createRange()
   range.selectNodeContents(field)
   const selection=window.getSelection()
   selection.removeAllRanges()
   selection.addRange(range)
   // Use the browser editing path so the editor receives its native input events.
   document.execCommand('insertText',false,expected)
  }
  await sleep(450)
  field.blur()
  await sleep(400)
  verifyCaption()
 }
 const verify=()=>{
  if(account()!==user||!exact(dialog()))throw Error('Zielkonto im letzten Dialog nicht eindeutig bestätigt.')
 }
 try{
  const password=()=>all('input[type=password]').at(-1)
  const another=/^(mit (einem )?anderen konto (anmelden|einloggen)|bei (einem )?anderen konto anmelden|in (ein )?anderes konto einloggen|anderes konto verwenden|anderes konto hinzufügen|add account|log (in|into) (to )?(an)?other account|use another account)$/
  const switchTitle=/^(konto wechseln|konten wechseln|switch accounts?)$/
  const existing=/^(bei (?:einem )?bestehenden? konto anmelden|bei bestehendem konto anmelden|log (?:in to|into) (?:an )?existing account)$/
  const logout=/^(abmelden|ausloggen|log out|logout)$/
  function switchDialog(){
   // The More popup can itself be a dialog with a "Switch accounts" item.
   // Only the picker has an account title plus login or account rows.
   function isPicker(root){
    if(control(logout,root))return false
    const heading=labels(root).some(t=>switchTitle.test(t.split('\n')[0].trim()))||
     all('h1,h2,h3,[role=heading],span,div',root).some(e=>switchTitle.test(norm(e.innerText)))
    if(!heading)return false
    return !!(control(existing,root)||control(another,root)||exact(root)||
     all('[role=radio],[role=option],[aria-checked]',root).length)
   }
   const modal=dialog()
   if(modal&&isPicker(modal))return modal
   const loginButton=control(existing)
   for(let p=loginButton?.parentElement;p&&p!==document.body;p=p.parentElement){
    if(p.querySelector('main,nav,article'))break
    if(isPicker(p))return p
   }
  }
  function selectSaved(root){
   const matches=all('span,b,strong,a,div,button,[role=button],[role=option],[role=radio]',root)
    .filter(e=>norm(e.innerText).replace(/[\u200b-\u200f\u2060\ufeff]/g,'').replace(/^@/,'')===user)
   const rows=new Set()
   for(const node of matches){
    if(matches.some(other=>other!==node&&node.contains(other)))continue
    const row=node.closest('button,[role=button],[role=option],[role=radio],[role=menuitem],[role=link],a,[tabindex="0"]')
    rows.add(row&&row!==root&&root.contains(row)?row:node)
   }
   if(!rows.size)return null
   const [row]=rows
   if(rows.size!==1||row.matches('[disabled],[aria-disabled=true],[aria-checked=true],[aria-selected=true]'))return 'waiting'
   row.click()
   return 'selected'
  }
  // Match only the login preference, never "trust device" or security checks.
  const preference=/^(?:login[- ]informationen speichern|save login info|anmeldedaten (?:in diesem|im) browser speichern|anmeldeinformationen (?:in diesem|im) browser speichern|save (?:your )?login (?:info|information) (?:in|on) this browser)$/
  const stay=/^(?:(?:in diesem|im) browser angemeldet bleiben|angemeldet bleiben|stay logged in(?: on this browser)?|stay signed in(?: on this browser)?)$/
  const cleanLabel=s=>norm(s).replace(/\s+/g,' ').replace(/[?.]$/,'')
  function rememberBox(form){
   return all('input[type=checkbox],[role=checkbox],label',form).map(e=>e.control||e)
    .find(e=>e.matches?.('input[type=checkbox],[role=checkbox]')&&
     [e.getAttribute('aria-label'),e.closest('label')?.innerText,...Array.from(e.labels||[],l=>l.innerText)].some(t=>preference.test(cleanLabel(t))))
  }
  function stayPrompt(){
   const root=dialog()||document.querySelector?.('main,[role=main]')
   if(!root||root.querySelector?.('article,[role=feed],input[type=password]'))return
   const title=all('h1,h2,h3,[role=heading],span,div',root).some(e=>stay.test(cleanLabel(e.innerText))||preference.test(cleanLabel(e.innerText)))
   if(!title)return
   const buttons=all('button,[role=button]',root).filter(e=>labels(e).some(t=>stay.test(t)||preference.test(t)))
   return {button:buttons.length===1?buttons[0]:null}
  }
  if(['login','identify','form','signin','confirm','fallback'].includes(step)&&!password()){
   const prompt=stayPrompt()
   if(prompt){
    const active=account()
    if(remember&&prompt.button&&!prompt.button.disabled&&
       (active===user||(!active&&step==='confirm'))){
     prompt.button.click()
     return 'remembered'
    }
    return 'confirmation'
   }
  }
  if(step==='login'||step==='identify'||step==='findSwitch'){
   if(switchDialog())return 'signin'
   if(step==='login'){
    for(let i=0;i<12&&!account()&&!password()&&!control(another);i++)await sleep(350)
   }
   if(step!=='findSwitch'&&!account()&&!password()&&!control(another))return 'unknown'
   if(account()===user&&!password())return 'ready'
   if((!account()&&step!=='findSwitch')||password())return 'signin'
   // Instagram may render the popup outside the navigation or as plain divs.
   function menuItem(re,root=document,sidebar=false){
    const selector='button,[role=button],[role=menuitem],a,[aria-label],span,[role=link],[tabindex],div[dir],div,svg'
    const candidates=all(selector,root).filter(e=>{
     if(e.closest('article,[role=article],footer,main [role=feed]'))return false
     if(sidebar&&root===document&&e.closest('main,[role=main],[role=dialog]'))return false
     const clean=t=>norm(t).replace(/[\u200b-\u200f\u2060\ufeff]/g,'').replace(/\s+/g,' ').trim()
     return [e.getAttribute('aria-label'),e.getAttribute('title'),e.innerText].some(t=>t&&t.length<100&&re.test(clean(t)))
    })
    for(const node of candidates.reverse()){
     const owner=node.closest('button,[role=button],[role=menuitem],[role=link],a,[tabindex="0"]')
     // A focusable wrapper may contain the entire menu. Bubble from the label.
     const target=owner&&owner!==root&&(!owner.innerText||re.test(norm(owner.innerText))||sidebar)?owner:node
     if(typeof target.click==='function')return target
    }
   }
   const more=/^(mehr|more|menü|menu|mehr optionen|more options)$/
   const switchAccount=/^(?:(?:konto|konten|account|accounts|profil|profile) wechseln|konto wechseln zu|switch (?:accounts?|profiles?))$/
   const changeItem=()=>{
    for(const root of [...all('[role=menu],[role=listbox],[role=dialog],[popover]').reverse(),document]){
     const item=menuItem(switchAccount,root)
     if(item)return item
    }
   }
   function findMore(){
    const bars=all('nav,[role=navigation]')
    // In the desktop layout the rail can also be a group of plain divs.
    for(const home of all('a[href="/"]')){
     for(let p=home.parentElement;p&&p!==document.body;p=p.parentElement){
      if(p.querySelector('article,main,[role=feed]'))break
      if(p.querySelector('a[href^="/direct/"],a[href^="/reels"],a[href^="/explore"]')&&!bars.includes(p))bars.push(p)
     }
    }
    for(const bar of bars){
     const item=menuItem(more,bar,true)
     if(item)return item
    }
    const textItem=menuItem(more,document,true)
    if(textItem)return textItem
    // Compact Instagram rails can label the hamburger icon as Settings.
    for(const bar of bars){
     for(const svg of all('svg',bar)){
      if(svg.closest('article,[role=feed],[role=dialog],[role=menu],footer'))continue
      const title=svg.querySelector('title')?.textContent
      const named=[...labels(svg),norm(title)].some(t=>/^(mehr|more|menü|menu|einstellungen|settings|weitere optionen|more options)$/.test(t))
      const lines=Array.from(svg.querySelectorAll('line'))
      const hamburger=lines.length===3&&lines.every(l=>l.getAttribute('y1')===l.getAttribute('y2')&&l.getAttribute('x1')!==l.getAttribute('x2'))
      if(!named&&!hamburger)continue
      const target=svg.closest('button,[role=button],[role=link],a,[tabindex="0"]')||svg.parentElement
      if(target&&typeof target.click==='function'&&!target.matches('a[href*="/accounts/"],a[href*="/settings"]'))return target
     }
    }
   }
   // Never click the heading of a picker that is still rendering.
   const panel=dialog()
   if(panel&&switchTitle.test(norm(panel.innerText).split('\n')[0].trim())&&!control(logout,panel))return 'signin'
   const change=changeItem()
   if(change){change.click();return 'signin'}
   if(step==='findSwitch')return 'missingSwitch'
   const menu=findMore()
   if(!menu)return 'missingMore'
   menu.click()
   return 'missingSwitch'
  }
  if(step==='signin'||step==='form'||step==='fallback'){
   const field=password()
   if(!field){
    const picker=switchDialog()
    if(picker){
     if(step==='form')return 'waiting'
     const selected=selectSaved(picker)
     if(selected)return selected
     if(step!=='fallback')return 'loadingList'
     const loginButton=control(existing,picker)||control(another,picker)
     if(loginButton){loginButton.click();return 'opening'}
     return 'waiting'
    }
    if(account()===user)return 'ready'
    if(step==='signin'&&control(logout)&&control(switchTitle))return 'menuStillOpen'
    const other=control(another,dialog()||document)
    if(other&&step==='signin'){other.click();return 'opening'}
    return 'waiting'
   }
   const form=field.form||field.closest('[role=dialog],dialog')||field.closest('main')
   if(!form)return 'choose'
   const names=all('input:not([type=password]):not([type=hidden]):not([type=checkbox])',form)
    .filter(e=>e.matches?.('input[name=username],input[autocomplete~=username],input[name=email],input[type=email]')||
     /benutzername|username/.test([e.getAttribute('aria-label'),e.getAttribute('placeholder'),e.closest('label')?.innerText].map(norm).join(' ')))
   const name=names.length===1?names[0]:names.length?null:form.querySelector('input[name=username],input[autocomplete~=username],input[name=email]')
   if(norm(name?.value)!==user||!field.matches(':-webkit-autofill'))return 'choose'
   if(remember&&!boxSet){
    const box=rememberBox(form)
    if(box&&!box.disabled&&box.getAttribute('aria-disabled')!=='true'&&
       (typeof box.checked==='boolean'?!box.checked:box.getAttribute('aria-checked')==='false')){
     box.click()
     return 'boxSet'
    }
   }
   const submit=control(/^(anmelden|einloggen|log in|login)$/,form)
   if(!submit||submit.disabled||submit.getAttribute('aria-disabled')==='true')return 'choose'
   submit.click()
   return 'submitted'
  }
  if(step==='confirm')return !password()&&account()===user?'ready':'waiting'
  if(step==='prepare'){
   // Account switches can briefly expose the new profile on the outgoing page.
   await wait(()=>account()===user,'Zielprofil nicht erkannt. Anmeldung oder Kontowechsel prüfen.')
   await sleep(800)
   const photoInput=()=>{
    const root=dialog()
    if(!root)return
    const selector='input[type=file][accept*="image" i],input[type=file][accept*=".jpg" i],input[type=file][accept*=".jpeg" i]'
    const field=root.querySelector(selector)
    if(field)return field
    if(/neuen beitrag erstellen|create (a )?new post|vom computer auswählen|select from computer/i.test(root.innerText)){
     const inputs=Array.from(root.querySelectorAll('input[type=file]:not([accept]),input[type=file][accept=""]'))
     if(inputs.length===1)return inputs[0]
     const external=Array.from(document.querySelectorAll(selector))
     if(external.length===1)return external[0]
    }
   }
   function editorButton(pattern,root){
    const nodes=all('button,[role=button],[role=menuitem],a,[aria-label],span,[role=link],svg,[title],div[dir],[tabindex],div',root)
    for(const node of nodes){
     if(node.closest('article,[role=article],[role=feed],footer'))continue
     const names=[...labels(node),norm(node.getAttribute('title')),norm(node.querySelector?.('title')?.textContent)]
     if(!names.some(name=>pattern.test(name.replace(/\s+/g,' '))))continue
     const target=node.closest('button,[role=button],[role=menuitem],a,[role=link]')||node
     if(target.tagName==='DIV'&&!target.hasAttribute('role')&&!target.hasAttribute('tabindex')&&target.children.length)continue
     if(typeof target.click==='function'&&!target.disabled&&target.getAttribute('aria-disabled')!=='true')return target
    }
   }
   const createLabels=/^(create|erstellen|new post|neuer beitrag|beitrag erstellen|neuen beitrag erstellen|create (a )?new post|create post|new publication)$/
   const createButton=()=>all('nav,[role=navigation]').map(bar=>editorButton(createLabels,bar)).find(Boolean)||editorButton(createLabels,document)
   const postButton=allowUnscoped=>{
    const label=/^(beitrag|post|neuer beitrag|new post|beitrag erstellen|create post)$/
    for(const root of all('[role=menu],[role=dialog],dialog,[popover]').reverse()){
     if(/vom computer auswählen|select from computer|ziehe fotos|drag photos/i.test(root.innerText||''))continue
     const button=editorButton(label,root)
     if(button)return button
    }
    if(allowUnscoped)return editorButton(/^(beitrag|post)$/,document)
   }
   // The newer sidebar has a static "Create new" heading and a direct
   // Post entry. Search within that group, never in the surrounding feed.
   const directLabel=/^(beitrag|post)$/
   function directPost(){
    for(const bar of all('nav,[role=navigation]',document)){
     const post=editorButton(directLabel,bar)
     if(post)return post
    }
    const headings=all('h1,h2,h3,h4,[role=heading],span,div[dir],div')
    for(const heading of headings){
     if(heading.closest('article,main,[role=main],[role=feed],footer,[role=dialog],dialog'))continue
     if(!/^(neu erstellen|create new|new post|neuer beitrag)$/.test(norm(heading.innerText).replace(/\s+/g,' ')))continue
     for(let group=heading.parentElement;group&&group!==document.body;group=group.parentElement){
      if(group.querySelector('main,[role=main],[role=feed],article'))break
      const post=editorButton(directLabel,group)
      if(post)return post
     }
    }
   }
   // A narrow rail can expose its text only after pointer entry. React can
   // replace the nodes on hover, so resolve the actual target again each time.
   const action='button,[role=button],[role=link],[role=menuitem],a,[tabindex="0"]'
   const postName=/^(?:(?:neu erstellen|create new) )?(?:beitrag|post|create post|beitrag erstellen|neuer beitrag|neuen beitrag erstellen|new post|create new post|foto oder video erstellen|create photo or video)$/
   const clean=s=>norm(s).replace(/[\u200b-\u200f\u2060\ufeff]/g,'').replace(/\s+/g,' ')
   const skipped='article,[role=article],[role=feed],footer,[role=dialog],dialog,form,[contenteditable=true]'
   const hovered=new WeakSet()
   function hover(node){
    if(hovered.has(node))return
    hovered.add(node)
    const r=node.getBoundingClientRect()
    const pos={clientX:r.left+r.width/2,clientY:r.top+r.height/2,view:window}
    for(const type of ['pointerover','mouseover','pointerenter','mouseenter','pointermove','mousemove']){
     const init={...pos,bubbles:!type.endsWith('enter')}
     node.dispatchEvent(type.startsWith('pointer')?new PointerEvent(type,{...init,pointerType:'mouse',isPrimary:true}):new MouseEvent(type,init))
    }
   }
   function compactPost(){
    if(!document.body)return
    const bars=new Set(all('nav,[role=navigation]'))
    const profiles=all('a[href]').filter(a=>norm(a.pathname)===('/'+user+'/')||norm(a.pathname)==='/'+user)
    for(const a of profiles){
     if(a.closest(skipped))continue
     for(let group=a.parentElement;group&&group!==document.body;group=group.parentElement){
      if(group.querySelector('main,article,[role=feed]'))break
      if(group.querySelector('a[href="/"],a[href^="/direct/"],a[href^="/reels"]'))bars.add(group)
     }
    }
    const icons=new Set()
    for(const bar of bars){
     if(bar.closest(skipped))continue
     const profile=profiles.find(a=>bar.contains(a)&&!a.closest(skipped))
     if(profile)hover(profile)
     hover(bar)
     for(const icon of all('svg,img',bar)){
      if(icon.closest(skipped)||profile?.contains(icon))continue
      const target=icon.closest(action)||icon.parentElement
      if(!target||target===bar||!bar.contains(target)||target.disabled||target.getAttribute('aria-disabled')==='true')continue
      const href=target.getAttribute('href')
      if(href&&!href.startsWith('#')&&!/^\/create(?:\/|$)/.test(href))continue
      const names=[target,icon,...target.querySelectorAll('[aria-label],[title],title,span')]
       .flatMap(el=>[el.getAttribute('aria-label'),el.getAttribute('title'),el.textContent]).map(clean).filter(Boolean)
      if(names.some(v=>postName.test(v)))return target
      if(!profile)continue
      const rect=icon.getBoundingClientRect(),avatar=profile.getBoundingClientRect()
      if(rect.top<avatar.bottom-2||rect.left>avatar.right+40||rect.right<avatar.left-40)continue
      if(names.some(v=>/^(mehr|more|settings|einstellungen|reels?|story|live|threads|menu|menü)$/.test(v)))continue
      hover(target)
      hover(icon)
      // Two overlapping media frames or a photo + play glyph, never a
      // coordinate alone. An ambiguous icon can reveal a label but is not clicked.
      if(icon.tagName.toLowerCase()!=='svg'||names.length)continue
      const boxes=Array.from(icon.querySelectorAll('rect'),r=>r.getBoundingClientRect())
      if(boxes.length===2){
       const [a,b]=boxes.sort((a,b)=>a.left-b.left)
       if(a.left<b.left&&b.left<a.right&&a.top<b.top&&b.top<a.bottom&&b.right>a.right&&b.bottom>a.bottom)icons.add(target)
      }
     }
    }
    const matches=new Set()
    for(const node of all(action)){
     if(node.closest(skipped)||node.disabled||node.getAttribute('aria-disabled')==='true')continue
     if(node.matches('a[href]')&&!/^(#|\/create(?:\/|$)|$)/.test(node.getAttribute('href')))continue
     const name=[node.getAttribute('aria-label'),node.getAttribute('title'),node.textContent].map(clean)
     if(!name.some(n=>postName.test(n)))continue
     if(![...bars].some(bar=>bar.contains(node))&&
        (node.closest('main,[role=main]')||!node.querySelector('svg,img')))continue
     matches.add(node)
    }
    if(matches.size===1)return [...matches][0]
    if(!matches.size&&icons.size===1)return [...icons][0]
   }
   function entryPoint(){
    if(photoInput())return {open:true}
    const direct=directPost()||compactPost()
    if(direct)return {button:direct,direct:true}
    const button=createButton()
    if(button)return {button,direct:false}
   }
   let entry
   for(let i=0;i<(assisted?170:16);i++){
    entry=entryPoint()
    if(entry)break
    await sleep(350)
   }
   if(!entry){
    if(!assisted)return 'needsEditor'
    throw Error('„Beitrag“ oder „Erstellen“ nicht gefunden.')
   }
   if(account()!==user)throw Error('Profil hat sich geändert.')
   if(!entry.open)entry.button.click()
   let picked=entry.open
   const input=await wait(()=>{
    const file=photoInput()
    if(file)return file
    if(!picked){
     // A Create icon may open a separate menu even when its label says Post.
     const post=postButton(!entry.direct)
     if(post&&post!==entry.button&&!entry.button?.contains?.(post)){
      if(account()!==user)throw Error('Profil hat sich geändert.')
      picked=true
      post.click()
     }
    }
   },'Fotoauswahl fehlt.')
   if(account()!==user)throw Error('Profil hat sich geändert.')
   const transfer=new DataTransfer()
   transfer.items.add(new File([Uint8Array.from(atob(jpeg),c=>c.charCodeAt(0))],'foto.jpg',{type:'image/jpeg'}))
   input.files=transfer.files
   for(const event of ['input','change'])input.dispatchEvent(new Event(event,{bubbles:true}))
   const next=()=>dialog()&&control(/^(weiter|next)$/,dialog())
   await wait(next,'Foto konnte nicht geladen werden.')
   await sleep(700)
   if(!square){
    const crop=await wait(()=>control(/^(select crop|select aspect ratio|zuschnitt auswählen|ausschnitt auswählen|seitenverhältnis auswählen|zuschneiden auswählen|bildausschnitt auswählen)$/,dialog()),'Formatwahl fehlt. Quadratmodus versuchen.',15)
    crop.click()
    const original=await wait(()=>control(/^original$/,dialog()),'Originalformat fehlt.',12)
    original.click()
    await sleep(500)
   }
   next().click()
   await sleep(1100)
   const share=()=>dialog()&&control(/^(teilen|share)$/,dialog())
   if(!share())(await wait(next,'Zweiter Schritt fehlt.')).click()
   await wait(share,'Teilen-Dialog fehlt.')
   await wait(()=>exact(dialog()),'Profilname im Teilen-Dialog fehlt.',15)
   verify()
   await writeCaption()
   verify()
   return 'ready'
  }
  if(step==='share'){
   try{verify();verifyCaption()}catch(e){return {error:e.message,notShared:true}}
   control(/^(teilen|share)$/,dialog()).click()
   await wait(()=>/your post has been shared|dein beitrag wurde geteilt|post shared|beitrag geteilt/i.test(dialog()?.innerText||''),'Bestätigung fehlt.',140)
   return 'posted'
  }
 }catch(e){return {error:e.message}}
}
