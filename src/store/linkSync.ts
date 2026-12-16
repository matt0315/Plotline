import type { EventDoc } from '../types/event'
import { api } from '../lib/api'
import { diffChanges } from '../lib/changes'
import { loadCloudShare } from '../lib/share'
import { useEvent } from './event'

/**
 * Keeps a shared link that can edit (the client's, or a supplier ticking off tasks) in step with the server.
 * Their edits go up as small changes rather than the whole event, so they can't overwrite the organiser's work.
 */
const WAIT = 1500
const REFRESH = 60_000
const PER_REQUEST = 200

export const startLinkSync = (token: string, opened: EventDoc) => {
  /** The event as the server last had it from us. */
  let synced = opened
  let timer: ReturnType<typeof setTimeout> | undefined
  let sending = false
  let fails = 0

  const url = `/api/shared/${encodeURIComponent(token)}/changes`
  const pending = () => {
    const d = useEvent.getState().doc
    return d ? diffChanges(synced, d) : []
  }

  const refresh = async (force = false) => {
    if (sending || (!force && pending().length)) return
    const before = useEvent.getState().doc
    const fresh = await loadCloudShare(token, true)
    // They may have typed something while we were asking.
    if (!fresh || useEvent.getState().doc !== before) return
    synced = fresh.doc
    useEvent.setState({ doc: fresh.doc, past: [], future: [], lastKey: null })
  }

  const send = async (leaving = false) => {
    clearTimeout(timer)
    if (sending && !leaving) return
    const target = useEvent.getState().doc
    const list = pending()
    if (!target) return
    if (!list.length) return useEvent.setState({ saveState: 'saved' })
    sending = true
    try {
      let refused = 0
      for (let i = 0; i < list.length; i += PER_REQUEST) {
        const r = await api<{ refused?: number }>(url, { method: 'POST', json: { changes: list.slice(i, i + PER_REQUEST) }, ...(leaving ? { keepalive: true } : {}) })
        refused += r.refused ?? 0
      }
      synced = target
      fails = 0
      sending = false
      // Something wasn't allowed: show what the event really looks like now.
      if (refused) await refresh(true)
      if (pending().length) queue()
      else useEvent.setState({ saveState: 'saved' })
    } catch {
      sending = false
      fails++
      useEvent.setState({ saveState: 'error' })
      timer = setTimeout(send, Math.min(30_000, 2000 * 2 ** fails))
    }
  }

  const queue = () => {
    clearTimeout(timer)
    useEvent.setState({ saveState: 'saving' })
    timer = setTimeout(send, WAIT)
  }

  useEvent.subscribe((s, prev) => {
    if (s.doc && s.doc !== prev.doc && s.doc !== synced && s.readOnly) queue()
  })
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? pending().length && send(true) : refresh()))
  window.addEventListener('beforeunload', (e) => {
    if (!pending().length) return
    send(true)
    e.preventDefault()
  })
  setInterval(() => document.visibilityState === 'visible' && refresh(), REFRESH)
}
