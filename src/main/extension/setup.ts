import { createHash, randomBytes } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { join, resolve } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { EXTENSION_ID, HOST_NAME } from '../../shared/extension/identity.js'
import { defaultNativeHostsDir, hostBinaryName } from './address.js'
import { protectExtensionDirectory } from './protect.js'
const exec=promisify(execFile)
export class ExtensionSetup {
  installed=false
  registered=false
  error:string|undefined
  readonly folder:string
  readonly hostFolder:string
  constructor(readonly root:string,readonly assets:string,readonly pipe:string,public token:string,readonly hostName=HOST_NAME,readonly nativeHostsDir?:string,readonly platform:NodeJS.Platform=process.platform) {this.folder=join(root,'extension');this.hostFolder=join(root,'bridge')}
  private hostsDir():string|null {return this.nativeHostsDir??defaultNativeHostsDir(this.platform)}
  private manifestFile():string|null {const dir=this.hostsDir();return dir?join(dir,`${this.hostName}.json`):null}
  private targetPath():string {return join(this.hostFolder,hostBinaryName(this.platform))}
  private async isOwnManifest():Promise<boolean> {
    const file=this.manifestFile()
    if(!file)return false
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
  // After an app update, Chrome keeps launching the helper copied by an older
  // version. Replace it with the bundled one so the bridge handshake matches.
  // The old helper may have sent the transport token in the clear, so a new
  // token is issued first; the old helper keeps the old, now useless, config.
  async refreshHost():Promise<'not-registered'|'current'|'repaired'|'updated'> {
    if(!this.registered)return 'not-registered'
    const bridge=join(this.root,'bridge')
    if((await fs.lstat(bridge)).isSymbolicLink())throw Error('unsafe-setup-path')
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
    // Windows refuses to replace a helper Chrome is still running; the broker retries.
    await this.writeAtomic(target,exe,0o755)
    await this.writeConfig()
    return 'updated'
  }
  async prepare():Promise<void> {
    this.error=undefined
    try {
      protectExtensionDirectory(this.root)
      for(const name of ['extension','bridge']) {
        const dir=join(this.root,name)
        try{if((await fs.lstat(dir)).isSymbolicLink())throw Error('unsafe-setup-path')}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
      }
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
      const current=await fs.readFile(join(this.folder,'metadata.json'),'utf8').catch(()=>null)
      const incoming=await fs.readFile(join(this.assets,'chrome-extension','metadata.json'),'utf8')
      if(current!==incoming || !(await fs.stat(join(this.folder,'background.js')).catch(()=>null))) {
        const staging=join(this.root,'extension-staging'),backup=join(this.root,'extension-backup')
        for(const path of [staging,backup]) {try{if((await fs.lstat(path)).isSymbolicLink())throw Error('unsafe-setup-path')}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}}
        await fs.rm(staging,{recursive:true,force:true});await fs.cp(join(this.assets,'chrome-extension'),staging,{recursive:true})
        await fs.rm(backup,{recursive:true,force:true})
        if(await fs.stat(this.folder).catch(()=>null))await fs.rename(this.folder,backup)
        try{await fs.rename(staging,this.folder)}catch(e){await fs.rename(backup,this.folder).catch(()=>undefined);throw e}
      }
      const manifestBody=JSON.stringify({name:this.hostName,description:'RASED local quick apply bridge',path:resolve(target),type:'stdio',allowed_origins:[`chrome-extension://${EXTENSION_ID}/`]})
      if(this.platform==='win32'){
        const manifest=join(this.hostFolder,'native-host.json')
        await fs.writeFile(manifest,manifestBody)
        await exec('reg.exe',['add',`HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\${this.hostName}`,'/ve','/t','REG_SZ','/d',resolve(manifest),'/f'],{windowsHide:true})
      }else{
        const hostsDir=this.hostsDir(),manifestFile=this.manifestFile()
        if(!hostsDir||!manifestFile)throw Error('unsupported-platform')
        await fs.mkdir(hostsDir,{recursive:true})
        const tempFile=`${manifestFile}.${randomBytes(16).toString('hex')}.tmp`
        const handle=await fs.open(tempFile,'wx',0o644)
        try{
          try{await handle.writeFile(manifestBody)}finally{await handle.close()}
          const existing=await fs.lstat(manifestFile).catch(e=>{
            if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e
            return null
          })
          if(existing&&!existing.isFile())throw Error('unsafe-setup-path')
          await fs.rename(tempFile,manifestFile)
        }catch(e){
          await fs.unlink(tempFile).catch(()=>undefined)
          throw e
        }
      }
      this.registered=true;this.installed=true
    }catch(e){this.error=e instanceof Error?e.message:'setup-failed';throw Error('setup-failed',{cause:e})}
  }
  async inspect():Promise<void> {
    this.installed=!!await fs.stat(join(this.folder,'manifest.json')).catch(()=>null)
    if(this.platform==='win32'){
      try{const result=await exec('reg.exe',['query',`HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\${this.hostName}`,'/ve'],{windowsHide:true});this.registered=result.stdout.includes(join(this.hostFolder,'native-host.json'))}catch{this.registered=false}
    }else{
      this.registered=await this.isOwnManifest()
    }
  }
  async unregister():Promise<void> {
    if(this.platform==='win32'){
      if(!this.registered)return
      await exec('reg.exe',['delete',`HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\${this.hostName}`,'/f'],{windowsHide:true})
      this.registered=false
      return
    }
    const file=this.manifestFile()
    if(file&&await this.isOwnManifest()){
      await fs.unlink(file).catch(e=>{if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e})
    }
    this.registered=false
  }
}
