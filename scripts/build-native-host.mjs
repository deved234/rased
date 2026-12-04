import { build } from 'esbuild'
import { inject } from 'postject'
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'

const platform=process.platform
if(platform!=='win32'&&platform!=='darwin'&&platform!=='linux')throw Error('Unsupported native host platform: '+platform)
if((platform==='win32'||platform==='linux')&&process.arch!=='x64')throw Error(`Native host build requires ${platform} x64`)
if(platform==='darwin'&&process.arch!=='arm64'&&process.arch!=='x64')throw Error('Native host build requires macOS arm64 or x64')

const universal=platform==='darwin'&&process.env.RASED_UNIVERSAL_HOST==='1'
const targetArch=universal?'universal':process.arch
const binName=platform==='win32'?'rased-chrome-host.exe':'rased-chrome-host'
const work=resolve('out/native-host-build'),dest=resolve('resources/chrome-bridge')
mkdirSync(work,{recursive:true});mkdirSync(dest,{recursive:true})

const inputs=['scripts/build-native-host.mjs','native-host/src/index.ts','src/main/extension/address.ts','src/main/extension/bridgeAuth.ts','src/main/extension/framing.ts','src/shared/extension/protocol.ts','src/shared/extension/identity.ts','src/shared/quickApply.ts']
const digest=createHash('sha256').update(process.version);for(const input of inputs)digest.update(readFileSync(input));const sourceHash=digest.digest('hex')
const exe=resolve(dest,binName)
const previous=existsSync(resolve(dest,'metadata.json'))?JSON.parse(readFileSync(resolve(dest,'metadata.json'),'utf8')):null
if(previous?.sourceHash===sourceHash&&previous?.platform===platform&&previous?.arch===targetArch&&existsSync(exe)&&existsSync(resolve(dest,'NODE-LICENSE.txt'))&&existsSync(resolve(dest,'POSTJECT-LICENSE.txt'))&&createHash('sha256').update(readFileSync(exe)).digest('hex')===previous.sha256){console.log('Standalone native host already matches this source/runtime.');process.exit(0)}

await build({entryPoints:['native-host/src/index.ts'],bundle:true,platform:'node',format:'cjs',target:'node24',outfile:resolve(work,'host.cjs')})
const cfg=resolve(work,'sea-config.json'),blob=resolve(work,'host.blob')
writeFileSync(cfg,JSON.stringify({main:resolve(work,'host.cjs'),output:blob,disableExperimentalSEAWarning:true,useCodeCache:false,useSnapshot:false,execArgvExtension:'none'}))
const made=spawnSync(process.execPath,['--experimental-sea-config',cfg],{encoding:'utf8',windowsHide:true})
if(made.status!==0)throw Error(made.stderr)
const blobBytes=readFileSync(blob),fuse='NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2'

const selfTest=binary=>{
  const check=spawnSync(binary,['--self-test'],{windowsHide:true})
  if(check.status!==0||!check.stdout.includes(Buffer.from('self-test')))throw Error('Standalone native host self-test failed')
}

const buildMacSlice=async(nodeBin,outPath)=>{
  copyFileSync(nodeBin,outPath)
  chmodSync(outPath,0o755)
  const rm=spawnSync('codesign',['--remove-signature',outPath],{encoding:'utf8'})
  if(rm.status!==0)throw Error(rm.stderr||'codesign --remove-signature failed')
  await inject(outPath,'NODE_SEA_BLOB',blobBytes,{sentinelFuse:fuse,machoSegmentName:'NODE_SEA'})
  const sign=spawnSync('codesign',['--sign','-','--force',outPath],{encoding:'utf8'})
  if(sign.status!==0)throw Error(sign.stderr||'codesign --sign failed')
  chmodSync(outPath,0o755)
}

const fetchVerifiedDarwinNode=async(arch)=>{
  const baseUrl=`https://nodejs.org/dist/${process.version}`
  const tarballName=`node-${process.version}-darwin-${arch}.tar.gz`
  const sumsRes=await fetch(`${baseUrl}/SHASUMS256.txt`)
  if(!sumsRes.ok)throw Error(`Could not download SHASUMS256.txt for ${process.version}`)
  const sumsText=await sumsRes.text()
  const entry=sumsText.split(/\r?\n/).map(line=>line.trim().split(/\s+/)).find(([,name])=>name===tarballName)
  const expectedSha=entry?.[0]?.toLowerCase()
  if(!expectedSha||!/^[a-f0-9]{64}$/.test(expectedSha))throw Error(`Missing SHA256 for ${tarballName}`)
  const tarballPath=resolve(work,tarballName)
  let tarBytes=existsSync(tarballPath)?readFileSync(tarballPath):null
  if(!tarBytes||createHash('sha256').update(tarBytes).digest('hex')!==expectedSha){
    const tarRes=await fetch(`${baseUrl}/${tarballName}`)
    if(!tarRes.ok)throw Error(`Could not download ${tarballName}`)
    tarBytes=Buffer.from(await tarRes.arrayBuffer())
    if(createHash('sha256').update(tarBytes).digest('hex')!==expectedSha)throw Error(`SHA256 verification failed for ${tarballName}`)
    writeFileSync(tarballPath,tarBytes)
  }
  const extractDir=resolve(work,`node-${arch}`)
  rmSync(extractDir,{recursive:true,force:true});mkdirSync(extractDir,{recursive:true})
  const innerNode=`node-${process.version}-darwin-${arch}/bin/node`
  const untar=spawnSync('tar',['-xzf',tarballPath,'-C',extractDir,innerNode],{encoding:'utf8'})
  if(untar.status!==0)throw Error(untar.stderr||`Failed to extract ${innerNode}`)
  return resolve(extractDir,innerNode)
}

if(platform==='win32'){
  copyFileSync(process.execPath,exe)
  await inject(exe,'NODE_SEA_BLOB',blobBytes,{sentinelFuse:fuse})
  selfTest(exe)
}else if(platform==='linux'){
  copyFileSync(process.execPath,exe)
  await inject(exe,'NODE_SEA_BLOB',blobBytes,{sentinelFuse:fuse})
  chmodSync(exe,0o755)
  selfTest(exe)
}else if(!universal){
  await buildMacSlice(process.execPath,exe)
  selfTest(exe)
}else{
  const otherArch=process.arch==='arm64'?'x64':'arm64'
  const hostSlice=resolve(work,`host-${process.arch}`),otherSlice=resolve(work,`host-${otherArch}`)
  await buildMacSlice(process.execPath,hostSlice)
  selfTest(hostSlice)
  const otherNode=await fetchVerifiedDarwinNode(otherArch)
  await buildMacSlice(otherNode,otherSlice)
  const otherArchProbe=spawnSync('arch',[otherArch==='x64'?'-x86_64':'-arm64','/usr/bin/true'])
  if(otherArchProbe.status===0)selfTest(otherSlice)
  else console.log(`Skipped native host self-test because this runner cannot execute ${otherArch} binaries.`)
  const lipo=spawnSync('lipo',['-create',hostSlice,otherSlice,'-output',exe],{encoding:'utf8'})
  if(lipo.status!==0)throw Error(lipo.stderr||'lipo -create failed')
  const sign=spawnSync('codesign',['--sign','-','--force',exe],{encoding:'utf8'})
  if(sign.status!==0)throw Error(sign.stderr||'codesign --sign failed on universal host')
  chmodSync(exe,0o755)
  selfTest(exe)
}

// A workspace previously built for a different OS can contain the other executable.
rmSync(resolve(dest,platform==='win32'?'rased-chrome-host':'rased-chrome-host.exe'),{force:true})
writeFileSync(resolve(dest,'metadata.json'),JSON.stringify({sha256:createHash('sha256').update(readFileSync(exe)).digest('hex'),runtime:process.version,sourceHash,platform,arch:targetArch}))
copyFileSync(resolve('node_modules/postject/LICENSE'),resolve(dest,'POSTJECT-LICENSE.txt'))
const license=await fetch(`https://raw.githubusercontent.com/nodejs/node/${process.version}/LICENSE`)
if(!license.ok)throw Error('Could not obtain Node runtime license')
writeFileSync(resolve(dest,'NODE-LICENSE.txt'),await license.text())
console.log('Standalone native host built and self-tested (no system Node dependency).')
