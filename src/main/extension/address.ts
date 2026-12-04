import { createHash } from 'node:crypto'
import type { Stats } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { posix } from 'node:path'
import { record, secret } from '../../shared/extension/protocol.js'

export const SOCKET_BASENAME_RE = /^rased-extension-[0-9a-f]{24}\.sock$/
const MAX_UNIX_SOCKET_BYTES = 100
const hash = (v: string): string => createHash('sha256').update(v).digest('hex')

export function hostBinaryName(platform: NodeJS.Platform = process.platform): string {
  return platform === 'win32' ? 'rased-chrome-host.exe' : 'rased-chrome-host'
}

export function defaultNativeHostsDir(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  home: string = homedir()
): string | null {
  if (platform === 'darwin') return posix.join(home, 'Library', 'Application Support', 'Google', 'Chrome', 'NativeMessagingHosts')
  if (platform === 'linux') {
    const xdg = env.XDG_CONFIG_HOME
    const base = typeof xdg === 'string' && xdg.length > 0 && posix.isAbsolute(xdg) ? xdg : posix.join(home, '.config')
    return posix.join(base, 'google-chrome', 'NativeMessagingHosts')
  }
  return null
}

export function bridgeAddress(
  root: string,
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  uid: number = process.getuid?.() ?? 0,
  tmp: string = tmpdir()
): string {
  const id = hash(root).slice(0, 24)
  if (platform === 'win32') return `\\\\.\\pipe\\rased-extension-${id}`
  const name = `rased-extension-${id}.sock`
  const xdg = platform === 'linux' ? env.XDG_RUNTIME_DIR : undefined
  const primaryDir = typeof xdg === 'string' && xdg.length > 0 && posix.isAbsolute(xdg) ? posix.join(xdg, 'rased') : posix.join(root, 'run')
  const primary = posix.join(primaryDir, name)
  if (Buffer.byteLength(primary, 'utf8') <= MAX_UNIX_SOCKET_BYTES) return primary
  const fallback = posix.join(tmp, `rased-${uid}`, name)
  if (Buffer.byteLength(fallback, 'utf8') <= MAX_UNIX_SOCKET_BYTES) return fallback
  // macOS TMPDIR (/var/folders/.../T) can exceed the 104-byte sockaddr_un limit.
  return posix.join('/tmp', `rased-${uid}`, name)
}

export function validBridgeConfig(
  config: unknown,
  platform: NodeJS.Platform = process.platform
): config is { pipe: string; token: string } {
  if (!record(config) || typeof config.pipe !== 'string' || !secret(config.token)) return false
  if (platform === 'win32') return config.pipe.startsWith('\\\\.\\pipe\\rased-extension-')
  if (platform !== 'darwin' && platform !== 'linux') return false
  const p = config.pipe
  if (!posix.isAbsolute(p) || p.endsWith('/') || p.includes('\0') || p.includes('\\')) return false
  if (posix.normalize(p) !== p) return false
  return SOCKET_BASENAME_RE.test(posix.basename(p))
}

type SocketPathStat = Pick<Stats, 'uid' | 'mode' | 'isDirectory' | 'isSymbolicLink' | 'isSocket'>

export function isOwnedUnixSocket(pipe: string, uid: number, lstat: (path: string) => SocketPathStat): boolean {
  try {
    const dir = lstat(posix.dirname(pipe))
    if (dir.uid !== uid || dir.isSymbolicLink() || !dir.isDirectory() || (dir.mode & 0o077) !== 0) return false
    const socket = lstat(pipe)
    return socket.uid === uid && socket.isSocket()
  } catch { return false }
}
