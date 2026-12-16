// Changes that arrive through links: the client's edits, ticked-off tasks and RSVP replies.
// The server keeps them in order; the organiser's app merges them into the event, and the server lays any
// that haven't been merged yet over what it sends out. Both use applyChange, so they always agree.
// Keep this file free of browser-only code.
import type { EventDoc, Guest, ID, MoodPin, Rsvp } from '../types/event'

/** What a client can fill in about a guest. Everything else stays the organiser's. */
export const GUEST_FIELDS = ['name', 'side', 'group', 'rsvp', 'meal', 'dietary', 'needs', 'email', 'phone', 'plusOneOf'] as const
export type GuestField = (typeof GUEST_FIELDS)[number]
/** `notes` is added to what's there, never swapped in: links that can edit guests aren't shown the organiser's notes. */
export type GuestPatch = Partial<Record<GuestField, string>> & { parts?: Record<ID, Rsvp | ''>; notes?: string }

export interface ReplyPerson {
  id: ID
  /** Only for someone new, or a plus-one giving their real name. */
  name?: string
  coming: boolean
  meal?: string
  dietary?: string
  needs?: string
  /** Sub-event id → coming or not. */
  parts?: Record<ID, boolean>
}

export type Change =
  | { op: 'guest.add'; id: ID; set: GuestPatch }
  | { op: 'guest.set'; id: ID; set: GuestPatch }
  | { op: 'guest.remove'; id: ID }
  | { op: 'task.done'; id: ID; done: boolean }
  | { op: 'mood.add'; pin: MoodPin }
  | { op: 'mood.remove'; id: ID }
  | { op: 'rsvp'; people: ReplyPerson[]; message?: string }

export interface Received {
  seq: number
  /** Who made it: the client's name, a supplier, or the guest who replied. */
  by: string
  /** UTC ISO time. */
  at: string
  change: Change
}

export const MAX_PINS = 24

const blankGuest = (id: ID): Guest => ({ id, name: '', group: '', rsvp: 'pending', dietary: '', email: '', phone: '', notes: '' })

const OPTIONAL = new Set<string>(['side', 'meal', 'needs', 'plusOneOf'])

const patchGuest = (g: Guest, set: GuestPatch) => {
  const o = g as unknown as Record<string, unknown>
  for (const k of GUEST_FIELDS) {
    const v = set[k]
    if (v === undefined) continue
    if (!v && OPTIONAL.has(k)) delete o[k]
    else o[k] = v
  }
  if (set.parts) {
    const parts = { ...g.parts }
    for (const [id, v] of Object.entries(set.parts)) {
      if (v) parts[id] = v
      else delete parts[id]
    }
    if (Object.keys(parts).length) g.parts = parts
    else delete g.parts
  }
  if (set.notes && !g.notes.includes(set.notes)) g.notes = [g.notes, set.notes].filter(Boolean).join('\n')
  if (g.rsvp === 'no') delete g.seat
}

/**
 * A guest's own words about what they eat or need. Their second reply replaces their first,
 * but nothing the organiser wrote themselves is ever dropped.
 */
const theirWords = (had: string, before: string | undefined, now: string) => {
  const own = before && had.includes(before) ? had.replace(before, '').replace(/^[,\s]+|[,\s]+$/g, '').replace(/,\s*,/g, ',') : had.trim()
  if (!now) return own
  return own && own.toLowerCase().includes(now.toLowerCase()) ? own : [own, now].filter(Boolean).join(', ')
}

const applyReply = (d: EventDoc, people: ReplyPerson[], message: string | undefined, at: string) => {
  let first: ID | undefined
  for (const p of people) {
    let g = d.guests.find((x) => x.id === p.id)
    if (!g) {
      // Only an open page sends people who aren't on the list, and it always sends their name.
      if (!p.name) continue
      d.guests.push({ ...blankGuest(p.id), name: p.name, from: 'rsvp', ...(first ? { plusOneOf: first } : {}) })
      g = d.guests[d.guests.length - 1]
    } else if (p.name) g.name = p.name
    first ??= g.id
    g.rsvp = p.coming ? 'yes' : 'no'
    if (p.coming) {
      if (p.meal) g.meal = p.meal
      if (p.dietary !== undefined) g.dietary = theirWords(g.dietary, g.reply?.dietary, p.dietary)
      if (p.needs !== undefined) {
        const needs = theirWords(g.needs ?? '', g.reply?.needs, p.needs)
        if (needs) g.needs = needs
        else delete g.needs
      }
    } else delete g.seat
    for (const [id, yes] of Object.entries(p.parts ?? {})) {
      // Only gatherings they're invited to. Someone new on an open page is asked to all of them.
      if (g.from === 'rsvp' ? d.parts?.some((x) => x.id === id) : g.parts?.[id]) g.parts = { ...g.parts, [id]: yes ? 'yes' : 'no' }
    }
    g.reply = {
      at,
      ...(p.coming && p.dietary ? { dietary: p.dietary } : {}),
      ...(p.coming && p.needs ? { needs: p.needs } : {}),
      ...(message && p === people[0] ? { message } : {}),
    }
  }
}

/** Merge one change into an event, in place (an Immer draft in the app, a plain object on the server). Safe to repeat. */
export const applyChange = (d: EventDoc, c: Change, by: string, at: string) => {
  switch (c.op) {
    case 'guest.add':
      if (d.guests.some((g) => g.id === c.id)) return
      d.guests.push({ ...blankGuest(c.id), from: 'client' })
      return patchGuest(d.guests[d.guests.length - 1], c.set)
    case 'guest.set': {
      const g = d.guests.find((x) => x.id === c.id)
      return g && patchGuest(g, c.set)
    }
    case 'guest.remove':
      d.guests = d.guests.filter((g) => g.id !== c.id)
      return
    case 'task.done': {
      const t = d.tasks?.find((x) => x.id === c.id)
      if (!t) return
      if (c.done) {
        t.done ??= at
        t.doneBy = by
      } else {
        delete t.done
        delete t.doneBy
      }
      return
    }
    case 'mood.add':
      d.mood ??= { notes: '', colors: [], pins: [] }
      if (d.mood.pins.length < MAX_PINS && !d.mood.pins.some((p) => p.id === c.pin.id)) d.mood.pins.push({ ...c.pin, from: 'client' })
      return
    case 'mood.remove':
      if (d.mood) d.mood.pins = d.mood.pins.filter((p) => p.id !== c.id)
      return
    case 'rsvp':
      return applyReply(d, c.people, c.message, at)
  }
}

/** Merge everything this copy hasn't seen yet. */
export const applyReceived = (d: EventDoc, rows: Received[]) => {
  for (const r of rows) {
    if (r.seq <= (d.inbox ?? 0)) continue
    applyChange(d, r.change, r.by, r.at)
    d.inbox = r.seq
  }
}

/* ---------- The other direction: what did someone with a link just change? ---------- */

const samePart = (a: Guest, b: Guest): Record<ID, Rsvp | ''> | undefined => {
  if (a.parts === b.parts) return undefined
  const out: Record<ID, Rsvp | ''> = {}
  for (const id of new Set([...Object.keys(a.parts ?? {}), ...Object.keys(b.parts ?? {})])) if (a.parts?.[id] !== b.parts?.[id]) out[id] = b.parts?.[id] ?? ''
  return Object.keys(out).length ? out : undefined
}

const guestDiff = (a: Guest, b: Guest): GuestPatch | null => {
  const set: GuestPatch = {}
  for (const k of GUEST_FIELDS) if ((a[k] ?? '') !== (b[k] ?? '')) set[k] = (b[k] as string | undefined) ?? ''
  const parts = samePart(a, b)
  if (parts) set.parts = parts
  const notes = (b.notes.startsWith(a.notes) ? b.notes.slice(a.notes.length) : b.notes).trim()
  if (notes) set.notes = notes
  return Object.keys(set).length ? set : null
}

/** The smallest set of changes that turns one copy into the other. Only the things links can edit are compared. */
export const diffChanges = (a: EventDoc, b: EventDoc): Change[] => {
  const out: Change[] = []
  if (a.guests !== b.guests) {
    const was = new Map(a.guests.map((g) => [g.id, g]))
    const is = new Set(b.guests.map((g) => g.id))
    for (const g of a.guests) if (!is.has(g.id)) out.push({ op: 'guest.remove', id: g.id })
    for (const g of b.guests) {
      const old = was.get(g.id)
      if (old === g) continue
      const set = guestDiff(old ?? blankGuest(g.id), g)
      if (!old) out.push({ op: 'guest.add', id: g.id, set: set ?? {} })
      else if (set) out.push({ op: 'guest.set', id: g.id, set })
    }
  }
  if (a.tasks !== b.tasks) {
    const was = new Map((a.tasks ?? []).map((t) => [t.id, t]))
    for (const t of b.tasks ?? []) if (was.has(t.id) && !!was.get(t.id)!.done !== !!t.done) out.push({ op: 'task.done', id: t.id, done: !!t.done })
  }
  if (a.mood !== b.mood) {
    const was = new Set(a.mood?.pins.map((p) => p.id))
    const is = new Set(b.mood?.pins.map((p) => p.id))
    for (const p of a.mood?.pins ?? []) if (!is.has(p.id)) out.push({ op: 'mood.remove', id: p.id })
    for (const p of b.mood?.pins ?? []) if (!was.has(p.id)) out.push({ op: 'mood.add', pin: p })
  }
  return out
}

/* ---------- Saying what happened ---------- */

const FIELD_LABEL: Record<GuestField, string> = { name: 'name', side: 'side', group: 'group', rsvp: 'RSVP', meal: 'meal', dietary: 'dietary needs', needs: 'access needs', email: 'email', phone: 'phone', plusOneOf: 'plus-one' }

/** "Added Sam Chen", "Changed Sam Chen’s meal" */
export const describeChange = (d: EventDoc, c: Change): string => {
  const guest = (id: ID, set?: GuestPatch) => d.guests.find((g) => g.id === id)?.name || set?.name || 'a guest'
  switch (c.op) {
    case 'guest.add':
      return `Added ${guest(c.id, c.set)}`
    case 'guest.set': {
      const what = [...GUEST_FIELDS.filter((k) => c.set[k] !== undefined).map((k) => FIELD_LABEL[k]), ...(c.set.parts ? ['other events'] : []), ...(c.set.notes ? ['notes'] : [])]
      return `Changed ${guest(c.id, c.set)}’s ${what.join(', ')}`
    }
    case 'guest.remove':
      return 'Took someone they’d added off the list'
    case 'task.done':
      return `${c.done ? 'Ticked off' : 'Reopened'} “${d.tasks?.find((t) => t.id === c.id)?.title || 'a task'}”`
    case 'mood.add':
      return 'Added a photo to the mood board'
    case 'mood.remove':
      return 'Removed a photo from the mood board'
    case 'rsvp': {
      const yes = c.people.filter((p) => p.coming).length
      return `Replied: ${yes === c.people.length ? (yes === 1 ? 'coming' : `all ${yes} coming`) : yes ? `${yes} of ${c.people.length} coming` : 'can’t come'}`
    }
  }
}
