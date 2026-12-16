import { useEffect } from 'react'
import { api } from '../lib/api'
import { applyReceived, type Received } from '../lib/changes'
import { toast } from '../components/ui'
import { useAccount } from './account'
import { useEvent } from './event'

const url = (eventId: string) => `/api/events/${encodeURIComponent(eventId)}/changes`
const s = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** "3 RSVPs", "Emma added 2 guests" */
const summary = (rows: Received[]) => {
  const n = (op: string) => rows.filter((r) => r.change.op === op).length
  const ticked = rows.filter((r) => r.change.op === 'task.done' && r.change.done).length
  const who = [...new Set(rows.filter((r) => r.change.op !== 'rsvp').map((r) => r.by))]
  const did = [n('guest.add') && `added ${s(n('guest.add'), 'guest')}`, n('guest.set') && `changed ${s(n('guest.set'), 'guest')}`, ticked && `ticked off ${s(ticked, 'task')}`, n('mood.add') && `added ${s(n('mood.add'), 'photo')}`].filter(Boolean)
  return [n('rsvp') && `${s(n('rsvp'), 'new RSVP')}`, did.length && `${who.length === 1 ? who[0] : s(who.length, 'person', 'people')} ${did.join(', ')}`].filter(Boolean).join(' · ') || `${s(rows.length, 'change')} from your links`
}

let pulling = false

/** Merge whatever has arrived through this event's links: RSVPs, the client's edits, ticked-off tasks. */
export const pullChanges = async () => {
  const { doc, readOnly } = useEvent.getState()
  const a = useAccount.getState()
  // Signed in is enough: someone whose Pro has lapsed still gets replies to the links they sent.
  if (!doc || readOnly || !a.cloud || !a.user || pulling) return
  pulling = true
  try {
    const rows = await api<Received[]>(`${url(doc.id)}?after=${doc.inbox ?? 0}`).catch(() => [])
    const now = useEvent.getState()
    if (!rows.length || now.readOnly || now.doc?.id !== doc.id) return
    now.receive((d) => applyReceived(d, rows))
    toast(summary(rows))
  } finally {
    pulling = false
  }
}

export const recentChanges = (eventId: string) => api<Received[]>(`${url(eventId)}?recent=1`).catch(() => [] as Received[])

/** While an event is open: check now, when the tab comes back, and every minute. */
export const useInbox = () => {
  const id = useEvent((e) => (e.readOnly ? undefined : e.doc?.id))
  const on = useAccount((a) => a.cloud && !!a.user)
  useEffect(() => {
    if (!id || !on) return
    pullChanges()
    const again = () => document.visibilityState === 'visible' && pullChanges()
    const timer = setInterval(again, 60_000)
    document.addEventListener('visibilitychange', again)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', again)
    }
  }, [id, on])
}
