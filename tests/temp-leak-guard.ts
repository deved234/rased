import { readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'

function listRasedTempDirs(): Set<string> {
  const names = new Set<string>()
  for (const entry of readdirSync(tmpdir(), { withFileTypes: true })) {
    if (entry.isDirectory() && entry.name.startsWith('rased-')) names.add(entry.name)
  }
  return names
}

export function setup(): () => void {
  const before = listRasedTempDirs()
  return () => {
    if (process.env.RASED_ALLOW_TEMP_LEAKS === '1') return
    const leaked = [...listRasedTempDirs()].filter(name => !before.has(name)).sort()
    if (leaked.length > 0) {
      const shown = leaked.slice(0, 10).join(', ')
      const extra = leaked.length > 10 ? ` (+${leaked.length - 10} more)` : ''
      throw Error(`Vitest left ${leaked.length} new rased-* temp dir(s) in ${tmpdir()}: ${shown}${extra}`)
    }
  }
}
