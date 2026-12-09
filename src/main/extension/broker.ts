import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { createConnection, createServer, type Server, type Socket } from 'node:net'
import { chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Db } from '../../storage/db.js'
import { getSettingRaw, setSettingRaw } from '../../storage/repositories.js'
import { claimExtensionTicket, issueExtensionTicket, storedExtensionTicket, updateExtensionJob } from '../../storage/extensionJobs.js'
import { getProjectById } from '../../storage/repositories.js'
import { EXTENSION_VERSION, PROTOCOL_VERSION, nonce, secret, record, phases, sourceAllowed, projectDestination, type ExtensionStatus, type PrepareJob, type JobPhase } from '../../shared/extension/protocol.js'
import type { AppSettings } from '../../shared/types.js'
import { bridgeAddress } from './address.js'
import { answerChallenge, verifyProof } from './bridgeAuth.js'
import { FrameReader, encodeFrame } from './framing.js'
import { ExtensionSetup } from './setup.js'
import { installedExtensionBrowsers } from './browsers.js'
import { EXTENSION_BROWSERS, resolveExtensionBrowser, type ExtensionBrowser } from '../../shared/extension/browsers.js'
import { protectExtensionDirectory } from './protect.js'
import { getProposalDraft } from '../../storage/proposalDrafts.js'
import { QUICK_TEXT_MAX, validQuickMode, type QuickApplyResult, type QuickTextSource } from '../../shared/quickApply.js'

interface ClientInfo { version:string; browser:ExtensionBrowser }
interface Paired extends ClientInfo { id:string; label:string; hash:string }
interface Peer { socket:Socket; id?:string; info?:ClientInfo; approved:boolean }
const clientBrowser = (value: unknown): ExtensionBrowser => EXTENSION_BROWSERS.find(browser => browser === value) ?? 'chrome'
const validVersion = (value: unknown): value is string => typeof value === 'string' && /^\d{1,5}(?:\.\d{1,5}){0,3}$/.test(value)
const currentVersion = EXTENSION_VERSION.split('.').map(Number)
function isOutdated(version: string): boolean {
  const client = version.split('.').map(Number)
  for (const [index, current] of currentVersion.entries()) {
    const part = client[index] ?? 0
    if (part !== current) return part < current
  }
  return false
}
const hash=(v:string)=>createHash('sha256').update(v).digest('hex')
const equal=(a:string,b:string)=>a.length===b.length && timingSafeEqual(Buffer.from(a),Buffer.from(b))
async function prepareUnixSocket(socketPath:string):Promise<void> {
  const dir=dirname(socketPath),uid=process.getuid?.()??0
  mkdirSync(dir,{recursive:true,mode:0o700})
  const dirStat=lstatSync(dir)
  if(dirStat.isSymbolicLink()||!dirStat.isDirectory()||dirStat.uid!==uid)throw Error('unsafe-socket-dir')
  chmodSync(dir,0o700)
  let existing:ReturnType<typeof lstatSync>|null=null
  try{existing=lstatSync(socketPath)}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
  if(!existing)return
  if(!existing.isSocket())throw Error('unsafe-socket-path')
  const alive=await new Promise<boolean>((resolve,reject)=>{
    const probe=createConnection(socketPath)
    const timer=setTimeout(()=>{probe.destroy();resolve(true)},1000)
    probe.once('connect',()=>{clearTimeout(timer);probe.destroy();resolve(true)})
    probe.once('error',(err:NodeJS.ErrnoException)=>{clearTimeout(timer);probe.destroy();if(err.code==='ECONNREFUSED'||err.code==='ENOENT')resolve(false);else reject(err)})
  })
  if(alive)throw Error('bridge-already-running')
  try{
    const current=lstatSync(socketPath)
    if(!current.isSocket()||current.dev!==existing.dev||current.ino!==existing.ino)throw Error('unsafe-socket-path')
    unlinkSync(socketPath)
  }catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
}
export class ExtensionBroker {
  readonly setup:ExtensionSetup
  private server:Server|null=null
  private peers=new Set<Peer>()
  private extensionSeen=new Set<ExtensionBrowser>()
  // Browser of the most recent extension hello; Automatic follows it so an extension
  // loaded in Edge or Brave is not hidden behind a Chrome that is merely installed.
  private lastSeen:ExtensionBrowser|null=null
  private setupWork:Promise<void>|null=null
  private paired:Paired[]=[]
  private selected:Partial<Record<ExtensionBrowser,string>>={}
  private pending=new Map<string,{peer:Peer;code:string;expiresAt:number}>()
  private job:{message:PrepareJob;projectId:number;clientId:string;recurring:boolean;peer?:Peer;timer:NodeJS.Timeout;browser:ExtensionBrowser;textSource?:QuickTextSource;owner?:string}|null=null
  private last:ExtensionStatus['lastJob']=null
  private reservation:string|null=null
  private closed=false
  private expiryTimer:NodeJS.Timeout|null=null
  private hostRetry:NodeJS.Timeout|null=null
  private hostWork:Promise<unknown>|null=null
  protocolReady=false
  constructor(private db:Db,root:string,assets:string,private settings:()=>AppSettings,private changed:()=>void,private launch:(browser:ExtensionBrowser)=>Promise<void>,hostName?:string,nativeHostsDir?:string) {
    protectExtensionDirectory(root)
    const tokenFile=join(root,'bridge-token')
    let token=existsSync(tokenFile)?readFileSync(tokenFile,'utf8'):''
    if(!secret(token)){token=randomBytes(32).toString('hex');writeFileSync(tokenFile,token)}
    const pipe=bridgeAddress(root)
    this.setup=new ExtensionSetup(root,assets,pipe,token,hostName,nativeHostsDir)
    try {
      const cfg: unknown = JSON.parse(getSettingRaw(db,'extension-pairing') ?? '{}')
      if (record(cfg) && Array.isArray(cfg.clients)) {
        for (const entry of cfg.clients) {
          if (this.paired.length >= 10) break
          if (!record(entry) || !nonce(entry.id) || !secret(entry.hash) || typeof entry.label !== 'string') continue
          const browser = clientBrowser(entry.browser)
          this.paired.push({ id:entry.id, label:entry.label, hash:entry.hash, browser, version:validVersion(entry.version) ? entry.version : '0.0.0' })
          const selected = record(cfg.selected) ? cfg.selected[browser] : cfg.selected
          if (selected === entry.id) this.selected[browser] = entry.id
        }
      }
    } catch { /* invalid local config */ }
    // Unsent leases can be retried on an explicit click. Uncertain handoffs are
    // cancelled instead of replaying a possibly completed form write.
    db.exec("UPDATE extension_jobs SET activated_at=NULL,phase='issued' WHERE phase IN ('claimed','waiting-client')")
    db.exec("UPDATE extension_jobs SET phase='failed',error='app-restarted' WHERE activated_at IS NOT NULL AND phase NOT IN ('ready','failed','cancelled','expired','needs-input','draft-exists')")
  }
  async start():Promise<void> {
    await this.setup.inspect()
    await this.refreshHost()
    if(process.platform!=='win32')await prepareUnixSocket(this.setup.pipe)
    this.server=createServer(socket=>{
      if(this.peers.size>=32){socket.destroy();return}
      const peer:Peer={socket,approved:false};this.peers.add(peer)
      let exchange:ReturnType<typeof answerChallenge>=null
      let authenticated=false
      const deadline=setTimeout(()=>socket.destroy(),5000)
      const reader=new FrameReader(v=>{
        if(!exchange){
          exchange=answerChallenge(this.setup.token,v)
          if(!exchange)throw Error('invalid-bridge-hello')
          this.send(peer,exchange.challenge)
          return
        }
        if(!authenticated){
          if(!verifyProof(this.setup.token,exchange.hostNonce,exchange.challenge.nonce,v))throw Error('invalid-bridge-proof')
          authenticated=true
          clearTimeout(deadline)
          this.send(peer,{type:'bridge-ready'})
          return
        }
        this.receive(peer,v)
      })
      socket.on('data',b=>{try{reader.push(b)}catch{socket.destroy()}})
      socket.on('error',()=>undefined)
      socket.on('close',()=>{clearTimeout(deadline);this.peers.delete(peer);for(const [id,p] of this.pending)if(p.peer===peer)this.pending.delete(id);if(this.job?.peer===peer)this.finish('failed','connection-lost');this.changed()})
    })
    await new Promise<void>((resolve,reject)=>{this.server!.once('error',reject);this.server!.listen(this.setup.pipe,resolve)})
    // Node removes the Unix socket it bound when the server closes.
    if(process.platform!=='win32')chmodSync(this.setup.pipe,0o600)
    this.server.on('error',()=>{this.setup.error='bridge-unavailable';this.changed()})
    this.expiryTimer=setInterval(()=>{for(const [id,p] of this.pending)if(p.expiresAt<Date.now()){this.pending.delete(id);this.send(p.peer,{type:'pair-expired'});this.changed()}},1000)
    this.expiryTimer.unref()
  }
  private send(peer:Peer,v:unknown):void {if(!peer.socket.destroyed)peer.socket.write(encodeFrame(v))}
  private persist():void {setSettingRaw(this.db,'extension-pairing',JSON.stringify({clients:this.paired,selected:this.selected}));this.changed()}
  private receive(peer:Peer,v:unknown):void {
    if(!record(v))throw Error('bad-message')
    if(v.type==='hello'){
      if(!nonce(v.clientId)||v.protocol!==PROTOCOL_VERSION||!validVersion(v.version))throw Error('incompatible-extension')
      if(peer.id&&peer.id!==v.clientId)throw Error('changed-client')
      peer.id=v.clientId
      const browser = clientBrowser(v.browser)
      peer.info={version:v.version,browser}
      this.extensionSeen.add(browser)
      this.lastSeen=browser
      const known=this.paired.find(p=>p.id===v.clientId)
      peer.approved=!!(known&&secret(v.token)&&equal(hash(v.token),known.hash))
      if(peer.approved&&known){
        for(const other of this.peers)if(other!==peer&&other.id===peer.id)other.socket.destroy()
        if(known.browser!==browser&&this.selected[known.browser]===known.id){
          delete this.selected[known.browser]
          this.selected[browser]??=known.id
        }
        if(known.version!==v.version||known.browser!==browser){Object.assign(known,peer.info);this.persist()}
        this.send(peer,{type:'connected',language:this.settings().language})
        this.deliver()
      }
      else this.send(peer,{type:'unpaired'})
      this.changed();return
    }
    if(v.type==='pair-request'&&peer.id&&!peer.approved){
      if(!this.pending.has(peer.id)&&this.pending.size>=10)throw Error('pairing-limit')
      if(!this.pending.has(peer.id))this.pending.set(peer.id,{peer,code:String(randomInt(100000,1000000)),expiresAt:Date.now()+120000})
      const p=this.pending.get(peer.id)!;this.send(peer,{type:'pair-code',code:p.code,expiresAt:p.expiresAt});this.changed();return
    }
    if(!peer.approved)throw Error('not-paired')
    if(v.type==='result'&&this.job?.peer===peer&&v.requestId===this.job.message.requestId){
      if(typeof v.phase!=='string'||!phases.includes(v.phase as JobPhase))throw Error('bad-phase')
      const phase=v.phase as JobPhase
      if(['waiting-client','opening','cancelled'].includes(phase))throw Error('invalid-transition')
      const error=typeof v.error==='string'&&/^[a-z0-9-]{1,80}$/.test(v.error)?v.error:undefined
      if(phase==='reading'){this.setPhase(phase);return}
      if(Number.isSafeInteger(v.tabId)&&(v.tabId as number)>0)updateExtensionJob(this.db,this.job.message.requestId,phase,this.job.clientId,error,(v.tabId as number))
      this.finish(phase,error,typeof v.price==='number'&&Number.isFinite(v.price)?v.price:undefined,typeof v.days==='number'&&Number.isInteger(v.days)?v.days:undefined)
    }
  }
  approve(id:string,code:string,label:string):boolean {
    const p=this.pending.get(id)
    if(!p?.peer.info||p.peer.info.browser!==this.browser()||p.expiresAt<Date.now()||p.code!==code||!label.trim()||label.length>60||this.paired.length>=10)return false
    const token=randomBytes(32).toString('hex')
    this.paired=this.paired.filter(x=>x.id!==id).concat({id,label:label.trim(),hash:hash(token),...p.peer.info})
    this.selected[p.peer.info.browser]=id;this.pending.delete(id);p.peer.approved=true;this.send(p.peer,{type:'paired',token,language:this.settings().language});this.persist();return true
  }
  select(id:string):boolean {const browser=this.browser();if(!this.paired.some(p=>p.id===id&&p.browser===browser))return false;this.cancel();this.selected[browser]=id;this.persist();return true}
  revoke(id:string):boolean {this.cancel();this.paired=this.paired.filter(p=>p.id!==id);for(const p of this.peers)if(p.id===id){this.send(p,{type:'revoked'});p.approved=false}for(const browser of EXTENSION_BROWSERS)if(this.selected[browser]===id)delete this.selected[browser];this.persist();return true}
  browser(choice = this.settings().extensionBrowser): ExtensionBrowser {
    if (choice !== 'auto') return choice
    if (this.lastSeen) return this.lastSeen
    return EXTENSION_BROWSERS.find(browser => this.selectedClient(browser)) ?? resolveExtensionBrowser(choice, installedExtensionBrowsers())
  }
  private selectedClient(browser:ExtensionBrowser):Paired|undefined {return this.paired.find(p=>p.browser===browser&&p.id===this.selected[browser])}
  private connectedPeer(client:Paired):Peer|undefined {return [...this.peers].find(p=>p.approved&&!p.socket.destroyed&&p.id===client.id&&p.info?.browser===client.browser)}
  available(browser = this.browser()):boolean {return this.setup.installed&&this.setup.registration[browser].registered&&!!this.selectedClient(browser)}
  status():ExtensionStatus {
    const browserChoice = this.settings().extensionBrowser
    const installedBrowsers = installedExtensionBrowsers()
    const browser = this.browser(browserChoice)
    const selectedId=this.selectedClient(browser)?.id??null
    const clients=this.paired.filter(p=>p.browser===browser).map(p=>({id:p.id,label:p.label,browser:p.browser,version:p.version,outdated:isOutdated(p.version),selected:p.id===selectedId,connected:!!this.connectedPeer(p)}))
    const pairing=[...this.pending].filter(([,p])=>p.peer.info?.browser===browser).map(([id,p])=>({id,code:p.code,expiresAt:p.expiresAt}))
    return {browser,browserChoice,installedBrowsers,installed:this.setup.installed,registered:this.setup.registration[browser].registered,extensionSeen:this.extensionSeen.has(browser),folder:this.setup.folder,extensionVersion:EXTENSION_VERSION,clients,pairing,selectedId,lastJob:this.last,protocolReady:this.protocolReady,error:this.setup.error}
  }
  async prepare():Promise<void>{
    if(this.closed||this.job||this.reservation)throw Error('busy')
    await this.hostWork?.catch(()=>undefined)
    this.setupWork??=this.setup.prepare(this.browser()).finally(()=>{
      this.setupWork=null
      if(!this.closed)this.changed()
    })
    await this.setupWork
  }
  ticket(id:number):string|null {return this.available()&&this.settings().quickApply.enabled&&sourceAllowed(getProjectById(this.db,id)?.source)?issueExtensionTicket(this.db,id):null}
  preflight(id:number, owner?:string):QuickApplyResult {
    const browser = this.browser()
    if(this.closed||!this.available(browser))return {ok:false,error:'not-ready'}
    if(this.setupWork||this.job||(this.reservation!==null&&this.reservation!==owner))return {ok:false,error:'busy'}
    if(!this.settings().quickApply.enabled)return {ok:false,error:'disabled'}
    const project=getProjectById(this.db,id)
    if(!project)return {ok:false,error:'invalid-project'}
    if(!sourceAllowed(project.source))return {ok:false,error:'unsupported-source'}
    if(!projectDestination(project.url,project.source,project.externalId))return {ok:false,error:'invalid-project'}
    if(project.source==='mostaql'&&project.projectType==='recurring'&&isOutdated(this.selectedClient(browser)!.version))return {ok:false,error:'extension-outdated'}
    return {ok:true}
  }
  reserve(owner:string):boolean {if(this.closed||this.setupWork||this.job||this.reservation)return false;this.reservation=owner;return true}
  release(owner:string):void {if(this.reservation===owner)this.reservation=null}
  ownsJob(owner:string):boolean {return this.job?.owner===owner}
  cancelOwned(owner:string):void {if(this.job?.owner===owner)this.cancel();this.release(owner)}
  async activate(ticket:string, mode:QuickTextSource='template', expectedText?:string, owner?:string):Promise<QuickApplyResult> {
    if(!validQuickMode(mode))return {ok:false,error:'invalid-project'}
    const browser = this.browser()
    const client = this.selectedClient(browser)
    if(this.closed||!client||!this.available(browser))return {ok:false,error:'not-ready'}
    if(this.setupWork||this.job||(this.reservation!==null&&this.reservation!==owner))return {ok:false,error:'busy'}
    if(!this.settings().quickApply.enabled)return {ok:false,error:'disabled'}
    const row=claimExtensionTicket(this.db,ticket)
    if(!row){
      const previous=storedExtensionTicket(this.db,ticket)
      if(previous&&previous.expires_at>Date.now()&&['ready','needs-input','draft-exists'].includes(previous.phase)&&previous.client_id===client.id){
        const peer=this.connectedPeer(client)
        if(peer){this.send(peer,{type:'focus',requestId:previous.request_id});return {ok:true}}
      }
      return {ok:false,error:'invalid-project'}
    }
    const project=getProjectById(this.db,row.project_id)
    if(!project||!sourceAllowed(project.source)||!projectDestination(project.url,project.source,project.externalId)){
      updateExtensionJob(this.db,row.request_id,'failed',null,'invalid-project')
      return {ok:false,error:'invalid-project'}
    }
    const recurring = project.source==='mostaql'&&project.projectType==='recurring'
    if(recurring&&isOutdated(client.version)){
      updateExtensionJob(this.db,row.request_id,'failed',client.id,'extension-outdated')
      this.last={requestId:row.request_id,projectId:project.id,phase:'failed',browser,delivered:false,text:mode,error:'extension-outdated'}
      this.changed()
      return {ok:false,error:'extension-outdated'}
    }

    const cfg=this.settings()
    const chosenText=mode==='draft'?getProposalDraft(this.db,project.id)?.proposal:cfg.quickApply.template
    const error=chosenText===undefined?'text-missing':!chosenText.trim()?(mode==='draft'?'draft-empty':'text-empty'):mode==='draft'&&chosenText.length>QUICK_TEXT_MAX?'text-too-long':expectedText!==undefined&&chosenText!==expectedText?'text-changed':null
    if(error){updateExtensionJob(this.db,row.request_id,'failed',null,error);return {ok:false,error}}
    const message:PrepareJob={type:'prepare',requestId:row.request_id,source:project.source,externalId:project.externalId,url:project.url,title:project.title.slice(0,500),language:cfg.language,settings:{...cfg.quickApply,template:chosenText!},expiresAt:Date.now()+20000}

    try { encodeFrame(message) } catch {
      updateExtensionJob(this.db,row.request_id,'failed',null,'message-too-large')
      return {ok:false,error:'message-too-large'}
    }

    this.job={message,projectId:project.id,clientId:client.id,recurring,timer:setTimeout(()=>this.finish('expired','client-timeout'),20000),browser,textSource:mode,owner}
    this.setPhase('waiting-client');this.deliver()
    const job=this.job
    if(job&&!job.peer){
      try{await this.launch(job.browser)}catch{
        // A slow launch failure must not cancel a job started after this call.
        if(this.job===job)this.finish('failed','browser-unavailable')
        return {ok:false,error:'browser-unavailable'}
      }
    }
    if(owner&&this.reservation!==owner)return {ok:false,error:'blocked'}
    if(this.last?.requestId===row.request_id&&this.last.phase==='cancelled')return {ok:false,error:'blocked'}
    if(this.last?.requestId===row.request_id&&this.last.error==='extension-outdated')return {ok:false,error:'extension-outdated'}
    return {ok:true}
  }
  async quick(id:number, mode:QuickTextSource='template', expectedText?:string, owner?:string):Promise<QuickApplyResult> {
    if(!validQuickMode(mode))return {ok:false,error:'invalid-project'}
    const ready=this.preflight(id,owner)
    if(!ready.ok)return ready
    const url=this.ticket(id)
    if(!url)return {ok:false,error:'invalid-project'}
    return this.activate(new URL(url).searchParams.get('ticket')!,mode,expectedText,owner)
  }
  private deliver():void {
    const job=this.job
    if(!job||job.peer||job.message.expiresAt<=Date.now())return
    const client=this.selectedClient(this.browser())
    if(client?.id!==job.clientId||client.browser!==job.browser){this.cancel();return}
    const peer=this.connectedPeer(client)
    if(!peer)return
    if(job.recurring&&isOutdated(client.version)){this.finish('failed','extension-outdated');return}
    job.peer=peer;clearTimeout(job.timer);job.message.expiresAt=Date.now()+30000;job.timer=setTimeout(()=>this.finish('expired','form-timeout'),30000)
    this.setPhase('opening');this.send(peer,job.message)
  }
  private setPhase(phase:JobPhase):void {if(!this.job)return;this.last={requestId:this.job.message.requestId,projectId:this.job.projectId,phase,browser:this.job.browser,delivered:!!this.job.peer,text:this.job.textSource};updateExtensionJob(this.db,this.job.message.requestId,phase,this.job.clientId);this.changed()}
  private finish(phase:JobPhase,error?:string,price?:number,days?:number):void {
    if(!this.job)return
    const job=this.job;clearTimeout(job.timer)
    this.last={requestId:job.message.requestId,projectId:job.projectId,phase,browser:job.browser,delivered:!!job.peer,error,price,days,text:job.textSource}
    updateExtensionJob(this.db,job.message.requestId,phase,job.clientId,error)
    if(!job.peer)this.db.prepare("UPDATE extension_jobs SET activated_at=NULL,phase='issued' WHERE request_id=?").run(job.message.requestId)
    else this.send(job.peer,{type:'cancel',requestId:job.message.requestId})
    this.job=null;this.changed()
  }
  // Replace a helper left by an older version; retry while a browser holds it open.
  private async refreshHost():Promise<void> {
    if(this.hostRetry){clearTimeout(this.hostRetry);this.hostRetry=null}
    if(this.closed)return
    // Never overlap a user-started Prepare; try again shortly instead.
    const retry=(ms:number)=>{if(this.closed)return;this.hostRetry=setTimeout(()=>void this.refreshHost(),ms);this.hostRetry.unref()}
    if(this.setupWork){retry(5000);return}
    let failed=false
    try{this.hostWork=this.setup.refreshHost();await this.hostWork}catch{failed=true}finally{this.hostWork=null}
    if(this.closed)return
    const pending=this.setup.error==='host-update-pending'
    if(failed){this.setup.error='host-update-pending';retry(60000)}else if(pending)this.setup.error=undefined
    if(failed!==pending)try{this.changed()}catch{ /* status listeners must not break the bridge */ }
  }
  cancel():void {this.finish('cancelled','user-cancelled')}
  dispose():void {
    this.cancel();this.closed=true;if(this.expiryTimer)clearInterval(this.expiryTimer);if(this.hostRetry)clearTimeout(this.hostRetry);for(const p of this.peers)p.socket.destroy()
    // Closing the server removes its Unix socket and leaves the private directory in place.
    this.server?.close()
  }
}
