// Actual Chrome → native executable → named pipe → broker → Chrome content script.
// Isolated profile, test native host registration and intercepted HTTPS fixtures only.
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { mkdtempSync,mkdirSync,cpSync,rmSync,writeFileSync,readFileSync } from 'node:fs'
import { join,resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { chromium } from 'playwright-core'
await build({stdin:{contents:"export {ExtensionBroker} from './src/main/extension/broker.ts';export {openDatabase} from './src/storage/db.ts';export {defaultSettings} from './src/shared/types.ts';export {EXTENSION_ID} from './src/shared/extension/identity.ts';export {saveProposalDraft} from './src/storage/proposalDrafts.ts'",resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:resolve('out/extension-test.cjs')})
const {ExtensionBroker,openDatabase,defaultSettings,EXTENSION_ID,saveProposalDraft}=createRequire(import.meta.url)(resolve('out/extension-test.cjs'))
const windows=process.platform==='win32',settings=defaultSettings()
// A short Unix path keeps the socket under the fixture root.
const root=mkdtempSync(join(windows?tmpdir():'/tmp','rased-extension-test ')),assets=join(root,'assets'),hostName='com.rased.quick_apply_test'
const chromeProfile=join(root,'chrome'),nativeHostsDir=join(root,'native-hosts')
// The browser under test: Chromium by default, or the one RASED_TEST_CHROME points at (e.g. msedge.exe).
settings.extensionBrowser=/msedge/i.test(process.env.RASED_TEST_CHROME??'')?'edge':/brave/i.test(process.env.RASED_TEST_CHROME??'')?'brave':'chrome'
let db,broker,browser
settings.quickApply={enabled:true,template:'Fixture proposal — never submit',budgetPositionPercent:50,extraDays:1}
let events=0,checks=0,posts=0
const check=(name,v)=>{assert.ok(v,name);checks++;console.log('PASS '+name)}
const wait=async(fn)=>{const until=Date.now()+12000;while(Date.now()<until){if(await fn())return;await new Promise(r=>setTimeout(r,100))}throw Error('Timed out waiting for '+fn)}
const html=(source,existing='',budget=true,login=false)=>`<!doctype html><html><head><meta charset="utf-8"></head><body>${login?'<a href="/login">Login</a>':`${budget?'<div><span>الميزانية</span><span>$25 - $50</span></div>':''}<div><span>مدة التنفيذ</span><span>5 أيام</span></div><form onsubmit="window.submissions=(window.submissions||0)+1;event.preventDefault()"><input id="${source==='mostaql'?'bid__period':'period'}" type="number" min="1" max="365" step="1"><input id="${source==='mostaql'?'bid__cost':'cost'}" type="number" min="1" step="1"><textarea id="${source==='mostaql'?'bid__details':'offer_description'}">${existing}</textarea><button type="submit">Submit</button></form>`}</body></html>`
const recurringHtml = html('mostaql')
  .replace('<div><span>الميزانية</span><span>$25 - $50</span></div><div><span>مدة التنفيذ</span><span>5 أيام</span></div>',
    readFileSync('tests/fixtures/mostaql-recurring-month.html', 'utf8'))
  .replace('<input id="bid__period" type="number" min="1" max="365" step="1">', '<label for="bid__period">يتجدد تلقائيا كل</label><input id="bid__period" type="text" readonly value="شهر">')
try{
  mkdirSync(assets,{recursive:true});cpSync(join(process.env.RASED_BRIDGE_ASSETS||'resources','chrome-bridge'),join(assets,'chrome-bridge'),{recursive:true})
  const made=spawnSync(process.execPath,['scripts/build-extension.mjs'],{encoding:'utf8',env:{...process.env,RASED_EXTENSION_HOST:hostName,RASED_EXTENSION_OUTPUT:join(assets,'chrome-extension')}});if(made.status!==0)throw Error(made.stderr)
  db=openDatabase(join(root,'test.db'))
  const runtimeDir=process.env.XDG_RUNTIME_DIR
  if(process.platform==='linux')process.env.XDG_RUNTIME_DIR=root
  try{
    broker=new ExtensionBroker(db,join(root,'link'),assets,()=>settings,()=>events++,async()=>{throw Error('test-does-not-launch-user-chrome')},hostName,windows?undefined:nativeHostsDir)
  }finally{
    if(process.platform==='linux'){
      if(runtimeDir===undefined)delete process.env.XDG_RUNTIME_DIR
      else process.env.XDG_RUNTIME_DIR=runtimeDir
    }
  }
  await broker.start();await broker.prepare()
  if(!windows){
    const chromiumHosts=join(chromeProfile,'NativeMessagingHosts')
    mkdirSync(chromiumHosts,{recursive:true})
    cpSync(join(nativeHostsDir,'chrome',hostName+'.json'),join(chromiumHosts,hostName+'.json'))
  }
  if(windows){
    const acl=spawnSync('powershell.exe',['-NoProfile','-File',resolve('scripts/inspect-pipe-acl.ps1'),broker.setup.pipe],{encoding:'utf8',windowsHide:true})
    if(acl.status!==0)throw Error(acl.stderr)
    console.log('Actual pipe DACL',acl.stdout.trim())
  }
  const chrome=process.env.RASED_TEST_CHROME || chromium.executablePath()
  const launch=()=>chromium.launchPersistentContext(chromeProfile,{executablePath:chrome,headless:true,env:windows?{...process.env,PATH:join(process.env.SystemRoot,'System32')}:process.env,args:[`--disable-extensions-except=${broker.setup.folder}`,`--load-extension=${broker.setup.folder}`],ignoreDefaultArgs:['--disable-extensions']})
  browser=await launch()
  browser.on('page',page=>page.on('pageerror',error=>console.log('PAGE ERROR',error.message)))
  await browser.route('https://mostaql.com/**',route=>{if(route.request().method()!=='GET')posts++;const url=new URL(route.request().url());return route.fulfill({contentType:'text/html',body:url.pathname === '/project/8' ? recurringHtml : html('mostaql',url.pathname.includes('/2')?'User draft':'',!url.pathname.includes('/3'),url.pathname.includes('/4'))})})
  await browser.route('https://nafezly.com/**',route=>{if(route.request().method()!=='GET')posts++;return route.fulfill({contentType:'text/html',body:html('nafezly')})})
  const popup=await browser.newPage();await popup.goto(`chrome-extension://${EXTENSION_ID}/popup.html`)
  // Chromium starts extension-created tab navigations before Playwright attaches
  // its interception target. Delay only that navigation in this fixture harness.
  const worker=browser.serviceWorkers()[0]??await browser.waitForEvent('serviceworker')
  await worker.evaluate(()=>{const create=chrome.tabs.create.bind(chrome.tabs);chrome.tabs.create=async options=>{if(!options.url?.startsWith('https://'))return create(options);const tab=await create({...options,url:'about:blank'});await new Promise(r=>setTimeout(r,400));return chrome.tabs.update(tab.id,{url:options.url})}})
  await wait(()=>popup.locator('#pair').isEnabled())
  check('Chrome reaches real standalone Native Messaging host',broker.status().registered)
  await popup.locator('#pair').click();await wait(()=>broker.status().pairing.length===1)
  const pairing=broker.status().pairing[0]
  await wait(async()=>(await popup.locator('#code').textContent())===pairing.code)
  check('same six-digit pairing code in Chrome and RASED', /^\d{6}$/.test(pairing.code)&&(await popup.locator('#code').textContent())===pairing.code)
  check('wrong approval code refused',!broker.approve(pairing.id,'000000','Fixture'))
  check('explicit approval succeeds',broker.approve(pairing.id,pairing.code,'Fixture profile'))
  await wait(()=>broker.status().clients.some(c=>c.connected))
  const stored=db.prepare("SELECT value FROM settings WHERE key='extension-pairing'").get().value
  const token=await popup.evaluate(()=>chrome.storage.local.get('token'))
  check('pair token only stored hashed by app',!stored.includes(token.token))
  const run=async(id,source,phase,options)=>{
    db.prepare("INSERT OR IGNORE INTO projects(id,source,external_id,url,title,first_seen_at,last_seen_at,discovery_kind,created_at,updated_at) VALUES(?,?,?,?,?,'now','now','initial','now','now')").run(id,source,String(id),`https://${source}.com/project/${id}`,'Fixture '+id)
    const result=await broker.quick(id,options)
    check('start '+source+' '+id,result.ok);await wait(()=>broker.status().lastJob?.phase===phase)
    const page=browser.pages().find(p=>p.url()===`https://${source}.com/project/${id}`)
    check('correct tab '+id,!!page);return page
  }
  const p=await run(1,'mostaql','ready')
  check('Mostaql text filled',await p.locator('#bid__details').inputValue()===settings.quickApply.template)
  check('budget midpoint follows numeric HTML step',await p.locator('#bid__cost').inputValue()==='38')
  check('client duration plus extra day',await p.locator('#bid__period').inputValue()==='6')
  const existing=await run(2,'mostaql','draft-exists');check('existing draft untouched',await existing.locator('#bid__details').inputValue()==='User draft')
  const partial=await run(3,'mostaql','needs-input');check('missing budget remains manual',await partial.locator('#bid__cost').inputValue()==='');check('partial template filled',await partial.locator('#bid__details').inputValue()===settings.quickApply.template)
  // Force the public-page load to beat the focus operation. This used to lose
  // content-ready and leave the desktop job stuck at "opening".
  await worker.evaluate(()=>{
    const original=chrome.windows.update.bind(chrome.windows)
    globalThis.rasedTestWindowUpdate=original
    chrome.windows.update=async(...args)=>{await new Promise(resolve=>setTimeout(resolve,500));return original(...args)}
  })
  await run(4,'mostaql','needs-login')
  check('fast page loading before focus reports login requirement',broker.status().lastJob.phase==='needs-login')
  await worker.evaluate(()=>{chrome.windows.update=globalThis.rasedTestWindowUpdate;delete globalThis.rasedTestWindowUpdate})
  const nf=await run(5,'nafezly','ready');check('Nafezly fields filled',await nf.locator('#offer_description').inputValue()===settings.quickApply.template)
  check('no form submission or HTTP offer request',posts===0&&await p.evaluate(()=>!window.submissions)&&await nf.evaluate(()=>!window.submissions))
  // Mostaql with saved draft different from template
  const draftText='My custom draft proposal for this project'
  db.prepare("INSERT OR IGNORE INTO projects(id,source,external_id,url,title,first_seen_at,last_seen_at,discovery_kind,created_at,updated_at) VALUES(?,?,?,?,?,'now','now','initial','now','now')").run(7,'mostaql','7','https://mostaql.com/project/7','Fixture 7')
  saveProposalDraft(db,{projectId:7,proposal:draftText,assumptions:[],questions:[],updatedAt:new Date().toISOString()})
  const draftResult=await broker.quick(7,'draft')
  check('draft option ok',draftResult.ok)
  await wait(()=>broker.status().lastJob?.phase==='ready')
  const draftPage=browser.pages().find(p=>p.url()==='https://mostaql.com/project/7')
  check('draft page opened',!!draftPage)
  check('draft text used not template',await draftPage.locator('#bid__details').inputValue()===draftText)
  check('saved budget position used at 50%',await draftPage.locator('#bid__cost').inputValue()==='38')
  check('saved extra day used',await draftPage.locator('#bid__period').inputValue()==='6')
  check('no form submission or HTTP offer request after draft',posts===0&&await draftPage.evaluate(()=>!window.submissions))
  const recurring = await run(8, 'mostaql', 'ready')
  check('recurring cost uses the amount for one period', await recurring.locator('#bid__cost').inputValue() === '500')
  check('recurring template filled and renewal display preserved', await recurring.locator('#bid__details').inputValue() === settings.quickApply.template && await recurring.locator('#bid__period').inputValue() === 'شهر')
  check('recurring fill did not submit or report delivery days', posts === 0 && await recurring.evaluate(() => !window.submissions) && broker.status().lastJob.days === undefined)
  check('Khamsat rejected',(await broker.quick(6)).ok===false)
  const ticket=broker.ticket(1),duplicateTicket=new URL(ticket).searchParams.get('ticket')
  check('first ticket activation accepted',(await broker.activate(duplicateTicket)).ok)
  await wait(()=>broker.status().lastJob.phase==='ready')
  const focusPage=browser.pages().filter(page=>page.url()==='https://mostaql.com/project/1').at(-1)
  check('activation filled the project page before the user edit',!!focusPage&&await focusPage.locator('#bid__details').inputValue()===settings.quickApply.template)
  await focusPage.locator('#bid__details').fill('User edit after prepare')
  await popup.bringToFront()
  const count=browser.pages().length,lastJobBefore=JSON.stringify(broker.status().lastJob)
  // Observe the extension's focus effect, not just a renewed promise: record
  // chrome.tabs.update({active:true}) and chrome.windows.update({focused:true})
  // issued while the duplicate ticket is activated.
  await worker.evaluate(()=>{
    const tabsUpdate=chrome.tabs.update.bind(chrome.tabs),windowsUpdate=chrome.windows.update.bind(chrome.windows)
    globalThis.rasedTestTabsUpdate=tabsUpdate;globalThis.rasedTestWindowsUpdate=windowsUpdate;globalThis.rasedTestFocus={tabs:[],windows:[]}
    chrome.tabs.update=async(...args)=>{const id=typeof args[0]==='number'?args[0]:args[0]?.tabId;globalThis.rasedTestFocus.tabs.push({id,props:typeof args[0]==='number'?(args[1]??{}):args[0]});return tabsUpdate(...args)}
    chrome.windows.update=async(...args)=>{globalThis.rasedTestFocus.windows.push({id:args[0],props:args[1]??{}});return windowsUpdate(...args)}
  })
  check('duplicate activation focuses without refilling',(await broker.activate(duplicateTicket)).ok)
  let focused=null
  await wait(async()=>{
    const active=await worker.evaluate(async()=>{const [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true});return {id:tab?.id,url:tab?.url,log:globalThis.rasedTestFocus}})
    if(active.log.tabs.some(t=>t.props.active===true&&t.id===active.id)&&active.log.windows.some(w=>w.props.focused===true)){focused=active;return true}
    return false
  })
  await worker.evaluate(()=>{chrome.tabs.update=globalThis.rasedTestTabsUpdate;chrome.windows.update=globalThis.rasedTestWindowsUpdate;delete globalThis.rasedTestTabsUpdate;delete globalThis.rasedTestWindowsUpdate;delete globalThis.rasedTestFocus})
  check('duplicate activation focused the prepared project tab',focused.url==='https://mostaql.com/project/1')
  check('duplicate activation preserved the user edit',await focusPage.locator('#bid__details').inputValue()==='User edit after prepare')
  check('duplicate activation issued no new preparation',JSON.stringify(broker.status().lastJob)===lastJobBefore)
  check('duplicate does not create another tab',browser.pages().length===count)
  await popup.screenshot({path:join(root,'chrome-popup.png')})
  await browser.close();await wait(()=>!broker.status().clients[0].connected)
  browser=await launch()
  const reopened=await browser.newPage();await reopened.goto(`chrome-extension://${EXTENSION_ID}/popup.html`)
  await wait(()=>broker.status().clients[0].connected)
  check('Chrome restart reconnects with persisted pairing, without another code',broker.status().clients[0].id===pairing.id&&broker.status().pairing.length===0)
  writeFileSync(resolve('out/extension-test-result.json'),JSON.stringify({checks,events,root,posts},null,2))
  console.log(JSON.stringify({checks,events,root,posts}))
}catch(error){
  console.log('Failure status',JSON.stringify(broker?.status()))
  for(const p of browser?.pages()??[])console.log('PAGE',p.url(),await p.evaluate(()=>({body:document.body.innerHTML,fields:[...document.querySelectorAll('input,textarea')].map(e=>({id:e.id,visible:e.getClientRects().length,form:!!e.form,value:e.value}))})).catch(()=>null))
  throw error
}finally{
  try{await browser?.close()}finally{
    try{broker?.dispose();await broker?.setup.unregister()}finally{
      try{db?.close()}finally{
        if(process.env.RASED_KEEP_TEST_PROFILES==='1')console.log('Keeping test profile:',root)
        else rmSync(root,{recursive:true,force:true,maxRetries:10,retryDelay:200})
      }
    }
  }
}
