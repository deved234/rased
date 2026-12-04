import { lstatSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createConnection } from 'node:net'
import { EXTENSION_ID, record } from '../../src/shared/extension/protocol.js'
import { encodeFrame, FrameReader } from '../../src/main/extension/framing.js'
import { isOwnedUnixSocket, validBridgeConfig } from '../../src/main/extension/address.js'
import { createHello, createProof } from '../../src/main/extension/bridgeAuth.js'

if(process.argv.includes('--self-test')) {
  process.stdout.write(encodeFrame({type:'self-test',ok:true}));process.exit(0)
}
try {
  if(process.argv[2]!==`chrome-extension://${EXTENSION_ID}/`) throw new Error('origin-denied')
  const config:unknown=JSON.parse(readFileSync(join(dirname(process.execPath),'host-config.json'),'utf8'))
  if(!validBridgeConfig(config)) throw new Error('invalid-config')
  if(process.platform==='darwin'||process.platform==='linux'){
    const uid=process.getuid?.()
    if(uid===undefined||!isOwnedUnixSocket(config.pipe,uid,lstatSync))throw Error('unsafe-socket')
  }
  const hello=createHello()
  const socket=createConnection(config.pipe)
  let proofSent=false
  let authenticated=false
  const native=new FrameReader(value=>{if(!authenticated)throw new Error('not-connected');socket.write(encodeFrame(value))})
  const relay=new FrameReader(value=>{
    if(!proofSent){
      const proof=createProof(config.token,hello.nonce,value)
      if(!proof)throw Error('bridge-auth-failed')
      proofSent=true
      socket.write(encodeFrame(proof))
      return
    }
    if(!authenticated){
      if(!record(value)||value.type!=='bridge-ready'||Object.keys(value).length!==1)throw Error('bridge-auth-failed')
      authenticated=true
      clearTimeout(deadline)
      process.stdin.on('data',chunk=>{try{native.push(chunk)}catch{socket.destroy()}})
      process.stdin.resume()
      return
    }
    process.stdout.write(encodeFrame(value))
  })
  socket.on('connect',()=>socket.write(encodeFrame(hello)))
  socket.on('data',chunk=>{try{relay.push(chunk)}catch{socket.destroy()}})
  const finish=()=>process.exit(0)
  socket.on('error',finish);socket.on('close',finish);process.stdin.on('end',()=>socket.end())
  process.stdin.pause()
  const deadline=setTimeout(()=>socket.destroy(),5000).unref()
}catch{process.stderr.write('RASED native bridge unavailable\n');process.exit(1)}
