import { createHash, randomBytes } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { EXTENSION_ID, HOST_NAME } from '../../shared/extension/identity.js'
import { EXTENSION_BROWSERS, type ExtensionBrowser } from '../../shared/extension/browsers.js'
import { hostBinaryName } from './address.js'
import { browserRegistryKey, nativeHostsDirectory } from './browsers.js'
import { protectExtensionDirectory } from './protect.js'
const exec=promisify(execFile)
export class ExtensionSetup {
  installed=false
  readonly registration: Record<ExtensionBrowser, { registered: boolean; error?: string }> = {
    chrome: { registered: false },
    edge: { registered: false },
    brave: { registered: false }
  }
  error:string|undefined
  readonly folder:string
  readonly hostFolder:string
  constructor(readonly root:string,readonly assets:string,readonly pipe:string,public token:string,readonly hostName=HOST_NAME,readonly nativeHostsDir?:string,readonly platform:NodeJS.Platform=process.platform) {this.folder=join(root,'extension');this.hostFolder=join(root,'bridge')}
  private get usesRegistry(): boolean { return this.platform === 'win32' && !this.nativeHostsDir }
  private manifestFile(browser: ExtensionBrowser): string | null {
    if (this.usesRegistry) return join(this.hostFolder, 'native-host.json')
    const dir = this.nativeHostsDir ? join(this.nativeHostsDir, browser) : nativeHostsDirectory(browser, this.platform)
    return dir ? join(dir, `${this.hostName}.json`) : null
  }
  private targetPath():string {return join(this.hostFolder,hostBinaryName(this.platform))}
  private async isOwnManifest(file: string):Promise<boolean> {
    try{
      if(!(await fs.lstat(file)).isFile())return false
      const parsed=JSON.parse(await fs.readFile(file,'utf8')) as unknown
      return !!parsed&&typeof parsed==='object'&&!Array.isArray(parsed)&&(parsed as {path?:unknown}).path===resolve(this.targetPath())
    }catch{return false}
  }
  // Replace a file through an exclusive staged copy so links are never followed
  // and readers never see a partial file.
  private async writeAtomic(file:string,data:string|Buffer,mode:number):Promise<void> {
    try{if(!(await fs.lstat(file)).isFile())throw Error('unsafe-setup-path')}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
    const staged=`${file}.${randomBytes(8).toString('hex')}.new`
    try{await fs.writeFile(staged,data,{flag:'wx',mode});await fs.rename(staged,file)}
    catch(e){await fs.rm(staged,{force:true}).catch(()=>undefined);throw e}
  }
  private configBody():string {return JSON.stringify({pipe:this.pipe,token:this.token})}
  private async writeConfig():Promise<void> {await this.writeAtomic(join(this.hostFolder,'host-config.json'),this.configBody(),0o600)}
  private async checkDirectory(path:string):Promise<boolean> {
    try {
      if (!(await fs.lstat(path)).isDirectory()) throw Error('unsafe-setup-path')
      return true
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      return false
    }
  }
  private async refreshExtensionFiles():Promise<void> {
    const exists=await this.checkDirectory(this.folder)
    const source=join(this.assets,'chrome-extension')
    const metadata=join(this.folder,'metadata.json')
    const current=(await fs.lstat(metadata).catch(()=>null))?.isFile() ? await fs.readFile(metadata,'utf8') : null
    const incoming=await fs.readFile(join(source,'metadata.json'),'utf8')
    if(current===incoming && (await fs.lstat(join(this.folder,'background.js')).catch(()=>null))?.isFile())return
    const staging=join(this.root,'extension-staging'),backup=join(this.root,'extension-backup')
    await this.checkDirectory(staging)
    await this.checkDirectory(backup)
    await fs.rm(staging,{recursive:true,force:true})
    await fs.cp(source,staging,{recursive:true})
    if(exists){
      await fs.rm(backup,{recursive:true,force:true})
      await fs.rename(this.folder,backup)
    }
    try{await fs.rename(staging,this.folder)}catch(error){await fs.rename(backup,this.folder).catch(()=>undefined);throw error}
  }
  // After an app update, browsers keep launching the helper copied by an older
  // version. Replace it with the bundled one so the bridge handshake matches.
  // The old helper may have sent the transport token in the clear, so a new
  // token is issued first; the old helper keeps the old, now useless, config.
  async refreshHost():Promise<'not-registered'|'current'|'repaired'|'updated'> {
    if(!EXTENSION_BROWSERS.some(browser => this.registration[browser].registered))return 'not-registered'
    await this.checkDirectory(this.root)
    await this.checkDirectory(this.hostFolder)
    if(this.installed)await this.refreshExtensionFiles()
    const metadata=JSON.parse(await fs.readFile(join(this.assets,'chrome-bridge','metadata.json'),'utf8')) as {sha256:string}
    const exe=await fs.readFile(join(this.assets,'chrome-bridge',hostBinaryName(this.platform)))
    if(createHash('sha256').update(exe).digest('hex')!==metadata.sha256)throw Error('host-integrity-failed')
    const target=this.targetPath()
    const installed=await fs.readFile(target).then(b=>createHash('sha256').update(b).digest('hex'),()=>null)
    if(installed===metadata.sha256){
      const config=await fs.readFile(join(this.hostFolder,'host-config.json'),'utf8').catch(()=>null)
      if(config===this.configBody())return 'current'
      await this.writeConfig()
      return 'repaired'
    }
    const token=randomBytes(32).toString('hex')
    await this.writeAtomic(join(this.root,'bridge-token'),token,0o600)
    this.token=token
    // Windows refuses to replace a helper a browser is still running; the broker retries.
    await this.writeAtomic(target,exe,0o755)
    await this.writeConfig()
    return 'updated'
  }
  async prepare(selected: ExtensionBrowser = 'chrome'):Promise<void> {
    this.error=undefined
    try {
      protectExtensionDirectory(this.root)
      await this.checkDirectory(this.folder)
      await this.checkDirectory(this.hostFolder)
      const binName=hostBinaryName(this.platform)
      const metadata=JSON.parse(await fs.readFile(join(this.assets,'chrome-bridge','metadata.json'),'utf8')) as {sha256:string}
      const exe=await fs.readFile(join(this.assets,'chrome-bridge',binName))
      if(createHash('sha256').update(exe).digest('hex')!==metadata.sha256)throw Error('host-integrity-failed')
      await fs.mkdir(this.hostFolder,{recursive:true})
      // Replacing an active executable may be refused: stop that bridge first from the broker.
      const target=this.targetPath()
      const same=await fs.readFile(target).then(b=>createHash('sha256').update(b).digest('hex')===metadata.sha256,()=>false)
      if(!same)await fs.writeFile(target,exe)
      if(this.platform!=='win32')await fs.chmod(target,0o755)
      for(const name of ['NODE-LICENSE.txt','POSTJECT-LICENSE.txt'])await fs.copyFile(join(this.assets,'chrome-bridge',name),join(this.hostFolder,name))
      await this.writeConfig()
      await this.refreshExtensionFiles()
      const manifestBody=JSON.stringify({name:this.hostName,description:'RASED local quick apply bridge',path:resolve(target),type:'stdio',allowed_origins:[`chrome-extension://${EXTENSION_ID}/`]})
      if(this.usesRegistry)await this.writeAtomic(this.manifestFile(selected)!,manifestBody,0o644)
      this.installed=true
      await Promise.all(EXTENSION_BROWSERS.map(async browser => {
        try {
          const manifest = this.manifestFile(browser)
          if (!manifest) throw Error('unsupported-platform')
          if (this.usesRegistry) {
            await exec('reg.exe', ['add', browserRegistryKey(browser, this.hostName), '/ve', '/t', 'REG_SZ', '/d', resolve(manifest), '/f'], { windowsHide: true })
          } else {
            await fs.mkdir(dirname(manifest), { recursive: true })
            await this.writeAtomic(manifest, manifestBody, 0o644)
          }
          this.registration[browser] = { registered: true }
        } catch (error) {
          this.registration[browser] = { registered: await this.isRegistered(browser), error: error instanceof Error ? error.message : 'setup-failed' }
        }
      }))
      const result = this.registration[selected]
      if (!result.registered) throw Error(result.error ?? 'setup-failed')
    }catch(e){this.error=e instanceof Error?e.message:'setup-failed';throw Error('setup-failed',{cause:e})}
  }
  async inspect():Promise<void> {
    this.installed=!!await fs.stat(join(this.folder,'manifest.json')).catch(()=>null)
    await Promise.all(EXTENSION_BROWSERS.map(async browser => {
      this.registration[browser] = { registered: await this.isRegistered(browser) }
    }))
  }
  private async isRegistered(browser: ExtensionBrowser): Promise<boolean> {
    const manifest = this.manifestFile(browser)
    if (!manifest || !await this.isOwnManifest(manifest)) return false
    if (!this.usesRegistry) return true
    try {
      const { stdout } = await exec('reg.exe', ['query', browserRegistryKey(browser, this.hostName), '/ve'], { windowsHide: true })
      return stdout.split(/\r?\n/).some(line => line.match(/\sREG_SZ\s+(.+?)\s*$/)?.[1]?.toLowerCase() === resolve(manifest).toLowerCase())
    } catch { return false }
  }
  async unregister():Promise<void> {
    const results = await Promise.allSettled(EXTENSION_BROWSERS.map(async browser => {
      const file = this.manifestFile(browser)
      if (file && await this.isRegistered(browser)) {
        if (this.usesRegistry) {
          await exec('reg.exe', ['delete', browserRegistryKey(browser, this.hostName), '/f'], { windowsHide: true })
        } else {
          await fs.unlink(file).catch(e => { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e })
        }
      }
      this.registration[browser] = { registered: false }
    }))
    const failed = results.find(result => result.status === 'rejected')
    if (failed) throw failed.reason
  }
}
