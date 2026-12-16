import type { EventDoc, Pack } from '../src/types/event'
import { type AppEnv, HttpError, json, randomToken, readJson, requirePro, requireUser } from './lib'
import { packByToken } from './packs'
import { packDoc, sharedDoc } from '../src/lib/packs'
import { overlay } from './changes'
import { validZone } from './reminders'
import { countView } from './comments'
import { ensureRefCode } from './referral'

const docKey = (owner: string, id: string) => `events/${owner}/${id}.json`
const ID = /^[\w-]{3,64}$/

interface EventRow {
  id: string
  owner: string
  name: string
  type: string
  date: string | null
  share_token: string | null
  updated_at: string
}

export const ownEvent = async (env: AppEnv, id: string, userId: string) => {
  if (!ID.test(id)) throw new HttpError(400, 'Bad event id')
  const row = await env.DB.prepare('SELECT * FROM events WHERE id = ?').bind(id).first<EventRow>()
  if (!row || row.owner !== userId) throw new HttpError(404, 'Event not found')
  return row
}

export const listEvents = async (req: Request, env: AppEnv) => {
  const u = await requireUser(req, env)
  const { results } = await env.DB.prepare('SELECT id, name, type, date, updated_at FROM events WHERE owner = ? ORDER BY updated_at DESC').bind(u.id).all()
  return json(results)
}

export const getEvent = async (req: Request, env: AppEnv, id: string) => {
  const u = await requireUser(req, env)
  const row = await ownEvent(env, id, u.id)
  const obj = await env.FILES.get(docKey(row.owner, id))
  if (!obj) throw new HttpError(404, 'Event not found')
  return new Response(obj.body, { headers: { 'Content-Type': 'application/json' } })
}

/** Cloud sync is a Pro feature — enforced here, not just in the UI. */
export const putEvent = async (req: Request, env: AppEnv, id: string) => {
  const u = await requirePro(req, env)
  if (!ID.test(id)) throw new HttpError(400, 'Bad event id')
  const text = await req.text()
  if (text.length > 50_000_000) throw new HttpError(413, 'Event is too large')
  let doc: { id?: string; name?: string; type?: string; date?: string; meta?: { updated?: string }; inbox?: number; reminders?: { on?: boolean; tz?: string } }
  try {
    doc = JSON.parse(text)
  } catch {
    throw new HttpError(400, 'Invalid event')
  }
  if (doc.id !== id) throw new HttpError(400, 'Event id mismatch')
  const existing = await env.DB.prepare('SELECT owner FROM events WHERE id = ?').bind(id).first<{ owner: string }>()
  if (existing && existing.owner !== u.id) throw new HttpError(403, 'Not your event')

  await env.FILES.put(docKey(u.id, id), text, { httpMetadata: { contentType: 'application/json' } })
  await env.DB.prepare(
    `INSERT INTO events (id, owner, name, type, date, updated_at, inbox_seq, remind_tz) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET name = excluded.name, type = excluded.type, date = excluded.date, updated_at = excluded.updated_at, inbox_seq = excluded.inbox_seq, remind_tz = excluded.remind_tz`,
  )
    .bind(id, u.id, String(doc.name ?? '').slice(0, 200), String(doc.type ?? 'private'), doc.date || null, doc.meta?.updated ?? new Date().toISOString(), Math.max(0, Math.round(Number(doc.inbox) || 0)), doc.reminders?.on ? validZone(doc.reminders.tz) : null)
    .run()
  return json({ ok: true })
}

export const deleteEvent = async (req: Request, env: AppEnv, id: string) => {
  const u = await requireUser(req, env)
  const row = await ownEvent(env, id, u.id)
  await env.FILES.delete(docKey(row.owner, id))
  await env.DB.batch([
    env.DB.prepare('DELETE FROM form_responses WHERE event_id = ?').bind(id),
    env.DB.prepare('DELETE FROM packs WHERE event_id = ?').bind(id),
    env.DB.prepare('DELETE FROM comments WHERE event_id = ?').bind(id),
    env.DB.prepare('DELETE FROM link_views WHERE event_id = ?').bind(id),
    env.DB.prepare('DELETE FROM changes WHERE event_id = ?').bind(id),
    env.DB.prepare('DELETE FROM reminders_sent WHERE event_id = ?').bind(id),
    // Anyone who asked us to stop emailing stays on record, or the next event would start again.
    env.DB.prepare('DELETE FROM reminder_people WHERE event_id = ? AND stopped = 0').bind(id),
    env.DB.prepare('DELETE FROM events WHERE id = ?').bind(id),
  ])
  return json({ ok: true })
}

/* ---------- Share links ---------- */

export const getShare = async (req: Request, env: AppEnv, id: string) => {
  const u = await requireUser(req, env)
  const row = await env.DB.prepare('SELECT owner, share_token FROM events WHERE id = ?').bind(id).first<{ owner: string; share_token: string | null }>()
  if (!row || row.owner !== u.id) return json({ token: null })
  return json({ token: row.share_token })
}

export const createShare = async (req: Request, env: AppEnv, id: string) => {
  const u = await requirePro(req, env)
  const row = await ownEvent(env, id, u.id)
  const token = row.share_token ?? randomToken(24)
  await env.DB.prepare('UPDATE events SET share_token = ? WHERE id = ?').bind(token, id).run()
  return json({ token })
}

export const revokeShare = async (req: Request, env: AppEnv, id: string) => {
  const u = await requireUser(req, env)
  await ownEvent(env, id, u.id)
  await env.DB.prepare('UPDATE events SET share_token = NULL WHERE id = ?').bind(id).run()
  return json({ ok: true })
}

export const loadEvent = async (env: AppEnv, owner: string, id: string) => {
  const obj = await env.FILES.get(docKey(owner, id))
  return obj ? ((await obj.json()) as EventDoc) : null
}

/** The whole event behind a link, with changes that are still waiting to be merged laid over it. */
export const loadByToken = async (env: AppEnv, token: string) => {
  if (!token || token.length < 16) throw new HttpError(404, 'Link not found')
  const shared = await env.DB.prepare('SELECT id, owner FROM events WHERE share_token = ?').bind(token).first<{ id: string; owner: string }>()
  const found: { row: { id: string; owner: string }; pack?: Pack } | null = shared ? { row: shared } : await packByToken(env, token)
  if (!found) throw new HttpError(404, 'This link has expired or been turned off')
  const full = await loadEvent(env, found.row.owner, found.row.id)
  if (!full) throw new HttpError(404, 'Link not found')
  return { row: found.row, pack: found.pack, full: await overlay(env, full) }
}

/** A whole-event share link, or a pack for one audience — which gets the event cut down to their part. */
const byToken = async (env: AppEnv, token: string) => {
  const { row, pack, full } = await loadByToken(env, token)
  return { row, pack, doc: pack ? packDoc(full, pack) : sharedDoc(full) }
}

/** Anyone with the link: the event, plus metadata for its venue drawing (and which pack it is). */
export const getShared = async (req: Request, env: AppEnv, token: string) => {
  const { doc, pack, row: ev } = await byToken(env, token)
  // A page that's already open checks for news now and then; that isn't another visit.
  if (!new URL(req.url).searchParams.has('again')) await countView(req, env, token, ev.id, ev.owner).catch(() => {})
  const row = (id?: string) => (id ? env.DB.prepare('SELECT * FROM venue_plans WHERE id = ?').bind(id).first() : null)
  const plan = await row(doc.layout?.basePlan?.planId)
  const aerial = await row(doc.site?.overlay?.planId)
  // The owner's referral code, so "Made with Plotline" on the shared view credits them.
  const ref = await ensureRefCode(env, ev.owner).catch(() => null)
  return json({ doc, plan, aerial, ref, pack: pack ? { audience: pack.audience, opts: pack.opts } : null })
}

/** The venue drawing, or with ?id= the aerial photo — only images the shared event actually uses. */
export const getSharedPlanImage = async (req: Request, env: AppEnv, token: string) => {
  const { doc } = await byToken(env, token)
  const want = new URL(req.url).searchParams.get('id')
  const planId = want && want === doc.site?.overlay?.planId ? want : doc.layout?.basePlan?.planId
  const plan = planId ? await env.DB.prepare('SELECT owner FROM venue_plans WHERE id = ?').bind(planId).first<{ owner: string }>() : null
  const obj = plan && (await env.FILES.get(`plans/${plan.owner}/${planId}.png`))
  if (!obj) throw new HttpError(404, 'No venue drawing')
  return new Response(obj.body, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=300' } })
}

/* ---------- Crew form responses ---------- */

const MAX_PENDING = 500

export const submitResponse = async (req: Request, env: AppEnv, token: string) => {
  const { row, doc } = await byToken(env, token)
  const body = await readJson<{ formId?: string; response?: { id?: string } }>(req, 3_000_000)
  if (!body.formId || !doc.docs?.some((f) => f.id === body.formId)) throw new HttpError(404, 'Form not found')
  if (!body.response?.id || !ID.test(body.response.id)) throw new HttpError(400, 'Invalid response')
  const pending = await env.DB.prepare('SELECT COUNT(*) AS n FROM form_responses WHERE event_id = ?').bind(row.id).first<{ n: number }>()
  if ((pending?.n ?? 0) >= MAX_PENDING) throw new HttpError(429, 'Too many responses waiting — ask the organiser to open the plan')
  await env.DB.prepare('INSERT INTO form_responses (id, event_id, form_id, response) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO NOTHING')
    .bind(body.response.id, row.id, body.formId, JSON.stringify(body.response))
    .run()
  return json({ ok: true })
}

export const listResponses = async (req: Request, env: AppEnv, id: string) => {
  const u = await requireUser(req, env)
  await ownEvent(env, id, u.id)
  const { results } = await env.DB.prepare('SELECT id, form_id, response FROM form_responses WHERE event_id = ?').bind(id).all<{ id: string; form_id: string; response: string }>()
  return json(results.map((r) => ({ id: r.id, form_id: r.form_id, response: JSON.parse(r.response) })))
}

export const clearResponses = async (req: Request, env: AppEnv, id: string) => {
  const u = await requireUser(req, env)
  await ownEvent(env, id, u.id)
  const { ids } = await readJson<{ ids?: string[] }>(req)
  if (!Array.isArray(ids) || !ids.length) return json({ ok: true })
  await env.DB.batch(ids.slice(0, 500).map((r) => env.DB.prepare('DELETE FROM form_responses WHERE id = ? AND event_id = ?').bind(r, id)))
  return json({ ok: true })
}
