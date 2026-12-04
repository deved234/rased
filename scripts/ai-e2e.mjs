import { createConnection } from 'node:net'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
// Real Electron, preload, React, Windows encryption and SQLite; synthetic API
// transport only, gated by testHarness's newly marked TEMP profile.
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHello, createProof } from '../src/main/extension/bridgeAuth.ts'
import { call, evaluate, eventually, newProfile, pageWs, parseArgs, settles, sleep, startApp, stopApp, electronPath } from './cdp-tools.mjs'

const profile = newProfile()
const port = 9377
const args = parseArgs(process.argv.slice(2))
const exe = args.exe ?? electronPath()
const app = args.app ?? (args.exe ? undefined : 'out/main/index.js')
const db = new DatabaseSync(join(profile, 'rased.db'))
const schema = readFileSync('src/storage/migrations.ts', 'utf8')
for (const match of schema.matchAll(/\/\* \d+ \*\/ `([\s\S]*?)`/g)) db.exec(match[1])
db.exec(`PRAGMA user_version=${[...schema.matchAll(/\/\* \d+ \*\/ `/g)].length};`)
db.exec("INSERT INTO projects(id,source,external_id,url,title,description_excerpt,first_seen_at,last_seen_at,discovery_kind,created_at,updated_at) VALUES(1,'mostaql','900001','https://mostaql.com/go/900001','Synthetic integration project','Synthetic test description','2020','2020','initial','2020','2020'),(4,'nafezly','900004','https://nafezly.com/project/900004','Synthetic Nafezly project','Stored Nafezly RSS description for integration','2020','2020','initial','2020','2020'),(5,'khamsat','900005','https://khamsat.com/community/requests/900005','Synthetic Khamsat request','Khamsat has no assistant','2020','2020','initial','2020','2020'); INSERT INTO project_details VALUES(1,'Synthetic full description','full','2020','ready',NULL);")
db.prepare("INSERT INTO settings(key,value) VALUES('app',?)").run(JSON.stringify({ khamsatEnabled: false, nafezlyEnabled: false }))
writeFileSync(join(profile, 'rss-fixture.xml'), '<?xml version="1.0"?><rss version="2.0"><channel><title>Test</title></channel></rss>')
let child, ws, bridgeSocket, passed = 0
const ev = expression => evaluate(ws, expression)
const wait = expression => eventually(() => ev(expression))
const check = (label, condition) => { assert.ok(condition, label); passed++; console.log('PASS ' + label) }
const nav = async hash => { await ev(`location.hash=${JSON.stringify(hash)}`); await sleep(200) }
const traces = () => existsSync(join(profile, 'test-trace.jsonl')) ? readFileSync(join(profile, 'test-trace.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(s => JSON.parse(s)) : []
const click = async (pattern, selector = 'button') => {
  await ev(`(()=>{const b=[...document.querySelectorAll(${JSON.stringify(selector)})].find(e=>new RegExp(${JSON.stringify(pattern)}).test(e.textContent));if(!b||b.disabled)throw Error('Missing/disabled button');b.click()})()`)
  await sleep(150)
}
const select = async (selector, value) => { await ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('change',{bubbles:true}))})()`); await sleep(150) }
const fill = async (selector, value) => {
  await ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.focus();e.setSelectionRange(0,e.value.length)})()`)
  await call(ws, 'Input.insertText', { text: value }); await sleep(150)
}
async function launch() {
  child = startApp({ exe, app, profile, port })
  ws = await pageWs(port)
  try {
    // The ready splash auto-enters after 800 ms, so a fast start can already show
    // the workspace before CDP attaches. Accept either state, then click if present.
    await wait('document.querySelector(".splash")?.dataset.phase==="ready" || !!document.querySelector(".app")')
    await ev('document.querySelector(".splash-enter")?.click()')
    await wait('!!document.querySelector(".app")')
  } catch (error) {
    // CI has no interactive console: expose the renderer state and recorded OS
    // boundaries that explain why the workspace never mounted.
    console.error('Launch failure state:', await ev('JSON.stringify({hash:location.hash,phase:document.querySelector(".splash")?.dataset.phase,dir:document.documentElement.dir,text:document.body.innerText.slice(0,1500)})').catch(e => 'No renderer: ' + e.message))
    console.error('Launch trace tail:', traces().slice(-6).map(t => JSON.stringify(t)).join('\n') || '(empty)')
    throw error
  }
}
const providers = [['gemini', 'gemini-2.5-flash'], ['openai', 'gpt-4.1-mini'], ['anthropic', 'claude-sonnet-4-5']]
try {
  await launch()
  check('startup performs no AI requests', !traces().some(t => t.kind === 'ai-request'))
  for (const [provider, model] of providers) {
    await nav('#/settings/ai'); await wait('!!document.querySelector("#setup-provider") && !document.querySelector("#setup-provider").disabled')
    await select('#setup-provider', provider)
    await fill('#ai-key', 'fake-integration-' + provider + '-key')
    await click('حفظ المفتاح', '.proposal-settings button')
    await wait(`window.rased.getAiSetup().then(s=>s.providers.${provider}.keyReadable)`)
    const path = join(profile, 'ai-keys', provider + '.enc')
    check(provider + ' key is Windows encrypted and absent from SQLite', existsSync(path) && !readFileSync(path).includes('fake-integration-' + provider + '-key') && !readFileSync(join(profile, 'rased.db')).includes('fake-integration-' + provider + '-key'))
    await click('تحديث الموديلات', '.ai-picker button')
    await wait(`!!document.querySelector('#ai-model option[value="${model}"]')`)
    await select('#ai-model', model)
    const dirty = await ev('[...document.querySelectorAll(".proposal-settings button")].find(b=>b.textContent.includes("حفظ إعدادات المساعد"))?.disabled===false')
    if (dirty) await click('حفظ إعدادات المساعد', '.proposal-settings button')
    check(provider + ' default and catalog cross typed IPC', (await ev('window.rased.getAiSetup()')).settings.modelByProvider[provider] === model)
    await ev('window.confirm=()=>true') // only the explicit test-cost dialog
    await click('اختبار التوليد', '.proposal-settings button')
    await wait(`window.rased.getAiSetup().then(s=>s.providers.${provider}.verification?.model===${JSON.stringify(model)})`)
    check(provider + ' test uses synthetic data without a draft', traces().filter(t => t.kind === 'ai-request' && t.data.provider === provider && t.data.method === 'POST').at(-1)?.data.synthetic && !db.prepare('SELECT proposal FROM proposal_drafts WHERE project_id=1').get())
    await nav('#/proposal/1'); await wait('!!document.querySelector(".proposal-fields")')
    check(provider + ' preview names the recipient/model', await settles(() => ev(`document.querySelector('.proposal-page').textContent.includes(${JSON.stringify(model)})`)))
    await ev('document.querySelector(".proposal-consent input").click()')
    await click('توليد المسودة', '.proposal-card button'); await wait('!!document.querySelector(".proposal-editor")')
    check(provider + ' generation saves actual provider provenance', db.prepare('SELECT provider,model FROM proposal_drafts WHERE project_id=1').get().provider === provider)
    check(provider + ' consumed consent cannot trigger a second paid call', await settles(() => ev('!document.querySelector(".proposal-consent input").checked')))
    await ev('window.rased.deleteProposalDraft(1)')
  }
  await nav('#/proposal/1'); await wait('!!document.querySelector(".proposal-fields")')
  const profileSet = (await ev('window.rased.getProfileSet()')).set
  const extraProfile = {...profileSet.profiles[0],id:'e'.repeat(32),name:'Temporary manual profile',quickTemplate:'EXCLUDE_FROM_AI',skills:'Manual profile facts'}
  profileSet.profiles.push(extraProfile)
  check('multiple profiles save through typed preload',(await ev(`window.rased.saveProfileSet(${JSON.stringify(profileSet)})`)).ok)
  await nav('#/settings/ai');await nav('#/proposal/1');await wait('!!document.querySelector(".proposal-fields")')
  await ev('document.querySelector(".proposal-consent input").click()')
  await select('#proposal-profile',extraProfile.id)
  await wait('!!document.querySelector(".proposal-fields")')
  check('profile selector refreshes facts and clears per-request approval',await settles(() => ev('!document.querySelector(".proposal-consent input").checked && document.querySelector(".profile-preview").textContent.includes("Manual profile facts")')))
  check('preload rejects invalid profile IDs',(await ev('window.rased.generateProposal(1,"","a".repeat(64),undefined,"bad-id")')).error==='bad-request')
  await select('#proposal-profile',profileSet.defaultId);await wait('!!document.querySelector(".proposal-fields")')
  const oldPreview = await ev('window.rased.getProposalPreview(1,"")')
  const count = traces().filter(t => t.kind === 'ai-request').length
  const mismatch = await ev(`window.rased.generateProposal(1,"",${JSON.stringify(oldPreview.fingerprint)},{provider:"openai",model:"gpt-4.1-mini"})`)
  check('changing target rejects stale consent without an API call', mismatch.error === 'preview-changed' && traces().filter(t => t.kind === 'ai-request').length === count)
  await ev('document.querySelector(".proposal-consent input").click()')
  await select('#ai-provider', 'openai')
  check('UI target change invalidates the preview and consent', await settles(() => ev('!document.querySelector(".proposal-fields") && !document.querySelector(".proposal-consent input").checked && document.querySelector(".proposal-consent input").disabled')))
  await click('تحديث المعاينة', '.proposal-card button'); await wait('!!document.querySelector(".proposal-fields")')
  check('temporary selection keeps the saved provider', (await ev('window.rased.getAiSetup()')).settings.activeProvider === 'anthropic')
  writeFileSync(join(profile, 'ai-fixture.json'), JSON.stringify({ delay: 2000 }))
  await ev('window.__aiPending=window.rased.getProposalPreview(1,"",{provider:"openai",model:"gpt-4.1-mini"}).then(p=>window.rased.generateProposal(1,"",p.fingerprint,{provider:"openai",model:"gpt-4.1-mini"}));true')
  await sleep(200)
  check('real main rejects concurrent generation tests', (await ev('window.rased.testAiModel({provider:"anthropic",model:"claude-sonnet-4-5"})')).error === 'busy')
  await ev('window.rased.cancelProposal()')
  check('real main cancellation saves no late draft', (await ev('window.__aiPending')).error === 'cancelled' && !db.prepare('SELECT proposal FROM proposal_drafts WHERE project_id=1').get())
  writeFileSync(join(profile, 'ai-fixture.json'), JSON.stringify({ status: 429 }))
  const rate = await ev('window.rased.testAiModel({provider:"openai",model:"gpt-4.1-mini"})')
  check('rate limit returns a typed error through preload', rate.error === 'rate-limited')
  writeFileSync(join(profile, 'ai-fixture.json'), '{}')

  check('standing consent defaults off in actual main', !(await ev('window.rased.getAiSetup()')).quickConsent)
  check('standing grant names the active provider and model', (await ev('window.rased.setQuickConsent(true,{provider:"anthropic",model:"claude-sonnet-4-5"})')).ok)
  check('missing extension prevents a paid standing request', (await ev('window.rased.quickApplyAssistant(1)')).error==='not-ready')
  if (process.platform === 'win32') {
    // Quick Apply and its named-pipe bridge are Windows-only in this release.
    check('test extension files prepared', (await ev('window.rased.extensionAction({action:"prepare"})')).ok)
    const root=join(profile,'chrome-link'),token=readFileSync(join(root,'bridge-token'),'utf8'),pipe='\\\\.\\pipe\\rased-extension-'+createHash('sha256').update(root).digest('hex').slice(0,24)
    const messages=[];let buffer=Buffer.alloc(0)
    bridgeSocket=createConnection(pipe)
    bridgeSocket.on('error',()=>undefined)
    bridgeSocket.on('data',chunk=>{buffer=Buffer.concat([buffer,chunk]);while(buffer.length>=4&&buffer.length>=buffer.readUInt32LE(0)+4){const n=buffer.readUInt32LE(0);messages.push(JSON.parse(buffer.subarray(4,4+n)));buffer=buffer.subarray(4+n)}})
    const send=value=>{const b=Buffer.from(JSON.stringify(value)),h=Buffer.alloc(4);h.writeUInt32LE(b.length);bridgeSocket.write(Buffer.concat([h,b]))}
    await new Promise(resolve=>bridgeSocket.once('connect',resolve))
    const bridgeHello=createHello()
    send(bridgeHello)
    const challenge=await eventually(()=>messages.find(m=>m.type==='bridge-challenge'))
    const proof=createProof(token,bridgeHello.nonce,challenge)
    assert.ok(proof,'Broker challenge must authenticate')
    send(proof)
    await eventually(()=>messages.some(m=>m.type==='bridge-ready'))
    send({type:'hello',clientId:'d'.repeat(32),token:null,version:'0.1.0',protocol:1});await eventually(()=>messages.some(m=>m.type==='unpaired'));send({type:'pair-request'})
    const pending=await eventually(()=>ev('window.rased.getExtensionStatus()'),v=>v.pairing.length===1),pair=pending.pairing[0]
    check('AI test profile paired', (await ev(`window.rased.extensionAction(${JSON.stringify({action:'approve',id:pair.id,code:pair.code,label:'Synthetic AI profile'})})`)).ok)
    await ev('(async()=>{const {set}=await window.rased.getProfileSet();set.profiles.find(p=>p.id===set.defaultId).quickTemplate="Synthetic template";return window.rased.saveProfileSet(set)})()')
    await ev('window.rased.updateSettings({quickApply:{enabled:true,template:"Synthetic template",budgetPositionPercent:50,extraDays:1}})')
    const beforeStanding=traces().filter(t=>t.kind==='ai-request').length
    check('standing generation and handoff complete in main', (await ev('window.rased.quickApplyAssistant(1)')).ok)
    await eventually(()=>messages.some(m=>m.type==='prepare'))
    check('standing uses exactly one request and saves its generated draft', traces().filter(t=>t.kind==='ai-request').length===beforeStanding+1&&db.prepare('SELECT proposal FROM proposal_drafts WHERE project_id=1').get()?.proposal==='A focused proposal for the review project.')
    await ev('window.rased.extensionAction({action:"cancel"})');await ev('window.rased.deleteProposalDraft(1)')
    for(const mutation of ['revoke','model','provider','key']){
      await ev('window.rased.setQuickConsent(true,{provider:"anthropic",model:"claude-sonnet-4-5"})')
      writeFileSync(join(profile,'ai-fixture.json'),'{"delay":2000}')
      await ev('window.__standing=window.rased.quickApplyAssistant(1);true')
      await eventually(()=>ev('window.rased.getExtensionStatus()'),v=>v.assistant?.phase==='writing')
      if(mutation==='revoke')await ev('window.rased.setQuickConsent(false)')
      if(mutation==='model'||mutation==='provider'){
        const previous=(await ev('window.rased.getAiSetup()')).settings
        const next=mutation==='provider'?{...previous,activeProvider:'gemini'}:{...previous,modelByProvider:{...previous.modelByProvider,anthropic:'other-model'}}
        await ev(`window.rased.saveAiSettings(${JSON.stringify(next)})`)
        await ev(`window.rased.saveAiSettings(${JSON.stringify(previous)})`)
      }
      if(mutation==='key')await ev('window.rased.saveAiKey("anthropic","fake-integration-anthropic-key-rotated")')
      check(mutation+' invalidates consent and cancels generation without a late draft', (await ev('window.__standing')).error==='cancelled'&&!(await ev('window.rased.getAiSetup()')).quickConsent&&!db.prepare('SELECT proposal FROM proposal_drafts WHERE project_id=1').get())
    }
    writeFileSync(join(profile,'ai-fixture.json'),'{}')
    bridgeSocket.destroy();bridgeSocket=null
  }
  // The key rotation above intentionally invalidated the revision-bound catalog; restore the original key and refresh the catalog.
  await ev('window.rased.saveAiKey("anthropic","fake-integration-anthropic-key")')
  check('Claude catalog refreshes after intentional key rotation', (await ev('window.rased.listAiModels("anthropic")')).ok)

  const nafezlyPreview = await ev("window.rased.getProposalPreview(4,'')")
  check('Nafezly preview uses the stored text with declared provenance', nafezlyPreview?.source === 'nafezly' && nafezlyPreview.provenance === 'excerpt' && nafezlyPreview.description.includes('Stored Nafezly RSS description') && nafezlyPreview.category === null)
  const fetchCountBefore = traces().filter(t => t.kind === 'fetch').length
  const nafezlyGeneration = await ev(`window.rased.generateProposal(4,'',${JSON.stringify(nafezlyPreview.fingerprint)})`)
  check('Nafezly generation uses the synthetic provider without a project fetch', nafezlyGeneration.ok && db.prepare('SELECT provider FROM proposal_drafts WHERE project_id=4').get()?.provider === 'anthropic' && traces().filter(t => t.kind === 'fetch').length === fetchCountBefore)
  check('Khamsat preview IPC rejects its source', (await ev("window.rased.getProposalPreview(5,'')")) === null)
  await nav('#/project/5'); await wait('!!document.querySelector(".detail-rail")')
  check('Khamsat detail has no Assistant or Quick Apply buttons', await ev("![...document.querySelectorAll('.detail-rail button')].some(b=>/مساعد العروض|Proposal Assistant/.test(b.textContent)) && !document.querySelector('.quick-template-action') && !document.querySelector('.quick-assistant-action')"))

  await nav('#/settings/ai'); await wait('!!document.querySelector("#ai-key")')
  mkdirSync('.local/qa/screenshots/ai-providers', { recursive: true })
  writeFileSync('.local/qa/screenshots/ai-providers/ar-settings.png', Buffer.from((await call(ws, 'Page.captureScreenshot', { format: 'png' })).data, 'base64'))
  await ev('window.rased.updateSettings({language:"en"})'); await wait('document.documentElement.dir==="ltr" && !!document.querySelector("#ai-key")')
  writeFileSync('.local/qa/screenshots/ai-providers/en-settings.png', Buffer.from((await call(ws, 'Page.captureScreenshot', { format: 'png' })).data, 'base64'))
  check('English settings show all providers and model controls', await settles(() => ev('document.querySelectorAll("#setup-provider option").length===3 && document.querySelector(".proposal-settings").textContent.includes("Test generation")')))
  await ev('window.rased.confirmClose(true)').catch(() => {})
  await eventually(() => child.exitCode !== null, Boolean, 5000)
  child = null
  // Convert fake Gemini key to the former on-disk format using encrypted bytes
  // only: the next launch must exercise actual DPAPI migration, not a mock.
  const newPath = join(profile, 'ai-keys', 'gemini.enc')
  writeFileSync(join(profile, 'gemini-key.enc'), Buffer.from(JSON.parse(readFileSync(newPath, 'utf8')).encrypted, 'base64'))
  unlinkSync(newPath)
  await launch()
  const setup = await ev('window.rased.getAiSetup()')
  console.log('Restart status:', JSON.stringify({ provider: setup.settings.activeProvider, keys: Object.fromEntries(providers.map(([provider]) => [provider, { saved: setup.providers[provider].hasKey, readable: setup.providers[provider].keyReadable }])) }))
  check('defaults and independent keys survive restart', setup.settings.activeProvider === 'anthropic' && providers.every(([provider]) => setup.providers[provider].keyReadable))
  check('actual encrypted legacy Gemini key migrates and removes the old file', existsSync(newPath) && !existsSync(join(profile, 'gemini-key.enc')))
  check('Claude catalog remains local across restart', setup.providers.anthropic.catalog?.models[0]?.id === 'claude-sonnet-4-5')
  const deleted = await ev('window.rased.deleteAiKey("openai")')
  check('deleting one key preserves other providers', deleted.ok && !(await ev('window.rased.getAiSetup()')).providers.openai.hasKey && (await ev('window.rased.getAiSetup()')).providers.anthropic.hasKey)
  await stopApp(child); child = null
  await launch()
  const afterCrash = await ev('window.rased.getAiSetup()')
  check('keys survive forced restart after initial Chromium state was persisted', afterCrash.providers.gemini.keyReadable && afterCrash.providers.anthropic.keyReadable && !afterCrash.providers.openai.hasKey)
  await nav('#/settings/legal'); await wait('!!document.querySelector(".legal-page")')
  check('legal text names all API providers', await settles(() => ev('document.querySelector(".legal-page").textContent.includes("OpenAI") && document.querySelector(".legal-page").textContent.includes("Anthropic")')))
  console.log(`\n${passed} AI integration checks passed. Network simulated; no live provider authentication claimed. Profile: ${profile}`)
} finally {
  bridgeSocket?.destroy(); db.close(); if (child) await stopApp(child)
  const key='HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\com.rased.quick_apply_integration'
  const entry=spawnSync('reg.exe',['query',key,'/ve'],{encoding:'utf8',windowsHide:true})
  if(entry.stdout?.includes(join(profile,'chrome-link','bridge','native-host.json')))spawnSync('reg.exe',['delete',key,'/f'],{windowsHide:true})
}
