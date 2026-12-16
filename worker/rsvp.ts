import type { EventDoc, Guest, RsvpPage } from '../src/types/event'
import type { ReplyPerson } from '../src/lib/changes'
import { type AppEnv, HttpError, json, limit, newId, readJson, requirePro, requireUser, randomToken } from './lib'
import { loadEvent, ownEvent } from './events'
import { addChanges, line, overlay } from './changes'
import { countView } from './comments'
import { ensureRefCode } from './referral'

/** The page's link sits with the packs, under an audience the pack code refuses to open. */
const AUDIENCE = JSON.stringify({ kind: 'rsvp', id: 'rsvp', label: 'RSVP page' })
const MAX_PARTY = 12

const linkRow = (env: AppEnv, eventId: string) => env.DB.prepare('SELECT token FROM packs WHERE event_id = ? AND audience = ?').bind(eventId, AUDIENCE).first<{ token: string }>()

/* ---------- The organiser ---------- */

export const getLink = async (req: Request, env: AppEnv, id: string) => {
  const u = await requireUser(req, env)
  await ownEvent(env, id, u.id)
  return json({ token: (await linkRow(env, id))?.token ?? null })
}

export const createLink = async (req: Request, env: AppEnv, id: string) => {
  const u = await requirePro(req, env)
  await ownEvent(env, id, u.id)
  const have = await linkRow(env, id)
  if (have) return json({ token: have.token })
  const token = randomToken(18)
  await env.DB.prepare('INSERT INTO packs (token, event_id, owner, audience, opts) VALUES (?, ?, ?, ?, ?)').bind(token, id, u.id, AUDIENCE, '{}').run()
  return json({ token })
}

export const deleteLink = async (req: Request, env: AppEnv, id: string) => {
  const u = await requireUser(req, env)
  await ownEvent(env, id, u.id)
  await env.DB.prepare('DELETE FROM packs WHERE event_id = ? AND audience = ?').bind(id, AUDIENCE).run()
  return json({ ok: true })
}

/* ---------- Guests ---------- */

const open = async (env: AppEnv, token: string) => {
  const row = token.length >= 16 ? await env.DB.prepare('SELECT event_id, owner FROM packs WHERE token = ? AND audience = ?').bind(token, AUDIENCE).first<{ event_id: string; owner: string }>() : null
  if (!row) throw new HttpError(404, 'This page has been turned off. Check with your host')
  const d = await loadEvent(env, row.owner, row.event_id)
  if (!d?.rsvp) throw new HttpError(404, 'This page isn’t ready yet. Check with your host')
  return { d: await overlay(env, d), page: d.rsvp, owner: row.owner }
}

/** Closed once the reply-by day is over everywhere on Earth. */
const closed = (p: RsvpPage) => !!p.closes && Date.now() > Date.parse(`${p.closes}T23:59:59Z`) + 12 * 3600_000

const partsFor = (d: EventDoc, p: RsvpPage) => (d.parts ?? []).filter((x) => !p.skipParts?.includes(x.id))

/** GET — what the page says. No guest names. */
export const getPage = async (req: Request, env: AppEnv, token: string) => {
  const { d, page, owner } = await open(env, token)
  await countView(req, env, token, d.id, owner).catch(() => {})
  return json({
    name: d.name,
    type: d.type,
    date: d.date,
    time: d.startTime,
    venue: { name: d.venue.name, room: d.venue.room ?? '', address: d.venue.address, lat: d.venue.lat, lng: d.venue.lng },
    message: page.message,
    closes: page.closes,
    closed: closed(page),
    meals: page.meals,
    askDietary: page.askDietary,
    askNeeds: page.askNeeds,
    open: !!page.open,
    parts: page.open ? partsFor(d, page) : [],
    ref: await ensureRefCode(env, owner).catch(() => null),
  })
}

const words = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .replace(/['’]/g, '')
    .split(/[\s-]+/)
    .filter((w) => w && !/^(mr|mrs|ms|miss|mx|dr|prof|sir)$/.test(w))

/** Someone still listed as "Guest of Sam": nobody could look themselves up that way. */
export const isPlaceholder = (g: Pick<Guest, 'name' | 'plusOneOf'>) => !!g.plusOneOf && /^(guest of|plus.?one)\b/i.test(g.name.trim())

/** The same person if every word they typed is in the name we have, including first and last. */
const matches = (typed: string[], g: Guest) => {
  if (isPlaceholder(g)) return false
  const have = words(g.name)
  if (!have.length) return false
  if (typed.join(' ') === have.join(' ')) return true
  return typed.length > 1 && typed[0] === have[0] && typed[typed.length - 1] === have[have.length - 1] && typed.every((w) => have.includes(w))
}

/** Everyone who replies together: a guest, whoever they're the plus-one of, and that person's other plus-ones. */
const party = (d: EventDoc, g: Guest) => {
  const lead = (g.plusOneOf && d.guests.find((x) => x.id === g.plusOneOf)) || g
  return [lead, ...d.guests.filter((x) => x.plusOneOf === lead.id)].slice(0, MAX_PARTY)
}

/** POST { name } — the people who can reply under that name. Says nothing about what they eat or need, or what they answered. */
export const find = async (req: Request, env: AppEnv, token: string) => {
  await limit(req, env, `rsvp:${token}`)
  const { name } = await readJson<{ name?: string }>(req, 1000)
  const { d, page } = await open(env, token)
  const typed = words(line(name, 120))
  if (!typed.length) throw new HttpError(400, 'Type your name first')
  const asked = partsFor(d, page)
  const seen = new Set<string>()
  const parties = []
  for (const g of d.guests) {
    if (!matches(typed, g)) continue
    const p = party(d, g)
    if (seen.has(p[0].id)) continue
    seen.add(p[0].id)
    parties.push(
      p.map((x) => ({ id: x.id, name: isPlaceholder(x) ? '' : x.name, placeholder: isPlaceholder(x) ? x.name : '', replied: !!x.reply, parts: asked.filter((s) => x.parts?.[s.id]) })),
    )
    if (parties.length >= 5) break
  }
  return json({ parties })
}

/** POST { people, message } — a reply for one party. */
export const reply = async (req: Request, env: AppEnv, token: string) => {
  await limit(req, env, `rsvp:${token}`)
  const b = await readJson<{ people?: Partial<ReplyPerson>[]; message?: string }>(req, 20_000)
  const { d, page } = await open(env, token)
  if (closed(page)) throw new HttpError(410, 'Replies have closed. Please contact your host')
  if (!Array.isArray(b.people) || !b.people.length || b.people.length > MAX_PARTY) throw new HttpError(400, 'Choose who’s coming first')

  const first = d.guests.find((g) => g.id === b.people![0].id)
  const together = first ? party(d, first) : null
  if (!first && !page.open) throw new HttpError(404, 'We couldn’t find you on the list. Please search for your name again')
  const asked = partsFor(d, page)
  const meals = new Set(page.meals)
  const people = b.people.map((p): ReplyPerson => {
    // On the list: only people from the same party. Otherwise everyone in this reply is new, and gets an id from us.
    const g = together?.find((x) => x.id === p.id)
    if (together && !g) throw new HttpError(400, 'Please reply for one group at a time')
    const name = line(p.name, 120)
    if (!g && !name) throw new HttpError(400, 'Add a name for everyone')
    const parts = Object.fromEntries(asked.filter((s) => (g ? g.parts?.[s.id] : true) && typeof p.parts?.[s.id] === 'boolean').map((s) => [s.id, p.parts![s.id]]))
    return {
      id: g?.id ?? newId('g'),
      ...(name && (!g || isPlaceholder(g)) ? { name } : {}),
      coming: !!p.coming,
      ...(p.coming && meals.has(String(p.meal)) ? { meal: String(p.meal) } : {}),
      ...(p.coming && page.askDietary ? { dietary: line(p.dietary, 300) } : {}),
      ...(p.coming && page.askNeeds ? { needs: line(p.needs, 300) } : {}),
      ...(Object.keys(parts).length ? { parts } : {}),
    }
  })
  const message = String(b.message ?? '').trim().slice(0, 1000)
  await addChanges(env, d.id, first?.name || people[0].name || 'A guest', [{ op: 'rsvp', people, ...(message ? { message } : {}) }])
  return json({ ok: true })
}
