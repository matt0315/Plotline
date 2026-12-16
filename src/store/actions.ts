import type { EventDoc } from '../types/event'
import { storage } from './persistence'
import { gate } from './account'
import { update, useEvent } from './event'
import { useUI } from './ui'
import { FREE_EVENT_LIMIT } from '../lib/brand'
import { uid } from '../lib/id'
import { convert } from '../lib/money'
import { migrate } from './migrate'

/** Set the venue. Its rooms and supplier rules don't carry over from the last one. */
export const setVenue = (p: { name: string; address: string; lat: number; lng: number }) =>
  update((d) => {
    const same = d.venue.name === p.name
    d.venue = { name: p.name, address: p.address, lat: p.lat, lng: p.lng, zoom: 18, ...(same && d.venue.room ? { room: d.venue.room } : {}) }
    if (!same) delete d.venueList
  })

/** Name the ballroom or space, and the room outline with it if that still has our placeholder name. */
export const setRoom = (room: string) =>
  update((d) => {
    const only = d.layout.spaces.length === 1 ? d.layout.spaces[0] : undefined
    if (only && (only.name === 'Main room' || only.name === d.venue.room)) only.name = room || 'Main room'
    if (room) d.venue.room = room
    else delete d.venue.room
  }, 'venue-room')

/** Free plan holds one event. The single place that rule lives. */
export const canCreateEvent = async (): Promise<boolean> => {
  const n = (await storage().listEvents()).length
  return n < FREE_EVENT_LIMIT || gate('second-event')
}

export const createAndOpen = async (doc: EventDoc) => {
  await storage().saveEvent(doc)
  useEvent.getState().open(doc)
  await useEvent.getState().refreshEvents()
  useUI.getState().setScreen('workspace')
  useUI.getState().go('overview')
}

export const openEvent = async (id: string) => {
  const doc = await storage().loadEvent(id)
  if (!doc) return false
  useEvent.getState().open(migrate(doc))
  useUI.getState().setScreen('workspace')
  // Anything crew submitted from a share link while we were away.
  import('./responses').then(({ pullResponses }) => pullResponses(id)).catch(() => {})
  return true
}

export const deleteEvent = async (id: string) => {
  await storage().deleteEvent(id)
  if (useEvent.getState().doc?.id === id) useEvent.getState().close()
  await useEvent.getState().refreshEvents()
}

export const duplicateEvent = async (source: EventDoc, name?: string) => {
  if (!(await canCreateEvent())) return
  const now = new Date().toISOString()
  // Links, and the replies that came through them, stay with the original. So do reminders, or everyone would get two.
  await createAndOpen({ ...source, inbox: undefined, reminders: undefined, id: uid('e'), name: name ?? `${source.name} (copy)`, meta: { ...source.meta, created: now, updated: now } })
}

/** Switch the event's planning currency, optionally converting every amount at an approximate rate. */
export const setCurrency = (to: string, convertAmounts: boolean) =>
  update((d) => {
    const from = d.currency
    if (convertAmounts) {
      const c = (n: number) => convert(n, from, to)
      d.budgetTarget = c(d.budgetTarget)
      for (const l of d.budget) {
        l.estimate = c(l.estimate)
        l.actual = c(l.actual)
        l.paid = c(l.paid)
      }
      for (const s of d.suppliers) {
        s.quote = c(s.quote)
        s.paid = c(s.paid)
      }
      for (const p of d.crew) p.rate = c(p.rate)
    }
    d.currency = to
  })
