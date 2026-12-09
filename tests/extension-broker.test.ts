import {afterEach,beforeEach,it,expect,vi} from 'vitest'
import {createHash} from 'node:crypto'
import {createConnection,type Socket} from 'node:net'
import {existsSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {openDatabase,type Db} from '../src/storage/db.js'
import {applyMigrations} from '../src/storage/migrations.js'
import {ExtensionBroker} from '../src/main/extension/broker.js'
import {createHello,createProof} from '../src/main/extension/bridgeAuth.js'
import {FrameReader,encodeFrame} from '../src/main/extension/framing.js'
import {defaultSettings as appDefaults,type AppSettings} from '../src/shared/types.js'
import {EXTENSION_VERSION,PROTOCOL_VERSION,MAX_FRAME} from '../src/shared/extension/protocol.js'
import {saveProposalDraft} from '../src/storage/proposalDrafts.js'
import {QUICK_TEXT_MAX} from '../src/shared/quickApply.js'
import {QuickAssistant} from '../src/main/extension/quickAssistant.js'
import type {AiService} from '../src/main/ai/service.js'
import {clearQuickConsent} from '../src/storage/quickConsent.js'
import {getSettingRaw,setSettingRaw} from '../src/storage/repositories.js'
import {saveProfileSet} from '../src/main/proposals.js'
import {emptyProposalProfile} from '../src/shared/proposals.js'
import {quickApplyTelemetryError} from '../src/shared/telemetry.js'
import type {ExtensionBrowser} from '../src/shared/extension/browsers.js'
const roots:string[]=[],dbs:Db[]=[],brokers:ExtensionBroker[]=[],assistants:QuickAssistant[]=[],testSockets:Socket[]=[]
const defaultSettings=():AppSettings=>({...appDefaults(),extensionBrowser:'chrome'})
const tempRoot=(prefix:string)=>{const root=mkdtempSync(join(process.platform==='win32'?tmpdir():'/tmp',prefix));roots.push(root);return root}
const tempDb=(root:string)=>{const db=openDatabase(join(root,'db'));dbs.push(db);return db}
beforeEach(()=>{if(process.platform==='linux')vi.stubEnv('XDG_RUNTIME_DIR','')})
afterEach(()=>{vi.unstubAllEnvs();for(const a of assistants.splice(0))a.dispose();for(const b of brokers.splice(0))b.dispose();for(const s of testSockets.splice(0))s.destroy();for(const d of dbs.splice(0))if(d.isOpen)d.close();for(const r of roots.splice(0))rmSync(r,{recursive:true,force:true,maxRetries:10,retryDelay:200})})
const wait=async(fn:()=>boolean)=>{for(let i=0;i<80;i++){if(fn())return;await new Promise(r=>setTimeout(r,25))}throw Error('condition-timeout')}
const openPeer=async(broker:ExtensionBroker)=>{
  const socket=createConnection(broker.setup.pipe),messages:Record<string,unknown>[]=[]
  testSockets.push(socket)
  const reader=new FrameReader(v=>messages.push(v as Record<string,unknown>))
  socket.on('data',b=>reader.push(b))
  socket.on('error',()=>undefined)
  await new Promise<void>((resolve,reject)=>{socket.once('connect',resolve);socket.once('error',reject)})
  return {socket,messages,send:(message:unknown)=>socket.write(encodeFrame(message))}
}
const challengePeer=async(peer:Awaited<ReturnType<typeof openPeer>>,token:string)=>{
  const hello=createHello()
  peer.send(hello)
  await wait(()=>peer.messages.some(m=>m.type==='bridge-challenge'))
  const proof=createProof(token,hello.nonce,peer.messages.find(m=>m.type==='bridge-challenge'))
  if(!proof)throw Error('test-broker-challenge-failed')
  return proof
}
const authenticate=async(peer:Awaited<ReturnType<typeof openPeer>>,token:string)=>{
  peer.send(await challengePeer(peer,token))
  await wait(()=>peer.messages.some(m=>m.type==='bridge-ready'))
}
const connect=async(broker:ExtensionBroker,token:string,id:string,sockets:Socket[],browser?:ExtensionBrowser)=>{
  const peer=await openPeer(broker),{socket,messages}=peer
  sockets.push(socket)
  await authenticate(peer,token)
  socket.write(encodeFrame({type:'hello',clientId:id,token:null,version:EXTENSION_VERSION,protocol:PROTOCOL_VERSION,browser}));await wait(()=>messages.some(m=>m.type==='unpaired'))
  socket.write(encodeFrame({type:'pair-request'}));await wait(()=>broker.status().pairing.some(p=>p.id===id))
  const code=broker.status().pairing.find(p=>p.id===id)!.code;expect(broker.approve(id,code,id.slice(0,3))).toBe(true);return {socket,messages}
}
it('remembers authenticated extension hello messages and updates the paired version after reload',async()=>{
  const root=tempRoot('rased-broker-seen-'),db=tempDb(root)
  const id='a'.repeat(32),pairToken='b'.repeat(64),previousVersion='0.0.1'
  const hash=createHash('sha256').update(pairToken).digest('hex')
  setSettingRaw(db,'extension-pairing',JSON.stringify({clients:[{id,label:'Chrome',hash,version:previousVersion}],selected:id}))
  const changed=vi.fn()
  const broker=new ExtensionBroker(db,join(root,'link'),root,defaultSettings,changed,async()=>undefined,'com.rased.quick_apply_unit')
  brokers.push(broker)
  await broker.start()
  const hello={type:'hello',clientId:id,token:null,version:EXTENSION_VERSION,protocol:PROTOCOL_VERSION}
  const peer=()=>openPeer(broker)
  const rejected=await peer()
  rejected.send(hello)
  await wait(()=>rejected.socket.destroyed)
  expect(broker.status().extensionSeen).toBe(false)

  const incompatible=await peer()
  await authenticate(incompatible,broker.setup.token)
  expect(broker.status().extensionSeen).toBe(false)
  incompatible.send({...hello,protocol:PROTOCOL_VERSION+1})
  await wait(()=>incompatible.socket.destroyed)
  expect(broker.status().extensionSeen).toBe(false)

  const unpaired=await peer()
  await authenticate(unpaired,broker.setup.token)
  changed.mockClear()
  unpaired.send(hello)
  await wait(()=>unpaired.messages.some(m=>m.type==='unpaired'))
  expect(changed).toHaveBeenCalled()
  expect(broker.status()).toMatchObject({extensionSeen:true,pairing:[],selectedId:id,clients:[{browser:'chrome',connected:false,version:previousVersion,outdated:true}]})
  changed.mockClear()
  unpaired.socket.destroy()
  await wait(()=>changed.mock.calls.length>0)
  expect(broker.status().extensionSeen).toBe(true)

  const reloaded=await peer()
  await authenticate(reloaded,broker.setup.token)
  reloaded.send({...hello,token:pairToken})
  await wait(()=>reloaded.messages.some(m=>m.type==='connected'))
  expect(broker.status().clients[0]).toMatchObject({connected:true,version:EXTENSION_VERSION,outdated:false})
  expect(JSON.parse(getSettingRaw(db,'extension-pairing')!).clients[0].version).toBe(EXTENSION_VERSION)
})
it('keeps the selected pairing and delivery isolated by browser',async()=>{
  const root=tempRoot('rased-broker-browser-'),db=tempDb(root),settings=defaultSettings()
  settings.extensionBrowser='chrome'
  settings.quickApply={enabled:true,template:'Fixture draft',budgetPositionPercent:50,extraDays:1}
  const launch=vi.fn(async()=>undefined)
  const broker=new ExtensionBroker(db,join(root,'link'),root,()=>settings,()=>undefined,launch,'com.rased.quick_apply_unit')
  brokers.push(broker)
  await broker.start();broker.setup.installed=true;for(const state of Object.values(broker.setup.registration))state.registered=true
  const chromeId='a'.repeat(32),edgeId='b'.repeat(32)
  const chrome=await connect(broker,broker.setup.token,chromeId,[],'chrome')
  db.exec("INSERT INTO projects(id,source,external_id,url,title,first_seen_at,last_seen_at,discovery_kind,created_at,updated_at) VALUES(1,'mostaql','1','https://mostaql.com/project/1','Fixture','now','now','initial','now','now')")
  const chromeTicket=new URL(broker.ticket(1)!).searchParams.get('ticket')!

  settings.extensionBrowser='edge'
  expect(broker.status()).toMatchObject({browser:'edge',selectedId:null,clients:[],extensionSeen:false})
  expect(broker.select(chromeId)).toBe(false)
  expect(await broker.quick(1)).toEqual({ok:false,error:'not-ready'})
  expect(await broker.activate(chromeTicket)).toEqual({ok:false,error:'not-ready'})
  expect(launch).not.toHaveBeenCalled()

  const edge=await connect(broker,broker.setup.token,edgeId,[],'edge')
  expect(broker.status()).toMatchObject({browser:'edge',selectedId:edgeId,clients:[{id:edgeId,browser:'edge',selected:true}]})
  expect(await broker.quick(1)).toEqual({ok:true})
  await wait(()=>edge.messages.some(m=>m.type==='prepare'))
  expect(chrome.messages.some(m=>m.type==='prepare')).toBe(false)
  expect(broker.status().lastJob).toMatchObject({browser:'edge',delivered:true,phase:'opening'})
  broker.cancel()
  settings.extensionBrowser='chrome'
  expect(broker.status()).toMatchObject({browser:'chrome',selectedId:chromeId})
  // Automatic follows the browser the extension last connected from, not the first installed one.
  settings.extensionBrowser='auto'
  expect(broker.status()).toMatchObject({browser:'edge',selectedId:edgeId})
})
it('lets a legacy paired extension fill fixed and Nafezly projects and blocks a recurring job before sending',async()=>{
  const root=tempRoot('rased-broker-outdated-'),db=tempDb(root),settings=defaultSettings()
  settings.extensionBrowser='chrome'
  settings.quickApply={enabled:true,template:'Fixture draft',budgetPositionPercent:50,extraDays:1}
  const id='a'.repeat(32),pairToken='b'.repeat(64),version='0.1.0'
  const hash=createHash('sha256').update(pairToken).digest('hex')
  setSettingRaw(db,'extension-pairing',JSON.stringify({clients:[{id,label:'Legacy',hash,version:EXTENSION_VERSION}],selected:id}))
  const broker=new ExtensionBroker(db,join(root,'link'),root,()=>settings,()=>undefined,async()=>undefined,'com.rased.quick_apply_unit')
  brokers.push(broker)
  await broker.start();broker.setup.installed=true;broker.setup.registration.chrome.registered=true
  const insert=db.prepare(`INSERT INTO projects(id,source,external_id,url,title,project_type,first_seen_at,last_seen_at,discovery_kind,created_at,updated_at)
    VALUES(?,?,?,?,?,?,'now','now','initial','now','now')`)
  insert.run(1,'mostaql','1','https://mostaql.com/project/1','Fixed','fixed')
  insert.run(2,'mostaql','2','https://mostaql.com/project/2','Recurring','recurring')
  insert.run(3,'nafezly','3','https://nafezly.com/project/3','Nafezly',null)

  // The last known version was current, so the broker waits for this profile.
  expect(await broker.quick(2)).toEqual({ok:true})
  expect(broker.status().lastJob?.phase).toBe('waiting-client')
  const peer=await openPeer(broker)
  await authenticate(peer,broker.setup.token)
  peer.send({type:'hello',clientId:id,token:pairToken,version,protocol:PROTOCOL_VERSION,browser:'unknown'})
  await wait(()=>peer.messages.some(m=>m.type==='connected'))
  expect(broker.status()).toMatchObject({selectedId:id,clients:[{id,browser:'chrome',version,outdated:true,connected:true}]})
  expect(broker.status().lastJob).toMatchObject({phase:'failed',error:'extension-outdated',delivered:false})
  expect(await broker.quick(2)).toEqual({ok:false,error:'extension-outdated'})
  const ticket=new URL(broker.ticket(2)!).searchParams.get('ticket')!
  expect(await broker.activate(ticket)).toEqual({ok:false,error:'extension-outdated'})
  expect(quickApplyTelemetryError('failed','extension-outdated')).toBe('other')
  expect(peer.messages.map(m=>m.type)).toEqual(['bridge-challenge','bridge-ready','connected'])
  for (const [id,source,count] of [[1,'mostaql',1],[3,'nafezly',2]] as const) {
    expect(await broker.quick(id)).toEqual({ok:true})
    await wait(()=>peer.messages.filter(m=>m.type==='prepare').length===count)
    expect(peer.messages.filter(m=>m.type==='prepare').at(-1)?.source).toBe(source)
    broker.cancel()
  }
})
it('disconnects a client sending the legacy transport token frame',async()=>{
  const root=tempRoot('rased-broker-legacy-'),db=tempDb(root)
  const broker=new ExtensionBroker(db,join(root,'link'),root,defaultSettings,()=>undefined,async()=>undefined,'com.rased.quick_apply_unit')
  brokers.push(broker)
  await broker.start()
  const peer=await openPeer(broker)
  peer.send({type:'bridge-auth',token:broker.setup.token})
  await wait(()=>peer.socket.destroyed)
  expect(peer.messages).toEqual([])
})
it.skipIf(process.platform==='win32')('reclaims stale sockets, rejects live or non-socket paths, and keeps the private directory on dispose',async()=>{
  const root=tempRoot('rased-broker-socket-'),db=tempDb(root)
  const createBroker=()=>{
    const broker=new ExtensionBroker(db,join(root,'link'),root,defaultSettings,()=>undefined,async()=>undefined,'com.rased.quick_apply_unit',join(root,'chrome'))
    brokers.push(broker)
    return broker
  }
  const broker=createBroker(),path=broker.setup.pipe,dir=dirname(path)
  mkdirSync(dir,{recursive:true,mode:0o700})
  try{
    writeFileSync(path,'foreign file')
    await expect(broker.start()).rejects.toThrow('unsafe-socket-path')
    expect(readFileSync(path,'utf8')).toBe('foreign file')
    rmSync(path)

    const stale=spawnSync(process.execPath,['-e','require("node:net").createServer().listen(process.argv[1],()=>process.exit(0))',path],{timeout:3000})
    expect(stale.status).toBe(0)
    expect(lstatSync(path).isSocket()).toBe(true)
    await broker.start()
    expect(lstatSync(path).mode&0o777).toBe(0o600)
    expect(lstatSync(dir).mode&0o777).toBe(0o700)
    const other=createBroker()
    await expect(other.start()).rejects.toThrow('bridge-already-running')
    other.dispose()
    expect(lstatSync(path).isSocket()).toBe(true)
    broker.dispose()
    expect(existsSync(path)).toBe(false)
    expect(lstatSync(dir).mode&0o777).toBe(0o700)
    const restarted=createBroker()
    await restarted.start()
    expect(lstatSync(path).isSocket()).toBe(true)
    restarted.dispose()
  }finally{
    broker.dispose()
    rmSync(path,{force:true})
  }
})
it('default profile supplies quick preparation; empty templates reject notifications without launching and permit drafts',async()=>{
  const root=tempRoot('rased-broker-profiles-'),db=tempDb(root),sockets:Socket[]=[]
  let settings=defaultSettings()
  settings.quickApply={enabled:true,template:'',budgetPositionPercent:50,extraDays:1}
  setSettingRaw(db,'app',JSON.stringify(settings))
  const set={version:1 as const,defaultId:'0'.repeat(32),profiles:[
    {...emptyProposalProfile(),id:'0'.repeat(32),name:'First',quickTemplate:'First template'},
    {...emptyProposalProfile(),id:'b'.repeat(32),name:'Second',quickTemplate:'Second template'}
  ]}
  const publish=(next:typeof settings)=>{settings=next}
  saveProfileSet(db,set,publish)
  const launch=vi.fn(async()=>undefined)
  const broker=new ExtensionBroker(db,join(root,'link'),root,()=>settings,()=>undefined,launch,'com.rased.quick_apply_unit');brokers.push(broker)
  try{
    await broker.start();broker.setup.installed=true;for(const state of Object.values(broker.setup.registration))state.registered=true
    const peer=await connect(broker,broker.setup.token,'a'.repeat(32),sockets)
    db.prepare("INSERT INTO projects(id,source,external_id,url,title,first_seen_at,last_seen_at,discovery_kind,created_at,updated_at) VALUES(1,'mostaql','1','https://mostaql.com/project/1','Fixture','now','now','initial','now','now')").run()
    saveProfileSet(db,{...set,defaultId:'b'.repeat(32)},publish)
    expect(await broker.quick(1)).toEqual({ok:true})
    await wait(()=>peer.messages.some(m=>m.type==='prepare'))
    expect((peer.messages.find(m=>m.type==='prepare')!.settings as {template:string}).template).toBe('Second template')
    broker.cancel()
    saveProfileSet(db,{...set,defaultId:'b'.repeat(32),profiles:set.profiles.map(p=>({...p,quickTemplate:''}))},publish)
    const before=peer.messages.filter(m=>m.type==='prepare').length
    const ticket=new URL(broker.ticket(1)!).searchParams.get('ticket')!
    expect(await broker.activate(ticket)).toEqual({ok:false,error:'text-empty'})
    expect(await broker.quick(1)).toEqual({ok:false,error:'text-empty'})
    expect(launch).not.toHaveBeenCalled()
    expect(peer.messages.filter(m=>m.type==='prepare')).toHaveLength(before)
    const ai={standingPreflight:vi.fn(),generateStanding:vi.fn()}
    const assistant=new QuickAssistant(db,ai as unknown as AiService,broker,()=>true,()=>undefined);assistants.push(assistant)
    for(const proposal of ['', ' \n\t ']){
      saveProposalDraft(db,{projectId:1,proposal,assumptions:[],questions:[],updatedAt:new Date().toISOString()})
      expect(await broker.quick(1,'draft')).toEqual({ok:false,error:'draft-empty'})
      expect(await broker.quick(1,'draft',proposal)).toEqual({ok:false,error:'draft-empty'})
      expect(await assistant.quick(1)).toEqual({ok:false,error:'draft-empty'})
      expect(peer.messages.filter(m=>m.type==='prepare')).toHaveLength(before)
      expect(launch).not.toHaveBeenCalled()
    }
    expect(ai.standingPreflight).not.toHaveBeenCalled()
    expect(ai.generateStanding).not.toHaveBeenCalled()
    assistant.dispose()
    saveProposalDraft(db,{projectId:1,proposal:'Saved draft with no default template',assumptions:[],questions:[],updatedAt:new Date().toISOString()})
    expect(await broker.quick(1,'draft')).toEqual({ok:true})
    await wait(()=>peer.messages.filter(m=>m.type==='prepare').length===before+1)
    expect((peer.messages.filter(m=>m.type==='prepare').at(-1)!.settings as {template:string}).template).toBe('Saved draft with no default template')
  }finally{broker.dispose();for(const socket of sockets)socket.destroy();db.close()}
})
it('authenticates, isolates selected clients, ignores wrong-owner results, and cancels without accepting late results',async()=>{
  const root=tempRoot('rased-broker-unit-'),db=tempDb(root),settings=defaultSettings(),sockets:Socket[]=[]
  settings.quickApply={enabled:true,template:'Private template',budgetPositionPercent:50,extraDays:1}
  const broker=new ExtensionBroker(db,join(root,'link'),root,()=>settings,()=>undefined,async()=>undefined,'com.rased.quick_apply_unit');brokers.push(broker)
  try{
    await broker.start();broker.setup.installed=true;for(const state of Object.values(broker.setup.registration))state.registered=true
    const wrong=await openPeer(broker)
    const proof=await challengePeer(wrong,broker.setup.token)
    wrong.send({...proof,proof:(proof.proof[0]==='0'?'1':'0')+proof.proof.slice(1)})
    await wait(()=>wrong.socket.destroyed)
    expect(wrong.messages.map(m=>m.type)).toEqual(['bridge-challenge'])
    const first=await connect(broker,broker.setup.token,'a'.repeat(32),sockets),second=await connect(broker,broker.setup.token,'b'.repeat(32),sockets)
    broker.select('a'.repeat(32))
    db.prepare("INSERT INTO projects(id,source,external_id,url,title,first_seen_at,last_seen_at,discovery_kind,created_at,updated_at) VALUES(1,'mostaql','1','https://mostaql.com/project/1','Fixture','now','now','initial','now','now')").run()
    expect((await broker.quick(1)).ok).toBe(true);await wait(()=>first.messages.some(m=>m.type==='prepare'))
    expect(second.messages.some(m=>m.type==='prepare')).toBe(false)
    const request=broker.status().lastJob!.requestId
    second.socket.write(encodeFrame({type:'result',requestId:request,phase:'ready'}));await new Promise(r=>setTimeout(r,50));expect(broker.status().lastJob!.phase).toBe('opening')
    broker.cancel();first.socket.write(encodeFrame({type:'result',requestId:request,phase:'ready'}));await new Promise(r=>setTimeout(r,50));expect(broker.status().lastJob!.phase).toBe('cancelled')
    expect(first.messages.some(m=>m.type==='cancel')).toBe(true)
    expect((await broker.quick(1)).ok).toBe(true);broker.revoke('a'.repeat(32));expect(broker.status().lastJob!.phase).toBe('cancelled');expect(broker.available()).toBe(false)
  }finally{broker.dispose();for(const socket of sockets)socket.destroy();db.close()}
})

it('draft mode sends the saved text and settings',async()=>{
  const root=tempRoot('rased-broker-quick-opts-'),db=tempDb(root)
  applyMigrations(db)
  const settings=defaultSettings()
  settings.quickApply={enabled:true,template:'Private template',budgetPositionPercent:50,extraDays:1}
  const broker=new ExtensionBroker(db,join(root,'link'),root,()=>settings,()=>undefined,async()=>undefined,'com.rased.quick_apply_unit');brokers.push(broker)
  const sockets:Socket[]=[]
  try{
    await broker.start();broker.setup.installed=true;for(const state of Object.values(broker.setup.registration))state.registered=true
    const first=await connect(broker,broker.setup.token,'a'.repeat(32),sockets)
    broker.select('a'.repeat(32))
    db.prepare("INSERT INTO projects(id,source,external_id,url,title,first_seen_at,last_seen_at,discovery_kind,created_at,updated_at) VALUES(1,'mostaql','1','https://mostaql.com/project/1','Fixture','now','now','initial','now','now')").run()
    saveProposalDraft(db,{projectId:1,proposal:'My draft proposal',assumptions:[],questions:[],updatedAt:new Date().toISOString()})
    const result=await broker.quick(1,'draft')
    expect(result.ok).toBe(true)
    await wait(()=>first.messages.some(m=>m.type==='prepare'))
    const prepareMsg=first.messages.find(m=>m.type==='prepare') as Record<string,unknown>
    expect(prepareMsg.settings).toBeDefined()
    const settings_=prepareMsg.settings as Record<string,unknown>
    expect(settings_.template).toBe('My draft proposal')
    expect(settings_.budgetPositionPercent).toBe(50)
    expect(settings_.extraDays).toBe(1)
    expect(settings.quickApply.template).toBe('Private template')
    expect(settings.quickApply.budgetPositionPercent).toBe(50)
    expect(settings.quickApply.extraDays).toBe(1)
  }finally{broker.dispose();for(const socket of sockets)socket.destroy();db.close()}
})

it('edited draft after editor save -> text-changed',async()=>{
  const root=tempRoot('rased-broker-text-changed-'),db=tempDb(root)
  applyMigrations(db)
  const settings=defaultSettings()
  settings.quickApply={enabled:true,template:'Private template',budgetPositionPercent:50,extraDays:1}
  const broker=new ExtensionBroker(db,join(root,'link'),root,()=>settings,()=>undefined,async()=>undefined,'com.rased.quick_apply_unit');brokers.push(broker)
  const sockets:Socket[]=[]
  try{
    await broker.start();broker.setup.installed=true;for(const state of Object.values(broker.setup.registration))state.registered=true
    const first=await connect(broker,broker.setup.token,'a'.repeat(32),sockets)
    broker.select('a'.repeat(32))
    db.prepare("INSERT INTO projects(id,source,external_id,url,title,first_seen_at,last_seen_at,discovery_kind,created_at,updated_at) VALUES(1,'mostaql','1','https://mostaql.com/project/1','Fixture','now','now','initial','now','now')").run()
    saveProposalDraft(db,{projectId:1,proposal:'Original draft',assumptions:[],questions:[],updatedAt:new Date().toISOString()})
    saveProposalDraft(db,{projectId:1,proposal:'Edited draft',assumptions:[],questions:[],updatedAt:new Date().toISOString()})
    const result=await broker.quick(1,'draft','Original draft')
    expect(result.ok).toBe(false)
    if(!result.ok)expect(result.error).toBe('text-changed')
    expect(first.messages.some(m=>m.type==='prepare')).toBe(false)
  }finally{broker.dispose();for(const socket of sockets)socket.destroy();db.close()}
})

it('deleted draft -> text-missing',async()=>{
  const root=tempRoot('rased-broker-text-missing-'),db=tempDb(root)
  applyMigrations(db)
  const settings=defaultSettings()
  settings.quickApply={enabled:true,template:'Private template',budgetPositionPercent:50,extraDays:1}
  const broker=new ExtensionBroker(db,join(root,'link'),root,()=>settings,()=>undefined,async()=>undefined,'com.rased.quick_apply_unit');brokers.push(broker)
  const sockets:Socket[]=[]
  try{
    await broker.start();broker.setup.installed=true;for(const state of Object.values(broker.setup.registration))state.registered=true
    await connect(broker,broker.setup.token,'a'.repeat(32),sockets)
    broker.select('a'.repeat(32))
    db.prepare("INSERT INTO projects(id,source,external_id,url,title,first_seen_at,last_seen_at,discovery_kind,created_at,updated_at) VALUES(1,'mostaql','1','https://mostaql.com/project/1','Fixture','now','now','initial','now','now')").run()
    const result=await broker.quick(1,'draft')
    expect(result.ok).toBe(false)
    if(!result.ok)expect(result.error).toBe('text-missing')
  }finally{broker.dispose();for(const socket of sockets)socket.destroy();db.close()}
})

it('draft too long -> text-too-long',async()=>{
  const root=tempRoot('rased-broker-text-too-long-'),db=tempDb(root)
  applyMigrations(db)
  const settings=defaultSettings()
  settings.quickApply={enabled:true,template:'Private template',budgetPositionPercent:50,extraDays:1}
  const broker=new ExtensionBroker(db,join(root,'link'),root,()=>settings,()=>undefined,async()=>undefined,'com.rased.quick_apply_unit');brokers.push(broker)
  const sockets:Socket[]=[]
  try{
    await broker.start();broker.setup.installed=true;for(const state of Object.values(broker.setup.registration))state.registered=true
    await connect(broker,broker.setup.token,'a'.repeat(32),sockets)
    broker.select('a'.repeat(32))
    db.prepare("INSERT INTO projects(id,source,external_id,url,title,first_seen_at,last_seen_at,discovery_kind,created_at,updated_at) VALUES(1,'mostaql','1','https://mostaql.com/project/1','Fixture','now','now','initial','now','now')").run()
    const longDraft='x'.repeat(QUICK_TEXT_MAX+1)
    saveProposalDraft(db,{projectId:1,proposal:longDraft,assumptions:[],questions:[],updatedAt:new Date().toISOString()})
    const result=await broker.quick(1,'draft')
    expect(result.ok).toBe(false)
    if(!result.ok)expect(result.error).toBe('text-too-long')
  }finally{broker.dispose();for(const socket of sockets)socket.destroy();db.close()}
})

it('PrepareJob above the frame limit is rejected by the broker',async()=>{
  const root=tempRoot('rased-broker-frame-large-'),db=tempDb(root)
  applyMigrations(db)
  const settings=defaultSettings()
  settings.quickApply={enabled:true,template:'Private template',budgetPositionPercent:50,extraDays:1}
  const broker=new ExtensionBroker(db,join(root,'link'),root,()=>settings,()=>undefined,async()=>undefined,'com.rased.quick_apply_unit');brokers.push(broker)
  const sockets:Socket[]=[]
  try{
    await broker.start();broker.setup.installed=true;for(const state of Object.values(broker.setup.registration))state.registered=true
    const first=await connect(broker,broker.setup.token,'a'.repeat(32),sockets)
    broker.select('a'.repeat(32))
    db.prepare("INSERT INTO projects(id,source,external_id,url,title,first_seen_at,last_seen_at,discovery_kind,created_at,updated_at) VALUES(1,'mostaql','1','https://mostaql.com/project/1','Fixture','now','now','initial','now','now')").run()
    // Text within QUICK_TEXT_MAX cannot exceed the frame limit: 10 000 characters
    // that escape to 6 JSON bytes each plus a 500-character title stay below 64 KiB.
    const escaped=(n:number)=>Buffer.byteLength(JSON.stringify('\u0001'.repeat(n)),'utf8')
    expect(escaped(QUICK_TEXT_MAX)+escaped(500)).toBeLessThan(MAX_FRAME)
    const normalResult=await broker.quick(1)
    expect(normalResult.ok).toBe(true)
    await wait(()=>first.messages.some(m=>m.type==='prepare'))
    const requestId=broker.status().lastJob!.requestId
    first.socket.write(encodeFrame({type:'result',requestId,phase:'ready',tabId:5,price:30,days:3}))
    await wait(()=>broker.status().lastJob?.phase==='ready')
    const lastBefore=broker.status().lastJob
    const preparesBefore=first.messages.filter(m=>m.type==='prepare').length
    // The legacy no-options path does not length-check the template, so driving it
    // through settings() reproduces a broker-built PrepareJob that is too large.
    settings.quickApply.template='\u0001'.repeat(11000)
    const result=await broker.quick(1)
    expect(result.ok).toBe(false)
    if(!result.ok)expect(result.error).toBe('message-too-large')
    await new Promise(r=>setTimeout(r,100))
    expect(first.messages.filter(m=>m.type==='prepare')).toHaveLength(preparesBefore)
    expect(broker.status().lastJob).toEqual(lastBefore)
    settings.quickApply.template='Private template'
    const afterResult=await broker.quick(1)
    expect(afterResult.ok).toBe(true)
    await wait(()=>first.messages.filter(m=>m.type==='prepare').length>preparesBefore)
  }finally{broker.dispose();for(const socket of sockets)socket.destroy();db.close()}
})

it('quick without options sends generic template',async()=>{
  const root=tempRoot('rased-broker-no-opts-'),db=tempDb(root)
  applyMigrations(db)
  const settings=defaultSettings()
  settings.quickApply={enabled:true,template:'Private template',budgetPositionPercent:50,extraDays:1}
  const broker=new ExtensionBroker(db,join(root,'link'),root,()=>settings,()=>undefined,async()=>undefined,'com.rased.quick_apply_unit');brokers.push(broker)
  const sockets:Socket[]=[]
  try{
    await broker.start();broker.setup.installed=true;for(const state of Object.values(broker.setup.registration))state.registered=true
    const first=await connect(broker,broker.setup.token,'a'.repeat(32),sockets)
    broker.select('a'.repeat(32))
    db.prepare("INSERT INTO projects(id,source,external_id,url,title,first_seen_at,last_seen_at,discovery_kind,created_at,updated_at) VALUES(1,'mostaql','1','https://mostaql.com/project/1','Fixture','now','now','initial','now','now')").run()
    saveProposalDraft(db,{projectId:1,proposal:'My draft proposal',assumptions:[],questions:[],updatedAt:new Date().toISOString()})
    const result=await broker.quick(1)
    expect(result.ok).toBe(true)
    await wait(()=>first.messages.some(m=>m.type==='prepare'))
    const prepareMsg=first.messages.find(m=>m.type==='prepare') as Record<string,unknown>
    expect(prepareMsg.settings).toBeDefined()
    const settings_=prepareMsg.settings as Record<string,unknown>
    expect(settings_.template).toBe('Private template')
  }finally{broker.dispose();for(const socket of sockets)socket.destroy();db.close()}
})

it('second quick while job active -> busy',async()=>{
  const root=tempRoot('rased-broker-busy-'),db=tempDb(root)
  applyMigrations(db)
  const settings=defaultSettings()
  settings.quickApply={enabled:true,template:'Private template',budgetPositionPercent:50,extraDays:1}
  const broker=new ExtensionBroker(db,join(root,'link'),root,()=>settings,()=>undefined,async()=>undefined,'com.rased.quick_apply_unit');brokers.push(broker)
  const sockets:Socket[]=[]
  try{
    await broker.start();broker.setup.installed=true;for(const state of Object.values(broker.setup.registration))state.registered=true
    const first=await connect(broker,broker.setup.token,'a'.repeat(32),sockets)
    broker.select('a'.repeat(32))
    db.prepare("INSERT INTO projects(id,source,external_id,url,title,first_seen_at,last_seen_at,discovery_kind,created_at,updated_at) VALUES(1,'mostaql','1','https://mostaql.com/project/1','Fixture','now','now','initial','now','now')").run()
    saveProposalDraft(db,{projectId:1,proposal:'My draft proposal',assumptions:[],questions:[],updatedAt:new Date().toISOString()})
    const result1=await broker.quick(1,'draft')
    expect(result1.ok).toBe(true)
    await wait(()=>first.messages.some(m=>m.type==='prepare'))
    const result2=await broker.quick(1,'draft')
    expect(result2.ok).toBe(false)
    if(!result2.ok)expect(result2.error).toBe('busy')
  }finally{broker.dispose();for(const socket of sockets)socket.destroy();db.close()}
})
it('reserves the broker against notification activation and template jobs until the owner releases it',async()=>{
  const root=tempRoot('rased-broker-reserved-'),db=tempDb(root),settings=defaultSettings(),sockets:Socket[]=[]
  settings.quickApply={enabled:true,template:'Template',budgetPositionPercent:50,extraDays:1}
  const broker=new ExtensionBroker(db,join(root,'link'),root,()=>settings,()=>undefined,async()=>undefined,'com.rased.quick_apply_unit');brokers.push(broker)
  try{
    await broker.start();broker.setup.installed=true;for(const state of Object.values(broker.setup.registration))state.registered=true
    const peer=await connect(broker,broker.setup.token,'a'.repeat(32),sockets)
    db.exec("INSERT INTO projects(id,source,external_id,url,title,first_seen_at,last_seen_at,discovery_kind,created_at,updated_at) VALUES(1,'mostaql','1','https://mostaql.com/project/1','Fixture','now','now','initial','now','now')")
    const ticket=new URL(broker.ticket(1)!).searchParams.get('ticket')!
    expect(broker.reserve('generation')).toBe(true)
    expect(broker.reserve('other')).toBe(false)
    expect(await broker.activate(ticket)).toMatchObject({error:'busy'})
    expect(await broker.quick(1)).toMatchObject({error:'busy'})
    expect(broker.status().lastJob).toBeNull()
    broker.release('other')
    expect(await broker.quick(1)).toMatchObject({error:'busy'})
    broker.release('generation')
    expect(await broker.activate(ticket)).toEqual({ok:true})
    await wait(()=>peer.messages.some(m=>m.type==='prepare'))
  }finally{broker.dispose();for(const socket of sockets)socket.destroy();db.close()}
})
it('cancellation during browser launch cannot revive its job or cancel a later job',async()=>{
  const root=tempRoot('rased-broker-launch-'),db=tempDb(root),settings=defaultSettings(),sockets:Socket[]=[]
  settings.quickApply={enabled:true,template:'Template',budgetPositionPercent:50,extraDays:1}
  let rejectLaunch!:(reason:Error)=>void
  const broker=new ExtensionBroker(db,join(root,'link'),root,()=>settings,()=>undefined,()=>new Promise((_resolve,reject)=>{rejectLaunch=reject}),'com.rased.quick_apply_unit');brokers.push(broker)
  try{
    await broker.start();broker.setup.installed=true;for(const state of Object.values(broker.setup.registration))state.registered=true
    const first=await connect(broker,broker.setup.token,'a'.repeat(32),sockets)
    db.exec("INSERT INTO projects(id,source,external_id,url,title,first_seen_at,last_seen_at,discovery_kind,created_at,updated_at) VALUES(1,'mostaql','1','https://mostaql.com/project/1','Fixture','now','now','initial','now','now')")
    first.socket.destroy();await wait(()=>!broker.status().clients[0]!.connected)
    expect(broker.reserve('owner')).toBe(true)
    const launching=broker.quick(1,'template',undefined,'owner')
    expect(broker.status().lastJob?.phase).toBe('waiting-client')
    broker.cancelOwned('wrong-owner')
    expect(broker.status().lastJob?.phase).toBe('waiting-client')
    broker.cancelOwned('owner')
    expect(broker.status().lastJob?.phase).toBe('cancelled')
    await connect(broker,broker.setup.token,'b'.repeat(32),sockets)
    expect(await broker.quick(1)).toEqual({ok:true})
    const next=broker.status().lastJob!.requestId
    rejectLaunch(Error('launch failed'))
    expect(await launching).toMatchObject({error:'browser-unavailable'})
    expect(broker.status().lastJob).toMatchObject({requestId:next,phase:'opening'})
  }finally{broker.dispose();for(const socket of sockets)socket.destroy();db.close()}
})

it.each(['consent','acceptance','cancel'])('cancels an Assistant job after launch resolves and before Chrome reconnects on %s withdrawal',async action=>{
  const root=tempRoot('rased-broker-assistant-owner-'),db=tempDb(root),settings=defaultSettings(),sockets:Socket[]=[]
  settings.quickApply={enabled:true,template:'Template',budgetPositionPercent:50,extraDays:1}
  const launch=vi.fn(async()=>undefined),ai={cancelStanding:vi.fn()}
  const broker=new ExtensionBroker(db,join(root,'link'),root,()=>settings,()=>undefined,launch,'com.rased.quick_apply_unit');brokers.push(broker)
  let allowed=true
  const assistant=new QuickAssistant(db,ai as unknown as AiService,broker,()=>allowed,()=>undefined);assistants.push(assistant)
  try{
    await broker.start();broker.setup.installed=true;for(const state of Object.values(broker.setup.registration))state.registered=true
    const clientId='a'.repeat(32),first=await connect(broker,broker.setup.token,clientId,sockets)
    await wait(()=>first.messages.some(m=>m.type==='paired'))
    const token=first.messages.find(m=>m.type==='paired')!.token
    first.socket.destroy();await wait(()=>!broker.status().clients[0]!.connected)
    db.exec("INSERT INTO projects(id,source,external_id,url,title,first_seen_at,last_seen_at,discovery_kind,created_at,updated_at) VALUES(1,'mostaql','1','https://mostaql.com/project/1','Fixture','now','now','initial','now','now')")
    saveProposalDraft(db,{projectId:1,proposal:'Saved draft',assumptions:[],questions:[],updatedAt:'now'})
    setSettingRaw(db,'ai-quick-consent','{"version":1,"fixture":true}')
    const pending=assistant.quick(1),owner=assistant.status()!.operationId
    expect(await pending).toEqual({ok:true})
    expect(launch).toHaveBeenCalledOnce()
    expect(broker.status().lastJob?.phase).toBe('waiting-client')
    assistant.cancel('wrong-owner')
    expect(broker.status().lastJob?.phase).toBe('waiting-client')
    if(action==='consent'){clearQuickConsent(db);expect(getSettingRaw(db,'ai-quick-consent')).toBeNull()}
    if(action==='acceptance')allowed=false
    assistant.cancel(action==='cancel'?owner:undefined)
    expect(broker.status().lastJob?.phase).toBe('cancelled')
    expect(ai.cancelStanding).toHaveBeenCalledWith(owner)
    const peer=await openPeer(broker),{socket,messages}=peer
    sockets.push(socket)
    await authenticate(peer,broker.setup.token)
    socket.write(encodeFrame({type:'hello',clientId,token,version:EXTENSION_VERSION,protocol:PROTOCOL_VERSION}))
    await wait(()=>messages.some(m=>m.type==='connected'))
    await new Promise(resolve=>setTimeout(resolve,50))
    expect(messages.some(m=>m.type==='prepare')).toBe(false)
    expect(broker.status().lastJob?.phase).toBe('cancelled')
    expect(await broker.quick(1)).toEqual({ok:true})
    const next=broker.status().lastJob!.requestId
    assistant.cancel(owner)
    expect(broker.status().lastJob).toMatchObject({requestId:next,phase:'opening'})
  }finally{assistant.dispose();broker.dispose();for(const socket of sockets)socket.destroy();db.close()}
})
