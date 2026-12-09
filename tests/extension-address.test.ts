import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, posix } from 'node:path'
import { describe, expect, it } from 'vitest'
import { bridgeAddress, hostBinaryName, isOwnedUnixSocket, validBridgeConfig } from '../src/main/extension/address.js'
import { ExtensionSetup } from '../src/main/extension/setup.js'
import { EXTENSION_ID, HOST_NAME } from '../src/shared/extension/identity.js'
import { quickApplySupported } from '../src/shared/quickApply.js'

const root = '/home/user/rased'
const id = createHash('sha256').update(root).digest('hex').slice(0, 24)
const socketName = 'rased-extension-' + id + '.sock'
const windowsPipe = '\\\\.\\pipe\\rased-extension-' + id
const token = 'c'.repeat(64)

describe('Quick Apply transport address', () => {
  it('preserves the Windows named pipe', () => {
    expect(bridgeAddress(root, 'win32', {}, 701, '/tmp')).toBe(windowsPipe)
  })

  it('uses XDG_RUNTIME_DIR only when it is absolute and on Linux', () => {
    expect(bridgeAddress(root, 'linux', { XDG_RUNTIME_DIR: '/run/user/701' }, 701, '/tmp')).toBe('/run/user/701/rased/' + socketName)
    expect(bridgeAddress(root, 'linux', { XDG_RUNTIME_DIR: 'relative' }, 701, '/tmp')).toBe(root + '/run/' + socketName)
    expect(bridgeAddress(root, 'darwin', { XDG_RUNTIME_DIR: '/ignored' }, 701, '/tmp')).toBe(root + '/run/' + socketName)
  })

  it('falls back when the UTF-8 length exceeds 100 bytes', () => {
    const short = '/' + 'a'.repeat(100 - '/run/'.length - socketName.length - 1)
    const long = short.replace('a', 'é')
    const fallback = bridgeAddress(long, 'darwin', {}, 701, '/custom-temp')
    expect(Buffer.byteLength(bridgeAddress(short, 'darwin', {}, 701, '/custom-temp'))).toBe(100)
    expect(posix.dirname(fallback)).toBe('/custom-temp/rased-701')
    expect(posix.basename(fallback)).toMatch(/^rased-extension-[0-9a-f]{24}\.sock$/)
    expect(bridgeAddress(long, 'darwin', {}, 701, '/' + 't'.repeat(100))).toBe('/tmp/rased-701/' + posix.basename(fallback))
  })

  it('uses the existing native host binary on supported platforms', () => {
    expect(hostBinaryName('win32')).toBe('rased-chrome-host.exe')
    expect(quickApplySupported('win32')).toBe(true)
    expect(quickApplySupported('darwin')).toBe(true)
    expect(quickApplySupported('linux')).toBe(true)
    expect(quickApplySupported('freebsd')).toBe(false)
  })
})

describe('standalone native host configuration', () => {
  const socket = '/tmp/' + socketName

  it('accepts the Windows pipe on Windows only', () => {
    expect(validBridgeConfig({ pipe: windowsPipe, token }, 'win32')).toBe(true)
    expect(validBridgeConfig({ pipe: socket, token }, 'win32')).toBe(false)
    expect(validBridgeConfig({ pipe: '\\\\.\\pipe\\unrelated', token }, 'win32')).toBe(false)
  })

  it.each(['darwin', 'linux'] as const)('requires a canonical RASED socket path and token on %s', platform => {
    expect(validBridgeConfig({ pipe: socket, token }, platform)).toBe(true)
    for (const pipe of [windowsPipe, socketName, '/tmp/../tmp/' + socketName, '/tmp/./' + socketName, '/tmp/wrong.sock', socket + '/', socket + '\0', socket.replace('.sock', '.SOCK')]) {
      expect(validBridgeConfig({ pipe, token }, platform), JSON.stringify(pipe)).toBe(false)
    }
    expect(validBridgeConfig({ pipe: socket, token: 'short' }, platform)).toBe(false)
  })

  it('requires a private, user-owned directory and a user-owned Unix socket', () => {
    const dir = { uid: 701, mode: 0o700, isDirectory: () => true, isSymbolicLink: () => false, isSocket: () => false }
    const endpoint = { ...dir, mode: 0o600, isDirectory: () => false, isSocket: () => true }
    const check = (parent = dir, file = endpoint) => isOwnedUnixSocket(socket, 701, path => {
      if (path === '/tmp') return parent
      if (path === socket) return file
      throw Error('unexpected-path')
    })
    expect(check()).toBe(true)
    expect(check({ ...dir, uid: 702 })).toBe(false)
    expect(check({ ...dir, isSymbolicLink: () => true })).toBe(false)
    expect(check({ ...dir, isDirectory: () => false })).toBe(false)
    expect(check({ ...dir, mode: 0o710 })).toBe(false)
    expect(check({ ...dir, mode: 0o704 })).toBe(false)
    expect(check(dir, { ...endpoint, uid: 702 })).toBe(false)
    expect(check(dir, { ...endpoint, isSocket: () => false })).toBe(false)
    expect(isOwnedUnixSocket(socket, 701, path => {
      if (path === '/tmp') return dir
      throw Error('missing-socket')
    })).toBe(false)
  })
})

it.each(['darwin', 'linux'] as const)('atomically registers and removes only its own browser manifests on %s', async platform => {
  const temp = await fs.mkdtemp(join(tmpdir(), 'rased-extension-setup-'))
  try {
    const assets = join(temp, 'assets'), bridgeAssets = join(assets, 'chrome-bridge'), extensionAssets = join(assets, 'chrome-extension')
    const profile = join(temp, 'app'), hostsDir = join(temp, 'chrome', 'NativeMessagingHosts')
    const host = 'synthetic native host', sha256 = createHash('sha256').update(host).digest('hex')
    await fs.mkdir(bridgeAssets, { recursive: true })
    await fs.mkdir(extensionAssets, { recursive: true })
    await fs.writeFile(join(bridgeAssets, 'rased-chrome-host'), host)
    await fs.writeFile(join(bridgeAssets, 'metadata.json'), JSON.stringify({ sha256 }))
    for (const name of ['NODE-LICENSE.txt', 'POSTJECT-LICENSE.txt']) await fs.writeFile(join(bridgeAssets, name), 'Fixture')
    await fs.writeFile(join(extensionAssets, 'metadata.json'), '{}')
    await fs.writeFile(join(extensionAssets, 'manifest.json'), '{}')

    const pipe = '/tmp/' + socketName
    const setup = new ExtensionSetup(profile, assets, pipe, token, HOST_NAME, hostsDir, platform)
    const manifestFile = join(hostsDir, 'chrome', HOST_NAME + '.json')
    const edgeManifest = join(hostsDir, 'edge', HOST_NAME + '.json')
    const braveManifest = join(hostsDir, 'brave', HOST_NAME + '.json')
    const otherManifest = join(hostsDir, 'chrome', 'test.other.json')
    const executable = join(setup.hostFolder, 'rased-chrome-host')
    await setup.prepare()
    expect(await fs.readFile(executable, 'utf8')).toBe(host)
    if (process.platform !== 'win32') expect((await fs.stat(executable)).mode & 0o777).toBe(0o755)
    expect(JSON.parse(await fs.readFile(join(setup.hostFolder, 'host-config.json'), 'utf8'))).toEqual({ pipe, token })
    expect(JSON.parse(await fs.readFile(manifestFile, 'utf8'))).toMatchObject({
      name: HOST_NAME, path: executable, type: 'stdio', allowed_origins: ['chrome-extension://' + EXTENSION_ID + '/']
    })
    for (const file of [edgeManifest, braveManifest]) {
      expect(await fs.readFile(file, 'utf8')).toBe(await fs.readFile(manifestFile, 'utf8'))
    }
    await fs.writeFile(otherManifest, '{}')
    await fs.writeFile(braveManifest, JSON.stringify({ path: 'foreign' }))
    const restarted = new ExtensionSetup(profile, assets, pipe, token, HOST_NAME, hostsDir, platform)
    await restarted.inspect()
    expect(restarted.installed).toBe(true)
    expect(restarted.registration).toEqual({ chrome: { registered: true }, edge: { registered: true }, brave: { registered: false } })
    await restarted.unregister()
    await expect(fs.stat(manifestFile)).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(fs.stat(edgeManifest)).rejects.toMatchObject({ code: 'ENOENT' })
    expect(await fs.readFile(braveManifest, 'utf8')).toBe(JSON.stringify({ path: 'foreign' }))
    expect(await fs.readFile(otherManifest, 'utf8')).toBe('{}')

    const foreign = JSON.stringify({ path: join(temp, 'foreign-host') })
    await fs.writeFile(manifestFile, foreign)
    await restarted.inspect()
    expect(restarted.registration.chrome.registered).toBe(false)
    await restarted.unregister()
    expect(await fs.readFile(manifestFile, 'utf8')).toBe(foreign)

    const foreignLink = join(temp, 'foreign.json')
    await fs.link(manifestFile, foreignLink)
    await restarted.prepare()
    expect(JSON.parse(await fs.readFile(manifestFile, 'utf8'))).toMatchObject({ path: executable })
    expect(await fs.readFile(foreignLink, 'utf8')).toBe(foreign)
    expect((await fs.readdir(join(hostsDir, 'chrome'))).sort()).toEqual([HOST_NAME + '.json', 'test.other.json'].sort())

    await restarted.unregister()
    // Windows directory junctions exercise the symlink guard without requiring symlink privileges.
    const linkTarget = process.platform === 'win32' ? extensionAssets : foreignLink
    await fs.symlink(linkTarget, manifestFile, process.platform === 'win32' ? 'junction' : 'file')
    await restarted.prepare('edge')
    expect(restarted.registration.chrome).toMatchObject({ registered: false, error: 'unsafe-setup-path' })
    expect(restarted.registration.edge.registered).toBe(true)
    await expect(restarted.prepare('chrome')).rejects.toThrow('setup-failed')
    expect(restarted.error).toBe('unsafe-setup-path')
    expect((await fs.lstat(manifestFile)).isSymbolicLink()).toBe(true)
    expect(await fs.readFile(foreignLink, 'utf8')).toBe(foreign)
    expect((await fs.readdir(join(hostsDir, 'chrome'))).sort()).toEqual([HOST_NAME + '.json', 'test.other.json'].sort())
  } finally {
    await fs.rm(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
  }
})

it.each(['win32', 'linux'] as const)('replaces a helper left by an older version on %s and leaves a current one alone', async platform => {
  const temp = await fs.mkdtemp(join(tmpdir(), 'rased-extension-refresh-'))
  try {
    const assets = join(temp, 'assets'), bridgeAssets = join(assets, 'chrome-bridge'), profile = join(temp, 'app')
    const extensionAssets = join(assets, 'chrome-extension')
    const host = 'authenticated native host', sha256 = createHash('sha256').update(host).digest('hex')
    await fs.mkdir(bridgeAssets, { recursive: true })
    await fs.writeFile(join(bridgeAssets, hostBinaryName(platform)), host)
    await fs.writeFile(join(bridgeAssets, 'metadata.json'), JSON.stringify({ sha256 }))
    const pipe = platform === 'win32' ? String.raw`\\.\pipe\rased-extension-` + 'a'.repeat(24) : '/tmp/' + socketName
    const setup = new ExtensionSetup(profile, assets, pipe, token, HOST_NAME, join(temp, 'hosts'), platform)
    const executable = join(setup.hostFolder, hostBinaryName(platform))
    await fs.mkdir(extensionAssets, { recursive: true })
    await fs.mkdir(setup.folder, { recursive: true })
    await fs.writeFile(join(extensionAssets, 'metadata.json'), '{"sha256":"current"}')
    await fs.writeFile(join(extensionAssets, 'background.js'), 'current extension')
    await fs.writeFile(join(setup.folder, 'metadata.json'), '{"sha256":"legacy"}')
    await fs.writeFile(join(setup.folder, 'background.js'), 'legacy extension')
    setup.installed = true
    expect(await setup.refreshHost()).toBe('not-registered')
    expect(await fs.readFile(join(setup.folder, 'background.js'), 'utf8')).toBe('legacy extension')
    await fs.mkdir(setup.hostFolder, { recursive: true })
    await fs.writeFile(executable, 'legacy native host')
    await fs.writeFile(join(setup.hostFolder, 'host-config.json'), JSON.stringify({ pipe: 'old', token }))
    setup.registration.chrome.registered = true
    expect(await setup.refreshHost()).toBe('updated')
    expect(await fs.readFile(executable, 'utf8')).toBe(host)
    expect(await fs.readFile(join(setup.folder, 'background.js'), 'utf8')).toBe('current extension')
    expect(await fs.readFile(join(profile, 'extension-backup', 'background.js'), 'utf8')).toBe('legacy extension')
    // A legacy helper may have leaked the old token, so replacing it issues a new one.
    expect(setup.token).toMatch(/^[a-f0-9]{64}$/)
    expect(setup.token).not.toBe(token)
    expect(await fs.readFile(join(profile, 'bridge-token'), 'utf8')).toBe(setup.token)
    const config = join(setup.hostFolder, 'host-config.json')
    expect(JSON.parse(await fs.readFile(config, 'utf8'))).toEqual({ pipe, token: setup.token })
    const rotated = setup.token
    expect(await setup.refreshHost()).toBe('current')
    expect(setup.token).toBe(rotated)
    expect(await fs.readFile(join(profile, 'extension-backup', 'background.js'), 'utf8')).toBe('legacy extension')
    expect((await fs.readdir(setup.hostFolder)).sort()).toEqual([hostBinaryName(platform), 'host-config.json'].sort())
    // A config left stale by an interrupted update is repaired on the next attempt.
    await fs.writeFile(config, '{"pipe":"old"')
    expect(await setup.refreshHost()).toBe('repaired')
    expect(JSON.parse(await fs.readFile(config, 'utf8'))).toEqual({ pipe, token: rotated })
    // The config is never written through a link.
    await fs.rm(config)
    const outside = join(temp, 'outside.txt')
    await fs.writeFile(outside, 'keep')
    await fs.symlink(process.platform === 'win32' ? bridgeAssets : outside, config, process.platform === 'win32' ? 'junction' : 'file')
    await expect(setup.refreshHost()).rejects.toThrow('unsafe-setup-path')
    expect(await fs.readFile(outside, 'utf8')).toBe('keep')
    await fs.rm(config, { recursive: false, force: true }).catch(() => fs.rmdir(config))
    expect(await setup.refreshHost()).toBe('repaired')
    await fs.writeFile(join(bridgeAssets, hostBinaryName(platform)), 'tampered')
    await fs.writeFile(executable, 'legacy native host')
    await expect(setup.refreshHost()).rejects.toThrow('host-integrity-failed')
    expect(await fs.readFile(executable, 'utf8')).toBe('legacy native host')
  } finally {
    await fs.rm(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
  }
})
