// Retirement integration: real main/preload/React/SQLite, isolated TEMP data only.
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {existsSync,lstatSync,readFileSync,realpathSync,writeFileSync,mkdirSync,rmSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {createConnection} from 'node:net'
import {spawn} from 'node:child_process'
import {createHello,createProof} from '../src/main/extension/bridgeAuth.ts'
import {newProfile,startApp,stopApp,pageWs,evaluate,eventually,parseArgs,targets,call,sleep,persistentSession,settles,electronPath} from './cdp-tools.mjs'
// Keep Unix sockets in the test profile, even when teardown must force-stop Electron.
if(process.platform!=='win32')process.env.TMPDIR='/tmp'
const args=parseArgs(process.argv.slice(2)), profile=newProfile(),port=9366
const windows=process.platform==='win32',nativeHostsDir=join(profile,'chrome-native-hosts')
const extraEnv={
  RASED_TEST_NATIVE_HOSTS_DIR:nativeHostsDir,
  XDG_RUNTIME_DIR:process.platform==='linux'?profile:process.env.XDG_RUNTIME_DIR
}
mkdirSync(nativeHostsDir)
writeFileSync(join(profile,'telemetry-fixture.json'),'{}')
const db=new DatabaseSync(join(profile,'rased.db'))
const schema=readFileSync('src/storage/migrations.ts','utf8'),migrations=[...schema.matchAll(/\/\* \d+ \*\/ `([\s\S]*?)`/g)]
for(const m of migrations)db.exec(m[1])
db.exec(`PRAGMA user_version=${migrations.length}`)
db.exec('PRAGMA busy_timeout=5000')
for(const [id,source] of [[1,'mostaql'],[2,'nafezly'],[3,'khamsat']])db.prepare("INSERT INTO projects(id,source,external_id,url,title,first_seen_at,last_seen_at,discovery_kind,created_at,updated_at) VALUES(?,?,?,?,?,'now','now','initial','now','now')").run(id,source,String(id),`https://${source}.com/project/${id}`,'Retirement fixture '+source)
db.prepare("INSERT INTO settings(key,value) VALUES('app',?)").run(JSON.stringify({khamsatEnabled:false,nafezlyEnabled:false,quickApply:{enabled:true,template:'Preserved template',budgetPositionPercent:50,extraDays:1}}))
db.prepare('INSERT INTO quick_apply_tickets(ticket,project_id,expires_at) VALUES(?,?,?)').run('a'.repeat(32),1,Date.now()+60000)
for(const name of ['rased-quick-apply-mostaql','rased-quick-apply-nafezly','unrelated-profile']){const path=join(profile,'Partitions',name);mkdirSync(path,{recursive:true});writeFileSync(join(path,'Cookies'),'fixture')}
const child=startApp({exe:args.exe??electronPath(),app:args.app??(args.exe?undefined:'out/main/index.js'),profile,port,extraEnv})
let checks=0
const bridgeSockets=[]
const check=(name,value)=>{assert.ok(value,name);checks++;console.log('PASS '+name)}
try {
 const ws=await pageWs(port),ev=expression=>evaluate(ws,expression)
 const saveTemplate=text=>ev(`(async()=>{const {set}=await window.rased.getProfileSet();set.profiles.find(p=>p.id===set.defaultId).quickTemplate=${JSON.stringify(text)};return window.rased.saveProfileSet(set)})()`)
 const setNote=value=>ev(`(()=>{const t=document.querySelector('.detail-rail textarea.textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t,${JSON.stringify(value)});t.dispatchEvent(new Event('input',{bubbles:true}))})()`)
 await eventually(()=>ev("typeof window.rased?.getSettings==='function'"))
 await eventually(()=>ev("!!document.querySelector('.app') || !!document.querySelector('.analytics-access') || document.querySelector('.splash')?.dataset.phase==='ready'"))
 await ev("document.querySelector('.splash-enter')?.click()")
 await eventually(()=>ev("!!document.querySelector('.analytics-access')"))
 check('Quick Apply is unavailable before required analytics acceptance',!(await ev('window.rased.quickApplyProject(1)')).ok)
 check('Assistant and standing consent are blocked before acceptance',!(await ev('window.rased.quickApplyAssistant(1)')).ok&&!(await ev('window.rased.setQuickConsent(true,{provider:"gemini",model:"gemini-2.5-flash"})')).ok)
 check('profile endpoints are blocked before acceptance',!(await ev('window.rased.getProfileSet()'))&&!(await ev('window.rased.recoverProfileSet()')).ok&&!(await ev('window.rased.saveProfileSet({})')).ok)
 check('renderer feature telemetry is blocked before acceptance',!(await ev("window.rased.featureUsed('extension_wizard_opened')")).ok)
 await ev('window.rased.analyticsConsent("enable")')
 await eventually(()=>ev("!!document.querySelector('.app')"))
 const saved=await ev('window.rased.getSettings()')
 check('saved template and calculation preferences preserved',saved.quickApply.template==='Preserved template'&&saved.quickApply.budgetPositionPercent===50&&saved.quickApply.extraDays===1)
 check('legacy enabled flag disabled',saved.quickApply.enabled===false)
 check('embedded-browser preload APIs removed',await ev("['quickStart','quickLogin','quickClear','quickState','quickCommand','onQuickState'].every(k=>!(k in window.rased))"))
 check('only old browser partitions deleted',!existsSync(join(profile,'Partitions','rased-quick-apply-mostaql'))&&!existsSync(join(profile,'Partitions','rased-quick-apply-nafezly'))&&existsSync(join(profile,'Partitions','unrelated-profile','Cookies')))
 check('old activation tickets invalidated',db.prepare('SELECT COUNT(*) n FROM quick_apply_tickets').get().n===0)
 check('all three source histories preserved',db.prepare('SELECT COUNT(*) n FROM projects').get().n===3)
 db.prepare("INSERT INTO projects(id,source,external_id,url,title,first_seen_at,last_seen_at,discovery_kind,created_at,updated_at) VALUES(4,'kaf','4','https://kafiil.com/project/4','Retirement fixture kaf','now','now','initial','now','now')").run()
 await ev("location.hash='#/settings/quick'")
 await eventually(()=>ev("!!document.getElementById('quick-template-source')"))
 check('settings show preserved template',(await ev('window.rased.getProfileSet()')).set.profiles[0].quickTemplate==='Preserved template'&&await ev("!!document.querySelector('#quick-template-source button')&&!document.querySelector('#quick-template')"))
 check('extension toggle requires pairing and embedded login is absent',await ev("!Array.from(document.querySelectorAll('button')).some(b=>/الدخول|حذف جلسة|Sign in|Delete session/.test(b.textContent)) && document.querySelector('section.set-group input[type=checkbox]').disabled"))
 check('extension setup is prominent and Advanced starts collapsed',await ev("document.body.textContent.includes('خمسات غير مشمول')&&!!document.querySelector('.extension-wizard-launch')&&!document.querySelector('.extension-advanced').open"))
 check('renderer cannot report main-only features or submit arbitrary properties',await ev("Promise.all(['bookmark','quick_apply_edge','quick_apply_brave','unknown',{feature:'extension_wizard_opened',code:'123456'}].map(v=>window.rased.featureUsed(v))).then(results=>results.every(r=>!r.ok))"))
 writeFileSync(join(profile,'ar-settings.png'),Buffer.from((await call(ws,'Page.captureScreenshot',{format:'png'})).data,'base64'))
 const openWizard=async()=>{
   await ev("(()=>{const button=document.querySelector('.extension-wizard-launch');button.focus();button.click()})()")
   await eventually(()=>ev("!!document.querySelector('.extension-wizard[open] .extension-wizard-progress')"))
 }
 const wizardButton=label=>ev(`(()=>{const button=[...document.querySelectorAll('.extension-wizard[open] button')].find(b=>b.textContent.trim()===${JSON.stringify(label)});if(!button||button.disabled)throw Error('Missing or disabled wizard button');button.click()})()`)
 const setWizardBrowser=value=>ev('(()=>{const select=document.querySelector(".extension-wizard select");select.value='+JSON.stringify(value)+';select.dispatchEvent(new Event("change",{bubbles:true}))})()')
 const wizardViewport=await persistentSession(ws)
 try{
   await wizardViewport.call('Emulation.setDeviceMetricsOverride',{width:900,height:650,deviceScaleFactor:1,mobile:false})
   for(const [lang,dir] of [['ar','rtl'],['en','ltr']]){
     await ev(`window.rased.updateSettings({language:${JSON.stringify(lang)}})`)
     await eventually(()=>ev(`document.documentElement.lang===${JSON.stringify(lang)}`))
     await openWizard()
     check('wizard is a labeled modal in '+lang,await ev(`(()=>{const d=document.querySelector('.extension-wizard[open]');return d.matches('[role=dialog][aria-modal=true][lang=${lang}][dir=${dir}]')&&!!document.getElementById(d.getAttribute('aria-labelledby'))})()`))
     check('browser picker is the first step in '+lang,await ev("document.querySelector('.extension-wizard select')?.options.length===4"))
     const next=lang==='ar'?'التالي':'Next'
     const choice=lang==='ar'?'edge':'chrome'
     await setWizardBrowser(choice)
     await wizardButton(next)
     await eventually(()=>ev('window.rased.getExtensionStatus()'),v=>v.browser===choice)
     await eventually(()=>ev("!document.querySelector('.extension-wizard select')"))
     if(lang==='ar'){
       check('Prepare must finish before Next',await ev("document.querySelector('.extension-wizard .actions button:last-child').disabled"))
       await wizardButton('جهّز الملفات')
       await eventually(()=>ev("document.querySelector('.extension-wizard-check')?.textContent.includes('✓')&&!document.querySelector('.extension-wizard .actions button:last-child').disabled"))
       check('Prepare checks off step 2 and enables Next',(await ev('window.rased.getExtensionStatus()')).registered)
     }
     await wizardButton(next)
     await eventually(()=>ev("!!document.querySelector('.extension-wizard-buttons')"))
     await wizardButton(next)
     await eventually(()=>ev("!!document.querySelector('.extension-wizard-path')"))
     check('Load unpacked step fits at 900px in '+lang,await ev(`(()=>{const d=document.querySelector('.extension-wizard[open]'),r=d.getBoundingClientRect();return d.textContent.includes(${JSON.stringify(lang==='ar'?'تحميل إضافة غير مضغوطة':'Load unpacked')})&&innerWidth===900&&r.left>=0&&r.right<=innerWidth&&d.scrollWidth<=d.clientWidth&&document.documentElement.scrollWidth<=innerWidth})()`))
     await wizardViewport.call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
     await wizardViewport.call('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
     await eventually(()=>ev("!document.querySelector('.extension-wizard[open]')"))
     check('Escape closes the wizard and restores focus in '+lang,await ev("document.activeElement===document.querySelector('.extension-wizard-launch')"))
   }
 }finally{
   await wizardViewport.call('Emulation.clearDeviceMetricsOverride')
   wizardViewport.close()
 }
 await saveTemplate('Updated template')
 await ev("window.rased.updateSettings({quickApply:{enabled:false,template:'Ignored legacy template',budgetPositionPercent:75,extraDays:2}})")
 check('template settings remain editable',(await ev('window.rased.getSettings()')).quickApply.template==='Updated template')
 await ev("window.rased.updateSettings({quickApply:{enabled:true,template:'Updated template',budgetPositionPercent:75,extraDays:2}}).catch(()=>null)")
 check('legacy clients cannot re-enable the retired flow',(await ev('window.rased.getSettings()')).quickApply.enabled===false)
 await ev("window.rased.updateSettings({language:'en'})")
 await eventually(()=>ev("document.documentElement.lang==='en'"))
 writeFileSync(join(profile,'en-settings.png'),Buffer.from((await call(ws,'Page.captureScreenshot',{format:'png'})).data,'base64'))
 check('no embedded platform webcontents',(await targets(port)).every(t=>!/^https:\/\/(mostaql|nafezly)\.com/.test(t.url)))
 const status=await ev('window.rased.getExtensionStatus()')
 const root=join(profile,'chrome-link'),hostPath=join(root,'bridge',windows?'rased-chrome-host.exe':'rased-chrome-host')
 check('packaged/source helper copied to stable user folder',status.installed&&status.registered&&existsSync(hostPath))
 const {pipe,token}=JSON.parse(readFileSync(join(root,'bridge','host-config.json'),'utf8'))
 for(const browser of ['chrome','edge','brave']){
   const manifest=JSON.parse(readFileSync(join(nativeHostsDir,browser,'com.rased.quick_apply_integration.json'),'utf8'))
   check('native host registered in the isolated directory for '+browser,realpathSync(manifest.path)===realpathSync(hostPath))
 }
 if(!windows){
   const socket=lstatSync(pipe)
   check('native connection uses a private Unix socket',socket.isSocket()&&(socket.mode&0o777)===0o600)
 }
 const connectBridge=async()=>{
   const messages=[];let buffer=Buffer.alloc(0)
   const socket=createConnection(pipe)
   bridgeSockets.push(socket)
   socket.on('data',chunk=>{buffer=Buffer.concat([buffer,chunk]);while(buffer.length>=4&&buffer.length>=buffer.readUInt32LE(0)+4){const n=buffer.readUInt32LE(0);messages.push(JSON.parse(buffer.subarray(4,4+n)));buffer=buffer.subarray(4+n)}})
   const send=value=>{const b=Buffer.from(JSON.stringify(value)),h=Buffer.alloc(4);h.writeUInt32LE(b.length);socket.write(Buffer.concat([h,b]))}
   await new Promise((resolve,reject)=>{socket.on('error',reject);socket.once('connect',resolve)})
   const bridgeHello=createHello()
   send(bridgeHello)
   const challenge=await eventually(()=>messages.find(m=>m.type==='bridge-challenge'))
   const proof=createProof(token,bridgeHello.nonce,challenge)
   assert.ok(proof,'Broker challenge must authenticate')
   send(proof)
   await eventually(()=>messages.some(m=>m.type==='bridge-ready'))
   return {send,messages}
 }
 const {send,messages}=await connectBridge()
 await ev("location.hash='#/project/1'")
 await eventually(()=>ev("!!document.querySelector('.detail-rail textarea.textarea')&&document.querySelector('.quick-template-action')?.textContent==='Set up Quick Apply'"))
 const cleanNote=await ev("document.querySelector('.detail-rail textarea.textarea').value")
 await setNote('Unsaved while setting up Chrome')
 await eventually(()=>ev("!!document.querySelector('.detail-rail .tag.uncertain')"))
 await ev("document.querySelector('.quick-template-action').click()")
 await eventually(()=>ev("!!document.querySelector('.extension-wizard-progress')"))
 check('Quick Apply opens the wizard without navigating or interrupting the dirty note',await ev("location.hash==='#/project/1'&&!document.querySelector('[role=alertdialog]')&&document.querySelector('.detail-rail textarea.textarea').value==='Unsaved while setting up Chrome'"))
 await wizardButton('Next')
 await eventually(()=>ev("document.querySelector('.extension-wizard-progress')?.textContent==='Step 2 of 6'"))
 await wizardButton('Next')
 await eventually(()=>ev("document.querySelector('.extension-wizard-progress')?.textContent==='Step 3 of 6'"))
 await wizardButton('Next')
 await eventually(()=>ev("!!document.querySelector('.extension-wizard-path')"))
 check('unseen extension allows Next with a hint',await ev("!document.querySelector('.extension-wizard-check')&&!document.querySelector('.extension-wizard .actions button:last-child').disabled"))
 await wizardButton('Next')
 await eventually(()=>ev("document.querySelector('.extension-wizard').textContent.includes('the extension loaded without errors')"))
 send({type:'hello',clientId:'a'.repeat(32),token:null,version:status.extensionVersion,protocol:1,browser:'chrome'});await eventually(()=>messages.some(m=>m.type==='unpaired'));send({type:'pair-request'})
 const pending=await eventually(()=>ev('window.rased.getExtensionStatus()'),v=>v.pairing.length===1)
 const pair=pending.pairing[0]
 await eventually(()=>ev(`document.querySelector('.extension-wizard-code')?.textContent===${JSON.stringify(pair.code)}`))
 check('bridge recognizes the extension before pairing',pending.extensionSeen&&!pending.selectedId)
 await wizardButton('Codes match, pair')
 await eventually(()=>ev("document.querySelector('#extension-wizard-title').textContent==='Do the codes match?'"))
 check('matching code must be confirmed inside the wizard',!(await ev('window.rased.getExtensionStatus()')).selectedId)
 await wizardButton('Yes, pair the extension')
 await eventually(()=>ev('window.rased.getExtensionStatus()'),v=>v.selectedId===pair.id)
 await eventually(()=>ev("document.querySelector('.extension-wizard-check')?.textContent.includes('✓')&&!document.querySelector('.extension-wizard .actions button:last-child').disabled"))
 await wizardButton('Next')
 await eventually(()=>ev("document.querySelector('.extension-wizard-progress')?.textContent==='Step 6 of 6'"))
 check('reaching Done keeps Quick Apply off until explicitly enabled',!(await ev('window.rased.getSettings()')).quickApply.enabled)
 await wizardButton('Turn on Quick Apply')
 await eventually(()=>ev('window.rased.getSettings()'),v=>v.quickApply.enabled)
 await wizardButton('Close')
 await eventually(()=>ev("!document.querySelector('.extension-wizard[open]')"))
 check('the dirty note survives wizard completion',await ev("location.hash==='#/project/1'&&document.querySelector('.detail-rail textarea.textarea').value==='Unsaved while setting up Chrome'"))
 await setNote(cleanNote)
 await eventually(()=>ev("!document.querySelector('.detail-rail .tag.uncertain')"))
 writeFileSync(join(profile,'telemetry-fixture.json'),'{"flush":true}')
 const wizardEvents=await eventually(async()=>{
   await ev('window.rased.getAnalyticsStatus()')
   const file=join(profile,'telemetry-fixture-sink/fixture-events.jsonl')
   return existsSync(file)?readFileSync(file,'utf8').split('\n').filter(Boolean).map(JSON.parse).filter(e=>e.name==='feature_used'&&e.properties.feature.startsWith('extension_wizard_')):[]
 },events=>events.some(e=>e.properties.feature==='extension_wizard_completed'),15000)
 check('wizard telemetry records three opens and one completion with no content',wizardEvents.filter(e=>e.properties.feature==='extension_wizard_opened').reduce((sum,e)=>sum+e.count,0)===3&&wizardEvents.filter(e=>e.properties.feature==='extension_wizard_completed').reduce((sum,e)=>sum+e.count,0)===1&&wizardEvents.every(e=>Object.keys(e.properties).length===2&&e.properties.outcome==='success'))
 writeFileSync(join(profile,'telemetry-fixture.json'),'{}')
 await saveTemplate('Integration draft')
 const cfg=await ev("window.rased.updateSettings({quickApply:{enabled:true,template:'Integration draft',budgetPositionPercent:50,extraDays:1}})")
 check('paired client enables saved template',cfg.quickApply.enabled)

 const profileSet=(await ev('window.rased.getProfileSet()')).set
 profileSet.profiles.push({...profileSet.profiles[0],id:'b'.repeat(32),name:'Default for Quick Apply',quickTemplate:'Integration draft'})
 profileSet.defaultId='b'.repeat(32)
 check('default profile switch publishes the template mirror',(await ev(`window.rased.saveProfileSet(${JSON.stringify(profileSet)})`)).ok&&(await ev('window.rased.getSettings()')).quickApply.template==='Integration draft')
 const prepares=()=>messages.filter(m=>m.type==='prepare')
 const finish=async()=>{
   const request=prepares().at(-1)
   send({type:'result',requestId:request.requestId,phase:'ready',tabId:123,price:38,days:6})
   await eventually(()=>ev('window.rased.getExtensionStatus()'),v=>v.lastJob?.phase==='ready')
 }
 const clickQuick=async selector=>{await ev(`(()=>{const b=document.querySelector(${JSON.stringify(selector)});if(!b||b.disabled)throw Error('Missing/disabled quick action');b.click()})()`)}
 const countBefore=prepares().length
 await ev("location.hash='#/project/1'")
 await eventually(()=>ev("!!document.querySelector('.quick-template-action')"))
 await clickQuick('.quick-template-action')
 await eventually(()=>prepares().length>countBefore)
 check('one template click prepares immediately without a dialog',prepares().at(-1).settings.template==='Integration draft'&&await ev("!document.querySelector('.quick-dialog')"))
 check('both actions disabled while preparing',await settles(()=>ev("document.querySelector('.quick-template-action').disabled&&document.querySelector('.quick-assistant-action').disabled")))
 await finish()
 await ev("window.rased.saveProposalDraft({projectId:2,proposal:'Nafezly saved draft',assumptions:[],questions:[]})")
 await ev("location.hash='#/project/2'")
 await eventually(()=>ev("!!document.querySelector('.quick-assistant-action')"))
 const nafezlyBefore=prepares().length
 await clickQuick('.quick-assistant-action')
 await eventually(()=>prepares().length>nafezlyBefore)
 const nafezlySetup=await ev('window.rased.getAiSetup()')
 check('Nafezly Assistant reuses the saved draft without consent or a provider key',prepares().at(-1).source==='nafezly'&&prepares().at(-1).settings.template==='Nafezly saved draft'&&!nafezlySetup.quickConsent&&!nafezlySetup.providers.gemini.hasKey)
 await finish()
 await saveTemplate('')
 check('enabled settings permit an empty default template',(await ev('window.rased.getSettings()')).quickApply.enabled)
 const emptyCount=prepares().length
 check('empty template quick action is a precise failure',(await ev('window.rased.quickApplyProject(1)')).error==='text-empty'&&prepares().length===emptyCount)
 const notificationTicket='f'.repeat(32),notificationRequest='c'.repeat(32)
 db.prepare('INSERT INTO extension_jobs(ticket,request_id,project_id,expires_at,updated_at) VALUES(?,?,1,?,?)').run(notificationTicket,notificationRequest,Date.now()+60000,Date.now())
 const notificationEnv={...process.env,...extraEnv};delete notificationEnv.ELECTRON_RUN_AS_NODE;delete notificationEnv.ELECTRON_RENDERER_URL
 const second=spawn(resolve(args.exe??electronPath()),[...(args.app??(args.exe?undefined:'out/main/index.js')?[resolve(args.app??'out/main/index.js')]:[]),'--user-data-dir='+profile,'--rased-test','rased-dev://quick-apply-v2?ticket='+notificationTicket],{env:notificationEnv,windowsHide:true,stdio:'ignore'})
 await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('notification handoff timeout')),10000);second.once('exit',()=>{clearTimeout(timeout);resolve()});second.once('error',reject)})
 await eventually(()=>db.prepare('SELECT error FROM extension_jobs WHERE request_id=?').get(notificationRequest)?.error==='text-empty')
 await eventually(()=>ev("location.hash==='#/settings/ai'"))
 check('notification URL with empty default opens profile settings without prepare',prepares().length===emptyCount&&db.prepare('SELECT phase FROM extension_jobs WHERE request_id=?').get(notificationRequest).phase==='failed')
 await ev("location.hash='#/project/1'");await eventually(()=>ev("!!document.querySelector('.quick-assistant-action')"))
 await ev("window.rased.saveProposalDraft({projectId:1,proposal:'',assumptions:[],questions:[]})")
 check('empty saved draft has its own direct and Assistant errors',(await ev("window.rased.quickApplyProject(1,'draft')")).error==='draft-empty'&&(await ev('window.rased.quickApplyAssistant(1)')).error==='draft-empty'&&prepares().length===emptyCount)
 for(const [lang,message] of [['ar','العرض المحفوظ فارغ — اكتبه في مساعد العروض أو احذفه'],['en','The saved proposal is empty — write it in the Proposal Assistant or delete it']]){
   await ev(`window.rased.updateSettings({language:${JSON.stringify(lang)}})`)
   await eventually(()=>ev(`document.documentElement.lang===${JSON.stringify(lang)}&&!document.querySelector('.quick-assistant-action').disabled`))
   await clickQuick('.quick-assistant-action')
   await eventually(()=>ev(`document.querySelector('.quick-action [role=alert]')?.textContent===${JSON.stringify(message)}`))
   check('empty saved draft shows actionable '+lang+' advice without preparation',prepares().length===emptyCount&&db.prepare('SELECT proposal FROM proposal_drafts WHERE project_id=1').get().proposal==='')
 }
 await ev("window.rased.saveProposalDraft({projectId:1,proposal:'Saved exact draft',assumptions:[],questions:[]})")
 const beforeDraft=prepares().length
 await eventually(()=>ev("!document.querySelector('.quick-assistant-action').disabled"))
 await clickQuick('.quick-assistant-action')
 await eventually(()=>prepares().length>beforeDraft)
 check('Assistant reuses saved draft without a provider key or consent',prepares().at(-1).settings.template==='Saved exact draft')
 check('saved draft succeeds with empty default template',(await ev('window.rased.getSettings()')).quickApply.template==='')
 check('draft preparation uses saved price and duration settings',prepares().at(-1).settings.budgetPositionPercent===50&&prepares().at(-1).settings.extraDays===1)
 await finish()
 const invalid=await ev("(async()=>{const out=[];for(const mode of [null,false,0,'','unknown',{}])out.push(await window.rased.quickApplyProject(1,mode));return out})()")
 check('falsy and unknown modes are rejected',invalid.every(r=>!r.ok&&r.error==='invalid-project'))
 const mismatch=await ev("window.rased.quickApplyProject(1,'draft','Stale editor text')")
 check('exact editor mismatch sends nothing',mismatch.error==='text-changed'&&prepares().length===beforeDraft+1)
 await ev('window.rased.deleteProposalDraft(1)')
 await ev("window.rased.saveAiKey('gemini','SYNTHETIC_QUICK_ASSISTANT_KEY')")
 await eventually(()=>ev("!document.querySelector('.quick-assistant-action').disabled"))
 await clickQuick('.quick-assistant-action')
 await eventually(()=>ev("!!document.querySelector('.proposal-page')"))
 check('without standing consent the Assistant opens with an explanation and per-request consent',await settles(()=>ev("location.hash.includes('reason=consent-required')&&!document.querySelector('.proposal-consent input').checked&&document.querySelector('.proposal-page').textContent.includes('standing consent')")))
 check('standing consent is off by default',!(await ev('window.rased.getAiSetup()')).quickConsent)
 check('standing consent binds the current selection',(await ev("window.rased.setQuickConsent(true,{provider:'gemini',model:'gemini-2.5-flash'})")).ok)
 const proposalEvents=async()=>{
   writeFileSync(join(profile,'telemetry-fixture.json'),'{"flush":true}')
   await ev('window.rased.getAnalyticsStatus()');await sleep(500)
   const file=join(profile,'telemetry-fixture-sink/fixture-events.jsonl')
   return existsSync(file)?readFileSync(file,'utf8').split('\n').filter(Boolean).map(JSON.parse).filter(e=>e.name==='proposal_result'):[]
 }
 const beforeGeneration=(await proposalEvents()).length
 const generated=await ev('window.rased.quickApplyAssistant(1)')
 check('standing generation saves then prepares within main',generated.ok&&db.prepare('SELECT proposal FROM proposal_drafts WHERE project_id=1').get()?.proposal==='A focused proposal for the review project.')
 await eventually(()=>prepares().at(-1)?.settings.template==='A focused proposal for the review project.')
 await finish()
 const generatedEvents=await eventually(proposalEvents,list=>list.length===beforeGeneration+1,15000)
 check('exactly one unchanged proposal_result for generation',generatedEvents.length===beforeGeneration+1&&generatedEvents.at(-1).properties.provider==='gemini'&&generatedEvents.at(-1).properties.outcome==='success')
 const reuse=await ev('window.rased.quickApplyAssistant(1)')
 check('generated draft is reused',reuse.ok)
 await eventually(()=>ev('window.rased.getExtensionStatus()'),v=>v.lastJob?.phase==='opening')
 await finish()
 check('draft reuse emits no proposal_result',(await proposalEvents()).length===generatedEvents.length)
 check('standing generation succeeds with empty default template',(await ev('window.rased.getSettings()')).quickApply.template==='')
 await saveTemplate('Integration draft')
 writeFileSync(join(profile,'telemetry-fixture.json'),'{}')
 // Progress and cancellation use the operation ID published by main.
 await ev('window.rased.deleteProposalDraft(1)')
 writeFileSync(join(profile,'ai-fixture.json'),'{"delay":2000}')
 await ev("location.hash='#/project/1'")
 await eventually(()=>ev("!!document.querySelector('.quick-assistant-action')"))
 await clickQuick('.quick-assistant-action')
 const writing=await eventually(()=>ev('window.rased.getExtensionStatus()'),v=>v.assistant?.phase==='writing')
 check('writing progress and cancellation visible',await settles(()=>ev("document.querySelector('.quick-action').textContent.includes('Writing proposal')&&[...document.querySelectorAll('.quick-action button')].some(b=>b.textContent==='Cancel')")))
 check('generation reserves broker against template and duplicate Assistant actions',(await ev('window.rased.quickApplyProject(1)')).error==='busy'&&(await ev('window.rased.quickApplyAssistant(1)')).error==='busy')
 await ev("window.rased.cancelQuickAssistant('wrong-operation')")
 check('wrong cancellation identity cannot cancel the operation',(await ev('window.rased.getExtensionStatus()')).assistant?.operationId===writing.assistant.operationId)
 await ev(`window.rased.cancelQuickAssistant(${JSON.stringify(writing.assistant.operationId)})`)
 await eventually(()=>ev('window.rased.getExtensionStatus()'),v=>!v.assistant)
 await sleep(250)
 check('cancellation preserves absence of a draft',!db.prepare('SELECT proposal FROM proposal_drafts WHERE project_id=1').get())
 writeFileSync(join(profile,'ai-fixture.json'),'{}')
 await ev("window.rased.saveProposalDraft({projectId:1,proposal:'Editable draft',assumptions:[],questions:[]})")
 await ev("location.hash='#/proposal/1'")
 await eventually(()=>ev("!!document.querySelector('.proposal-editor')"))
 await ev("(()=>{const t=document.querySelector('.proposal-editor');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t,'Saved by the editor before Chrome');t.dispatchEvent(new Event('input',{bubbles:true}))})()")
 const beforeEditor=prepares().length
 await ev("[...document.querySelectorAll('.proposal-card button')].find(b=>b.textContent==='Prepare in Google Chrome with this proposal').click()")
 await eventually(()=>prepares().length>beforeEditor)
 check('editor saves exact displayed draft before direct activation',prepares().at(-1).settings.template==='Saved by the editor before Chrome'&&db.prepare('SELECT proposal FROM proposal_drafts WHERE project_id=1').get().proposal==='Saved by the editor before Chrome')
 await finish()
 // Dirty project notes still gate the direct actions and navigation.
 await ev("location.hash='#/project/1'")
 await eventually(()=>ev("!!document.querySelector('.detail-rail textarea.textarea')"))
 const originalNote=await ev("document.querySelector('.detail-rail textarea.textarea').value")
 await setNote('Unsaved protected note')
 await eventually(()=>ev("!!document.querySelector('.detail-rail .tag.uncertain')"))
 const beforeGuard=prepares().length
 await clickQuick('.quick-template-action')
 await eventually(()=>ev("!!document.querySelector('[role=alertdialog]')"))
 await ev("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))")
 await eventually(()=>ev("!document.querySelector('[role=alertdialog]')"))
 check('unsaved-note guard cancels preparation and retains edits',prepares().length===beforeGuard&&await ev("document.querySelector('.detail-rail textarea.textarea').value==='Unsaved protected note'"))
 await ev("location.hash='#/saved'")
 await eventually(()=>ev("!!document.querySelector('[role=alertdialog]')"))
 check('navigation remains blocked by unsaved notes',await ev("location.hash==='#/project/1'"))
 await ev("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))")
 await setNote(originalNote)
 await eventually(()=>ev("!document.querySelector('.detail-rail .tag.uncertain')"))
 const uiBefore=(await ev('window.rased.getSettings()')).ui,viewport=await persistentSession(ws)
 await viewport.call('Emulation.setDeviceMetricsOverride',{width:900,height:650,deviceScaleFactor:1,mobile:false})
 for(const lang of ['ar','en']){
   await ev(`window.rased.updateSettings({language:${JSON.stringify(lang)},ui:{...${JSON.stringify(uiBefore)},textScale:125}})`)
   await eventually(()=>ev(`document.documentElement.lang===${JSON.stringify(lang)}`))
   check(`both quick actions fit at 900px and 125% text in ${lang}`,await settles(()=>ev("(()=>{const bs=[...document.querySelectorAll('.quick-template-action,.quick-assistant-action')];return bs.length===2&&bs.every(b=>{const r=b.getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth})&&document.documentElement.scrollWidth<=innerWidth})()")))
   writeFileSync(join(profile,`${lang}-actions.png`),Buffer.from((await call(ws,'Page.captureScreenshot',{format:'png'})).data,'base64'))
 }
 await viewport.call('Emulation.clearDeviceMetricsOverride');viewport.close()
 await ev(`window.rased.updateSettings({ui:${JSON.stringify(uiBefore)}})`)
 await ev("location.hash='#/settings/quick'")
 await eventually(()=>ev("!!document.getElementById('quick-template-source')"))

 check('quick project action enters actual broker',(await ev('window.rased.quickApplyProject(1)')).ok)
 await eventually(()=>messages.some(m=>m.type==='prepare'))
 const request=messages.filter(m=>m.type==='prepare').at(-1)
 check('only the explicit project and settings snapshot are sent',request.source==='mostaql'&&request.externalId==='1'&&request.settings.template==='Integration draft'&&request.url==='https://mostaql.com/project/1')
 send({type:'result',requestId:request.requestId,phase:'ready',tabId:123,price:38,days:6})
 await eventually(()=>ev('window.rased.getExtensionStatus()'),v=>v.lastJob?.phase==='ready')
 check('result crosses broker, main, preload and UI status',(await ev('window.rased.getExtensionStatus()')).lastJob?.phase==='ready')
 await eventually(()=>ev("document.querySelector('.settings-content')?.textContent.includes('Draft ready')"))
 check('terminal job status is translated and offers no cancellation',await ev("!Array.from(document.querySelectorAll('.settings-content button')).some(b=>b.textContent.includes('Cancel preparation'))"))
 for(const [phase,category] of [['needs-input','needs_input'],['needs-login','login_required'],['draft-exists','draft_exists'],['expired','expired']]){
   const count=messages.filter(m=>m.type==='prepare').length
   await ev('window.rased.quickApplyProject(2)')
   await eventually(()=>messages.filter(m=>m.type==='prepare').length>count)
   const next=messages.filter(m=>m.type==='prepare').at(-1)
   send({type:'result',requestId:next.requestId,phase,error:'network-fixture'})
   await eventually(()=>ev('window.rased.getExtensionStatus()'),v=>v.lastJob?.phase===phase)
   writeFileSync(join(profile,'telemetry-fixture.json'),'{"flush":true}')
   await ev('window.rased.getAnalyticsStatus()')
   await eventually(async()=>{
     await ev('window.rased.getAnalyticsStatus()')
     const file=join(profile,'telemetry-fixture-sink/fixture-events.jsonl')
     return existsSync(file)&&readFileSync(file,'utf8').split('\n').filter(Boolean).map(JSON.parse).some(e=>e.name==='quick_apply_result'&&e.properties.error===category)
   },Boolean,15000)
   writeFileSync(join(profile,'telemetry-fixture.json'),'{}')
   check(phase+' reaches the built telemetry worker with phase-specific classification despite a raw error',readFileSync(join(profile,'telemetry-fixture-sink/fixture-events.jsonl'),'utf8').split('\n').filter(Boolean).map(JSON.parse).some(e=>e.name==='quick_apply_result'&&e.properties.error===category))
 }
 check('Khamsat quick action rejected by actual main IPC',!(await ev('window.rased.quickApplyProject(3)')).ok)
 await ev("window.rased.saveProposalDraft({projectId:3,proposal:'Khamsat seeded draft',assumptions:[],questions:[]})")
 await ev("window.rased.saveProposalDraft({projectId:4,proposal:'KAF seeded draft',assumptions:[],questions:[]})")
 const excludedBefore=prepares().length
 const excluded=await ev("Promise.all([window.rased.quickApplyAssistant(3),window.rased.quickApplyProject(3,'draft'),window.rased.quickApplyAssistant(4),window.rased.quickApplyProject(4,'draft')])")
 check('KAF and Khamsat reject Assistant and draft preparation with no broker message',excluded.every(r=>r.error==='unsupported-source')&&prepares().length===excludedBefore)
 let lastPair=pair
 for(const [browser,phase,id] of [['edge','ready','b'.repeat(32)],['brave','needs-input','c'.repeat(32)]]){
   await ev(`(()=>{const select=document.querySelector('.settings-content select');select.value='${browser}';select.dispatchEvent(new Event('change',{bubbles:true}))})()`)
   await eventually(()=>ev('window.rased.getSettings()'),v=>v.extensionBrowser===browser)
   const status=await ev('window.rased.getExtensionStatus()')
   check('Quick Apply settings save '+browser+' and show it needs pairing',status.browser===browser&&status.registered&&status.selectedId===null)
   const count=prepares().length
   check('Unpaired '+browser+' returns not-ready',(await ev('window.rased.quickApplyProject(2)')).error==='not-ready')
   const peer=await connectBridge()
   peer.send({type:'hello',clientId:id,token:null,version:status.extensionVersion,protocol:1,browser})
   await eventually(()=>peer.messages.some(m=>m.type==='unpaired'))
   peer.send({type:'pair-request'})
   const pending=await eventually(()=>ev('window.rased.getExtensionStatus()'),v=>v.pairing.length===1)
   lastPair=pending.pairing[0]
   const approval={action:'approve',id:lastPair.id,code:lastPair.code,label:browser}
   check('Paired the '+browser+' profile',(await ev(`window.rased.extensionAction(${JSON.stringify(approval)})`)).ok)
   await ev('(async()=>window.rased.updateSettings({quickApply:{...(await window.rased.getSettings()).quickApply,enabled:true}}))()')
   check('Quick Apply starts in '+browser,(await ev('window.rased.quickApplyProject(2)')).ok)
   const {requestId}=await eventually(()=>peer.messages.find(m=>m.type==='prepare'))
   check('Chrome receives no '+browser+' job',prepares().length===count)
   peer.send({type:'result',requestId,phase})
   await eventually(()=>ev('window.rased.getExtensionStatus()'),v=>v.lastJob?.requestId===requestId&&v.lastJob.phase===phase)
 }
 writeFileSync(join(profile,'telemetry-fixture.json'),'{"flush":true}')
 const browserEvents=await eventually(async()=>{
   await ev('window.rased.getAnalyticsStatus()')
   const file=join(profile,'telemetry-fixture-sink/fixture-events.jsonl')
   return readFileSync(file,'utf8').split('\n').filter(Boolean).map(JSON.parse).filter(e=>e.name==='feature_used'&&e.properties.feature.startsWith('quick_apply_'))
 },events=>events.length>=2,15000)
 check('browser jobs record only Edge/Brave feature and outcome once each',
   browserEvents.reduce((sum,e)=>sum+e.count,0)===2&&
   browserEvents.every(e=>Object.keys(e.properties).length===2&&e.properties.outcome===(e.properties.feature==='quick_apply_edge'?'success':'failed')))
 await ev(`window.rased.extensionAction(${JSON.stringify({action:'revoke',id:lastPair.id})})`)
 check('unpair disables Quick Apply without deleting template',!(await ev('window.rased.getSettings()')).quickApply.enabled)
 console.log(JSON.stringify({checks,profile}))
}finally{
 for(const socket of bridgeSockets)socket.destroy()
 try{await stopApp(child)}finally{
   db.close()
   for(const browser of ['chrome','edge','brave'])rmSync(join(nativeHostsDir,browser,'com.rased.quick_apply_integration.json'),{force:true})
 }
}
