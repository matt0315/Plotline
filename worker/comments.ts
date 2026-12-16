import { type AppEnv, HttpError, currentUser, json, newId, readJson, requireUser } from './lib'
import { ownEvent } from './events'
import { packByToken } from './packs'

interface Row {
  id: string
  event_id: string
  token: string
  link: string
  author: string
  body: string
  tab: string
  parent: string | null
  from_owner: number
  resolved: number
  seen: number
  created_at: string
}

const TABS = new Set(['pack', 'overview', 'layout', 'site', 'guests', 'run', 'suppliers', 'budget', 'docs', 'crew', 'tasks', 'mood'])
const MAX_PER_EVENT = 500

const out = (r: Row, forOwner: boolean) => ({
  id: r.id,
  author: r.author,
  body: r.body,
  tab: r.tab,
  parent: r.parent,
  fromOwner: !!r.from_owner,
  resolved: !!r.resolved,
  at: r.created_at,
  ...(forOwner ? { link: r.link, seen: !!r.seen } : {}),
})

/** Which event a link belongs to, and what to call the link. */
const linkFor = async (env: AppEnv, token: string) => {
  if (!token || token.length < 16) throw new HttpError(404, 'Link not found')
  const shared = await env.DB.prepare('SELECT id, owner FROM events WHERE share_token = ?').bind(token).first<{ id: string; owner: string }>()
  if (shared) return { eventId: shared.id, owner: shared.owner, link: 'Whole plan' }
  const pack = await packByToken(env, token)
  if (!pack) throw new HttpError(404, 'This link has expired or been turned off')
  return { eventId: pack.row.id, owner: pack.row.owner, link: pack.pack.audience.label }
}

const text = (v: unknown, max: number) => String(v ?? '').replace(/\s+$/g, '').slice(0, max)

/* ---------- People with a link ---------- */

/** Comments made through this link, with the organiser's replies. Nothing from other links. */
export const listShared = async (_req: Request, env: AppEnv, token: string) => {
  await linkFor(env, token)
  const { results } = await env.DB.prepare('SELECT * FROM comments WHERE token = ? ORDER BY created_at LIMIT 300').bind(token).all<Row>()
  return json(results.map((r) => out(r, false)))
}

export const postShared = async (req: Request, env: AppEnv, token: string) => {
  const l = await linkFor(env, token)
  const b = await readJson<{ author?: string; body?: string; tab?: string; parent?: string }>(req, 6000)
  const body = text(b.body, 2000).trim()
  const author = text(b.author, 60).trim()
  if (!body) throw new HttpError(400, 'Write a comment first')
  if (!author) throw new HttpError(400, 'Add your name so they know who it’s from')
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM comments WHERE event_id = ?').bind(l.eventId).first<{ n: number }>()
  if ((n?.n ?? 0) >= MAX_PER_EVENT) throw new HttpError(429, 'This plan has a lot of comments — ask the organiser to clear some')
  // A reply must answer a comment made through this same link.
  let parent: string | null = null
  if (b.parent) {
    const p = await env.DB.prepare('SELECT id, parent FROM comments WHERE id = ? AND token = ?').bind(b.parent, token).first<{ id: string; parent: string | null }>()
    if (!p) throw new HttpError(404, 'Comment not found')
    parent = p.parent ?? p.id
  }
  const row = { id: newId('c'), tab: TABS.has(b.tab ?? '') ? b.tab! : '' }
  await env.DB.prepare('INSERT INTO comments (id, event_id, token, link, author, body, tab, parent) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(row.id, l.eventId, token, l.link, author, body, row.tab, parent).run()
  // A new message reopens a thread the organiser had marked done.
  if (parent) await env.DB.prepare('UPDATE comments SET resolved = 0 WHERE id = ?').bind(parent).run()
  return json({ id: row.id })
}

/* ---------- The organiser ---------- */

export const listOwn = async (req: Request, env: AppEnv, id: string) => {
  const u = await requireUser(req, env)
  await ownEvent(env, id, u.id)
  const { results } = await env.DB.prepare('SELECT * FROM comments WHERE event_id = ? ORDER BY created_at').bind(id).all<Row>()
  return json(results.map((r) => out(r, true)))
}

/** Reply to a comment, mark a thread done (or open again), or mark everything as read. */
export const postOwn = async (req: Request, env: AppEnv, id: string) => {
  const u = await requireUser(req, env)
  await ownEvent(env, id, u.id)
  const b = await readJson<{ parent?: string; body?: string; resolve?: string; resolved?: boolean; seen?: boolean }>(req, 6000)
  if (b.seen) {
    await env.DB.prepare('UPDATE comments SET seen = 1 WHERE event_id = ? AND seen = 0').bind(id).run()
    return json({ ok: true })
  }
  if (b.resolve) {
    await env.DB.prepare('UPDATE comments SET resolved = ? WHERE id = ? AND event_id = ? AND parent IS NULL').bind(b.resolved === false ? 0 : 1, b.resolve, id).run()
    return json({ ok: true })
  }
  const body = text(b.body, 2000).trim()
  if (!body) throw new HttpError(400, 'Write a reply first')
  const p = await env.DB.prepare('SELECT * FROM comments WHERE id = ? AND event_id = ?').bind(b.parent ?? '', id).first<Row>()
  if (!p) throw new HttpError(404, 'Comment not found')
  const rid = newId('c')
  await env.DB.prepare('INSERT INTO comments (id, event_id, token, link, author, body, tab, parent, from_owner, seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1)')
    .bind(rid, id, p.token, p.link, 'Organiser', body, p.tab, p.parent ?? p.id)
    .run()
  return json({ id: rid })
}

/** Delete one comment and anything under it. */
export const deleteOwn = async (req: Request, env: AppEnv, id: string, commentId: string) => {
  const u = await requireUser(req, env)
  await ownEvent(env, id, u.id)
  await env.DB.prepare('DELETE FROM comments WHERE event_id = ? AND (id = ? OR parent = ?)').bind(id, commentId, commentId).run()
  return json({ ok: true })
}

/* ---------- Link opens ---------- */

/** Count an open of a link — but not the organiser checking their own. */
export const countView = async (req: Request, env: AppEnv, token: string, eventId: string, owner: string) => {
  const u = await currentUser(req, env).catch(() => null)
  if (u?.id === owner) return
  await env.DB.prepare(
    `INSERT INTO link_views (token, event_id, views, last_at) VALUES (?, ?, 1, datetime('now'))
     ON CONFLICT (token) DO UPDATE SET views = views + 1, last_at = excluded.last_at`,
  )
    .bind(token, eventId)
    .run()
}

/** Opens for every link of an event: the whole-plan link and each pack. */
export const listViews = async (req: Request, env: AppEnv, id: string) => {
  const u = await requireUser(req, env)
  await ownEvent(env, id, u.id)
  const { results } = await env.DB.prepare('SELECT token, views, last_at FROM link_views WHERE event_id = ?').bind(id).all<{ token: string; views: number; last_at: string | null }>()
  return json(results.map((r) => ({ token: r.token, views: r.views, last: r.last_at })))
}
