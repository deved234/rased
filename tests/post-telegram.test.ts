import { describe, expect, it, vi } from 'vitest'
// @ts-expect-error The standalone Node script is JavaScript.
import { postAnnouncement, prepareAnnouncement } from '../scripts/post-telegram.mjs'

describe('Telegram announcements', () => {
  it('strips one leading comment and preserves the announcement as plain text', async () => {
    const text = '  **RASED**\r\n\r\nراصد 🚀\r\n<!-- public text -->\r\n'
    const source = '\uFEFF<!-- Internal\r\nrelease note -->\r\n\r\n' + text
    expect(prepareAnnouncement(source).text).toBe(text)
    const fetchMessage = vi.fn<typeof fetch>().mockResolvedValue(new Response('{"ok":true}'))
    await postAnnouncement(source, { token: 'test-' + 'value', fetchMessage })
    expect(fetchMessage).toHaveBeenCalledOnce()
    const request = fetchMessage.mock.calls[0]?.[1]
    expect(request?.method).toBe('POST')
    expect(JSON.parse(String(request?.body))).toEqual({
      chat_id: '@rased_app',
      text,
      disable_web_page_preview: false
    })
  })

  it('enforces the 4096-character limit before making a request', async () => {
    const text = '🚀'.repeat(4096)
    const fetchMessage = vi.fn<typeof fetch>()
    expect(prepareAnnouncement(text).length).toBe(4096)
    await expect(postAnnouncement(text + '!', { fetchMessage })).rejects.toThrow('The limit is 4096')
    expect(fetchMessage).not.toHaveBeenCalled()
  })

  it('reports a missing token before making a request', async () => {
    const fetchMessage = vi.fn<typeof fetch>()
    await expect(postAnnouncement('RASED', { token: '', fetchMessage })).rejects.toThrow('TELEGRAM_BOT_TOKEN is required')
    expect(fetchMessage).not.toHaveBeenCalled()
  })

  it('reports only the HTTP status and the redacted Telegram description', async () => {
    const token = 'test-' + 'value'
    const fetchMessage = vi.fn<typeof fetch>().mockImplementation(async url => new Response(JSON.stringify({
      ok: false, description: `Rejected ${url} and ${token}`
    }), { status: 400 }))
    await expect(postAnnouncement('RASED', { token, fetchMessage })).rejects.toThrow('400 Rejected [redacted] and [redacted]')
  })
})
