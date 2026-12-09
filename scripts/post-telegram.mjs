import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const LIMIT = 4096

export function prepareAnnouncement(source) {
  const text = source.replace(/^\uFEFF/, '').replace(/^\s*<!--[\s\S]*?-->(?:[ \t]*\r?\n)*/, '')
  const length = Array.from(text).length
  if (!text.trim()) throw Error('Telegram announcement is empty.')
  if (length > LIMIT) throw Error(`Telegram announcement is ${length} characters. The limit is ${LIMIT}.`)
  return { text, length }
}

export async function postAnnouncement(source, { token = process.env.TELEGRAM_BOT_TOKEN, fetchMessage = fetch } = {}) {
  const { text } = prepareAnnouncement(source)
  if (!token?.trim()) throw Error('TELEGRAM_BOT_TOKEN is required to post the announcement.')
  const url = `https://api.telegram.org/bot${token}/sendMessage`
  let response
  try {
    response = await fetchMessage(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: '@rased_app', text, disable_web_page_preview: false }),
      redirect: 'error',
      signal: AbortSignal.timeout(30_000)
    })
  } catch {
    throw Error('Telegram request failed before a response was received.')
  }
  const result = await response.json().catch(() => null)
  if (!response.ok || result?.ok !== true) {
    const description = typeof result?.description === 'string'
      ? result.description.replaceAll(url, '[redacted]').replaceAll(token, '[redacted]').replace(/[\r\n]/g, ' ')
      : 'No Telegram description available'
    throw Error(`${response.status} ${description}`)
  }
}

async function main() {
  const { values, positionals } = parseArgs({ options: { 'dry-run': { type: 'boolean' } }, allowPositionals: true })
  if (positionals.length !== 1) throw Error('Usage: node scripts/post-telegram.mjs [--dry-run] <file>')
  const source = await readFile(positionals[0], 'utf8')
  if (values['dry-run']) {
    const { text, length } = prepareAnnouncement(source)
    console.log(`${length} characters. First line: ${text.split(/\r?\n/, 1)[0]}`)
    return
  }
  await postAnnouncement(source)
  console.log('Telegram announcement posted.')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}
