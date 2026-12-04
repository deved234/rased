// Generate all icons from the centered, editable SVG source.
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import pngToIco from 'png-to-ico'
import {electronPath} from './cdp-tools.mjs'
const userData=mkdtempSync(join(tmpdir(),'rased-icons-'))
try{
  const env={...process.env,RASED_ICONS_USER_DATA:userData};delete env.ELECTRON_RUN_AS_NODE
  const result=spawnSync(electronPath(),[resolve('scripts/render-brand.mjs')],{env,windowsHide:true,stdio:'inherit'})
  if(result.error)throw result.error
  if(result.status!==0)throw Error('Brand rendering failed')
}finally{rmSync(userData,{recursive:true,force:true,maxRetries:10,retryDelay:200})}
const ico=await pngToIco(readFileSync(new URL('../resources/icon-master.png',import.meta.url)))
writeFileSync(new URL('../resources/icon.ico',import.meta.url),ico)
console.log('Centered SVG, PNG, ICO and tray icons generated')
