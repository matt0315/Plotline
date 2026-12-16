import type { EventDoc, MoodPin, Pack, Rsvp } from '../src/types/event'
import { GUEST_FIELDS, MAX_PINS, applyReceived, type Change, type GuestPatch, type Received } from '../src/lib/changes'
import { linkEdits } from '../src/lib/packs'
import { taskIsFor } from '../src/lib/tasks'
import { type AppEnv, HttpError, json, limit, readJson, requireUser } from './lib'
import { loadByToken, ownEvent } from './events'

interface Row {
  seq: number
  by_name: string
  body: string
  created_at: string
}

/** Waiting to be merged. A stuck or abused link stops here rather than filling the database. */
const MAX_WAITING = 5000
const MAX_PER_REQUEST = 400

const toReceived = (r: Row): Received => ({ seq: r.seq, by: r.by_name, at: r.created_at, change: JSON.parse(r.body) as Change })

/** Lay changes the organiser's app hasn't merged yet over the stored event. */
export const overlay = async (env: AppEnv, d: EventDoc) => {
  const { results } = await env.DB.prepare('SELECT seq, by_name, body, created_at FROM changes WHERE event_id = ? AND seq > ? ORDER BY seq LIMIT ?').bind(d.id, d.inbox ?? 0, MAX_WAITING).all<Row>()
  applyReceived(d, results.map(toReceived))
  return d
}

export const addChanges = async (env: AppEnv, eventId: string, by: string, list: Change[]) => {
  if (!list.length) return
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM changes WHERE event_id = ? AND seq > (SELECT inbox_seq FROM events WHERE id = ?)').bind(eventId, eventId).first<{ n: number }>()
  if ((n?.n ?? 0) + list.length > MAX_WAITING) throw new HttpError(429, 'There are a lot of changes waiting. Ask the organiser to open the event first')
  await env.DB.batch(list.map((c) => env.DB.prepare('INSERT INTO changes (event_id, by_name, body) VALUES (?, ?, ?)').bind(eventId, by.slice(0, 80), JSON.stringify(c))))
}

/* ---------- Checking what came in ---------- */

const ID = /^[\w-]{3,64}$/
const RSVPS = new Set<Rsvp>(['pending', 'yes', 'no', 'maybe'])
const MAX_LEN: Record<string, number> = { name: 120, side: 60, group: 80, meal: 120, dietary: 300, needs: 300, email: 200, phone: 40, plusOneOf: 64 }
const IMAGE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/

const bad = (msg = 'That change isn’t allowed') => new HttpError(400, msg)
export const line = (v: unknown, max: number) =>
  String(v ?? '')
    // Control characters have no business in a name or a meal.
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .trim()
    .slice(0, max)

const cleanPatch = (d: EventDoc, raw: unknown): GuestPatch => {
  const r = (raw ?? {}) as Record<string, unknown>
  const set: GuestPatch = {}
  for (const k of GUEST_FIELDS) {
    if (r[k] === undefined) continue
    const v = line(r[k], MAX_LEN[k] ?? 20)
    if (k === 'rsvp' && !RSVPS.has(v as Rsvp)) throw bad()
    if (k === 'plusOneOf' && v && !ID.test(v)) throw bad()
    set[k] = v
  }
  if (r.notes) set.notes = String(r.notes).trim().slice(0, 1000)
  if (r.parts && typeof r.parts === 'object') {
    set.parts = {}
    for (const [id, v] of Object.entries(r.parts)) if (d.parts?.some((p) => p.id === id) && (v === '' || RSVPS.has(v as Rsvp))) set.parts[id] = v as Rsvp | ''
  }
  return set
}

const cleanPin = (raw: unknown): MoodPin => {
  const p = (raw ?? {}) as Partial<MoodPin>
  if (!ID.test(p.id ?? '') || typeof p.image !== 'string' || p.image.length > 400_000 || !IMAGE.test(p.image)) throw bad('That photo couldn’t be added')
  const size = (n: unknown) => Math.min(4000, Math.max(1, Math.round(Number(n) || 1)))
  return { id: p.id!, image: p.image, w: size(p.w), h: size(p.h), ...(p.caption ? { caption: line(p.caption, 120) } : {}) }
}

/** One change, rebuilt from only the parts this link may touch. `d` is the whole event, kept up to date as we go. */
const clean = (d: EventDoc, pack: Pack, raw: Change): Change => {
  const may = linkEdits(pack)
  if (!may || !raw || typeof raw !== 'object') throw bad()
  const id = 'id' in raw ? String(raw.id) : ''
  if ('id' in raw && !ID.test(id)) throw bad()
  switch (raw.op) {
    case 'guest.add':
      if (!may.guests) throw bad()
      return { op: 'guest.add', id, set: cleanPatch(d, raw.set) }
    case 'guest.set':
      if (!may.guests) throw bad()
      return { op: 'guest.set', id, set: cleanPatch(d, raw.set) }
    case 'guest.remove':
      // They can take back people they added. Anyone the organiser or an RSVP put there can only be marked as declined.
      if (!may.guests || d.guests.find((g) => g.id === id)?.from !== 'client') throw bad('Only the organiser can remove that guest')
      return { op: 'guest.remove', id }
    case 'task.done':
      if (!may.tasks || !d.tasks?.some((t) => t.id === id && taskIsFor(d, pack.audience)(t))) throw bad('That task isn’t yours to tick off')
      return { op: 'task.done', id, done: !!raw.done }
    case 'mood.add':
      if (!may.mood) throw bad()
      if ((d.mood?.pins.length ?? 0) >= MAX_PINS) throw bad(`The mood board holds ${MAX_PINS} photos`)
      return { op: 'mood.add', pin: cleanPin(raw.pin) }
    case 'mood.remove':
      if (!may.mood || d.mood?.pins.find((p) => p.id === id)?.from !== 'client') throw bad('Only the organiser can remove that photo')
      return { op: 'mood.remove', id }
    default:
      throw bad()
  }
}

/* ---------- People with a link ---------- */

/** POST { changes } — what the client, or someone with a pack, just did. */
export const postShared = async (req: Request, env: AppEnv, token: string) => {
  await limit(req, env, `edit:${token}`)
  const { row, pack, full } = await loadByToken(env, token)
  if (!pack) throw new HttpError(403, 'This link is view-only')
  const { changes } = await readJson<{ changes?: Change[] }>(req, 3_000_000)
  if (!Array.isArray(changes) || !changes.length) return json({ ok: true })
  if (changes.length > MAX_PER_REQUEST) throw new HttpError(413, 'Too many changes at once')
  const by = pack.audience.kind === 'client' ? full.client?.name || 'Client' : pack.audience.label
  const out: Change[] = []
  let refused = 0
  // Each is checked against the event as the ones before it left it, so "add, then remove" works.
  for (const raw of changes) {
    try {
      const c = clean(full, pack, raw)
      applyReceived(full, [{ seq: (full.inbox ?? 0) + 1, by, at: new Date().toISOString(), change: c }])
      out.push(c)
    } catch (e) {
      if (!(e instanceof HttpError)) throw e
      refused++
    }
  }
  await addChanges(env, row.id, by, out)
  return json({ ok: true, saved: out.length, refused })
}

/* ---------- The organiser ---------- */

/** GET ?after=SEQ — changes their copy hasn't merged. With ?recent=1, the latest ones for the activity list. */
export const listOwn = async (req: Request, env: AppEnv, id: string) => {
  const u = await requireUser(req, env)
  await ownEvent(env, id, u.id)
  const q = new URL(req.url).searchParams
  if (q.get('recent')) {
    // Photos are big and the list only says one was added.
    const { results } = await env.DB.prepare('SELECT seq, by_name, body, created_at FROM changes WHERE event_id = ? ORDER BY seq DESC LIMIT 40').bind(id).all<Row>()
    return json(results.map(toReceived).map((r) => (r.change.op === 'mood.add' ? { ...r, change: { ...r.change, pin: { ...r.change.pin, image: '' } } } : r)))
  }
  const { results } = await env.DB.prepare('SELECT seq, by_name, body, created_at FROM changes WHERE event_id = ? AND seq > ? ORDER BY seq LIMIT 1000').bind(id, Math.max(0, parseInt(q.get('after') ?? '') || 0)).all<Row>()
  return json(results.map(toReceived))
}
