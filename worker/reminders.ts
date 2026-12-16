import type { EventDoc, PackAudience, Task } from '../src/types/event'
import { daysBetween, dueDate, dueLabel, sortTasks, stageOf, whoLabel } from '../src/lib/tasks'
import { type AppEnv, HttpError, escapeHtml, isDev, json, randomToken, requireUser } from './lib'
import { loadEvent, ownEvent } from './events'
import { overlay } from './changes'

/** Reminders go out in the morning; the rest of the window catches up if an hour was missed. */
const FROM_HOUR = 8
const TO_HOUR = 11
const MAX_PEOPLE_PER_EVENT = 25
const MAX_EMAILS_PER_OWNER = 60

/** A time zone we can work in, or UTC. */
export const validZone = (tz: unknown): string => {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: String(tz) }).resolvedOptions().timeZone
  } catch {
    return 'UTC'
  }
}

const localNow = (tz: string, at = new Date()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(at).map((x) => [x.type, x.value]))
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) }
}

interface DueEvent {
  id: string
  owner: string
  email: string
  remind_tz: string
  remind_day: string | null
}

/** What we're about to send one person. */
interface Digest {
  email: string
  owner: boolean
  audience?: PackAudience
  tasks: Task[]
  /** For the organiser: things others are late with. */
  waiting: Task[]
  /** Nudges this covers, so they aren't repeated. */
  keys: string[]
}

const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/

/** Work out who should hear about what this morning. Pure, apart from the event it's given. */
export const digests = (d: EventDoc, ownerEmail: string, now: string, sent: Set<string>): Digest[] => {
  const r = d.reminders
  if (!r?.on) return []
  const people = new Map<string, Digest>()
  const person = (email: string, owner: boolean, audience?: PackAudience) => {
    const k = email.trim().toLowerCase()
    if (!people.has(k)) people.set(k, { email: k, owner, audience, tasks: [], waiting: [], keys: [] })
    return people.get(k)!
  }
  for (const t of sortTasks(d.tasks ?? [], d.date)) {
    const due = !t.done && t.title.trim() ? dueDate(t, d.date) : null
    if (!due || daysBetween(now, due) > 7) continue
    const stage = stageOf(due, now)
    const key = stage && `${t.id}:${due}:${stage}`
    const add = (p: Digest, list: 'tasks' | 'waiting', k: string | null) => {
      p[list].push(t)
      if (k && !sent.has(k)) p.keys.push(k)
    }
    if (!t.who) {
      if (r.me) add(person(ownerEmail, true), 'tasks', key)
      continue
    }
    if (stage === 'late' && r.me) add(person(ownerEmail, true), 'waiting', `${key}:o`)
    if (t.private) continue
    const { kind, id } = t.who
    const sup = kind === 'supplier' ? d.suppliers.find((s) => s.id === id && s.status !== 'declined') : undefined
    const email = kind === 'client' ? r.client && d.client?.email : kind === 'supplier' ? r.suppliers && sup?.email : r.crew && d.crew.find((c) => c.id === id)?.email
    if (email && EMAIL.test(email.trim())) add(person(email, email.trim().toLowerCase() === ownerEmail.toLowerCase(), { kind, id: id ?? 'client', label: '' }), 'tasks', key)
  }
  return [...people.values()].filter((p) => p.keys.length).slice(0, MAX_PEOPLE_PER_EVENT)
}

/** Titles and event names are typed by planners and land in other people's inboxes, so nothing in them may turn into a link. */
const plain = (s: string, max = 140) =>
  s
    .replace(/\s+/g, ' ')
    .replace(/https?:\/\//gi, '')
    .replace(/([\w-])\.(?=[a-z]{2,})/gi, '$1. ')
    .trim()
    .slice(0, max)

const compose = (d: EventDoc, p: Digest, now: string, links: { open?: string; stop?: string }, ownerEmail: string) => {
  const name = plain(d.name, 80) || 'your event'
  const row = (t: Task, who = false) => {
    const due = dueDate(t, d.date)!
    return { title: plain(t.title), due: `${due < now ? 'was due' : 'due'} ${dueLabel(due, now)}`, late: due < now, who: who ? plain(whoLabel(d, t.who), 60) : '' }
  }
  const tasks = p.tasks.slice(0, 20).map((t) => row(t))
  const waiting = p.waiting.slice(0, 20).map((t) => row(t, true))
  const subject = tasks.length === 1 ? `${name}: ${tasks[0].title} (${tasks[0].due})` : tasks.length ? `${name}: ${tasks.length} things to do` : `${name}: waiting on ${waiting.length} ${waiting.length === 1 ? 'task' : 'tasks'}`
  const why = p.owner
    ? 'You switched on checklist reminders for this event. You can turn them off on its Checklist page.'
    : `The organiser of ${name} (${ownerEmail}) uses Plotline to plan it and asked us to remind you. Reply to this email to reach them.`
  const open = links.open ? `${p.owner ? 'Open the checklist' : 'See your tasks and tick them off'}: ${links.open}` : ''
  const textRow = (t: ReturnType<typeof row>) => `- ${t.title}${t.who ? ` (${t.who})` : ''}, ${t.due}`
  const text = [tasks.length && `To do for ${name}:\n${tasks.map(textRow).join('\n')}`, waiting.length && `Waiting on others:\n${waiting.map(textRow).join('\n')}`, open, why, links.stop && `Stop these emails: ${links.stop}`].filter(Boolean).join('\n\n')
  const htmlRow = (t: ReturnType<typeof row>) =>
    `<li style="margin:0 0 10px"><strong style="color:#0f172a">${escapeHtml(t.title)}</strong>${t.who ? ` <span style="color:#64748b">· ${escapeHtml(t.who)}</span>` : ''}<br><span style="font-size:13px;color:${t.late ? '#b91c1c' : '#64748b'}">${escapeHtml(t.due[0].toUpperCase() + t.due.slice(1))}</span></li>`
  const list = (title: string, rows: ReturnType<typeof row>[]) => (rows.length ? `<h2 style="font-size:15px;margin:24px 0 10px;color:#0f172a">${escapeHtml(title)}</h2><ul style="margin:0;padding-left:20px">${rows.map(htmlRow).join('')}</ul>` : '')
  const html = `<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;max-width:520px;margin:auto;padding:24px;color:#334155;font-size:15px;line-height:1.5">
    <h1 style="font-size:20px;margin:0;color:#0f172a">${escapeHtml(name)}</h1>
    ${list('To do', tasks)}${list('Waiting on others', waiting)}
    ${links.open ? `<p style="margin:24px 0"><a href="${links.open}" style="display:inline-block;background:#4f46e5;color:#fff;padding:11px 18px;border-radius:8px;text-decoration:none;font-weight:600">${p.owner ? 'Open the checklist' : 'See your tasks'}</a></p>` : ''}
    <p style="color:#64748b;font-size:13px;border-top:1px solid #e2e8f0;padding-top:14px">${escapeHtml(why)}${links.stop ? ` <a href="${links.stop}" style="color:#64748b">Stop these emails</a>.` : ''}</p>
  </div>`
  return { subject: subject.slice(0, 180), text, html }
}

const sendFor = async (env: AppEnv, ev: DueEvent, now: string, budget: { left: number }) => {
  const stored = await loadEvent(env, ev.owner, ev.id)
  if (!stored) return 0
  const d = await overlay(env, stored)
  const [sentRows, packRows] = await Promise.all([
    env.DB.prepare('SELECT key FROM reminders_sent WHERE event_id = ?').bind(ev.id).all<{ key: string }>(),
    env.DB.prepare('SELECT token, audience FROM packs WHERE event_id = ?').bind(ev.id).all<{ token: string; audience: string }>(),
  ])
  const list = digests(d, ev.email, now, new Set(sentRows.results.map((r) => r.key)))
  const base = isDev(env) ? 'http://localhost:5174' : env.APP_URL
  const packs = packRows.results.map((r) => ({ token: r.token, a: JSON.parse(r.audience) as PackAudience }))
  let n = 0
  for (const p of list) {
    if (budget.left <= 0) break
    const link = p.owner ? undefined : packs.find((x) => x.a.kind === p.audience?.kind && x.a.id === p.audience?.id)?.token
    let stop: string | undefined
    if (!p.owner) {
      if (await env.DB.prepare('SELECT 1 FROM reminder_people WHERE email = ? AND stopped = 1').bind(p.email).first()) continue
      await env.DB.prepare('INSERT OR IGNORE INTO reminder_people (token, event_id, email) VALUES (?, ?, ?)').bind(randomToken(18), ev.id, p.email).run()
      const row = await env.DB.prepare('SELECT token FROM reminder_people WHERE event_id = ? AND email = ?').bind(ev.id, p.email).first<{ token: string }>()
      stop = `${base}/api/reminders/stop?t=${row!.token}`
    }
    const mail = compose(d, p, now, { open: p.owner ? `${base}/?e=${ev.id}` : link && `${base}/?s=${link}`, stop }, ev.email)
    try {
      await env.EMAIL.send({
        to: p.email,
        from: { email: env.EMAIL_FROM, name: env.APP_NAME || 'Plotline' },
        ...(p.owner ? {} : { replyTo: ev.email }),
        ...mail,
        ...(stop ? { headers: { 'List-Unsubscribe': `<${stop}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } } : {}),
      })
      budget.left--
      n++
      await env.DB.batch(p.keys.map((k) => env.DB.prepare('INSERT OR IGNORE INTO reminders_sent (event_id, key) VALUES (?, ?)').bind(ev.id, k)))
    } catch (e) {
      // Not marked as sent, so the next morning tries again.
      console.error('reminder', ev.id, e)
    }
  }
  return n
}

export const run = async (env: AppEnv, at = new Date()) => {
  // Changes already merged into their event are only kept for the activity list.
  await env.DB.prepare(`DELETE FROM changes WHERE created_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 days') AND seq <= (SELECT inbox_seq FROM events WHERE id = changes.event_id)`).run()

  // Pro only, and only around events that are still live.
  const { results } = await env.DB.prepare(
    `SELECT e.id, e.owner, u.email, e.remind_tz, e.remind_day FROM events e JOIN users u ON u.id = e.owner
     WHERE e.remind_tz IS NOT NULL AND (u.is_pro = 1 OR u.comp_until > datetime('now')) AND (e.date IS NULL OR e.date > date('now', '-45 days'))`,
  ).all<DueEvent>()
  const budgets = new Map<string, { left: number }>()
  for (const ev of results) {
    const { day, hour } = localNow(validZone(ev.remind_tz), at)
    if (hour < FROM_HOUR || hour > TO_HOUR || ev.remind_day === day) continue
    // Claim the day first, so two runs can't both send.
    const claim = await env.DB.prepare('UPDATE events SET remind_day = ? WHERE id = ? AND (remind_day IS NULL OR remind_day != ?)').bind(day, ev.id, day).run()
    if (!claim.meta.changes) continue
    if (!budgets.has(ev.owner)) budgets.set(ev.owner, { left: MAX_EMAILS_PER_OWNER })
    await sendFor(env, ev, day, budgets.get(ev.owner)!).catch((e) => console.error('reminders', ev.id, e))
  }
}

/** GET — addresses that have asked not to be reminded, so the organiser knows to call them instead. */
export const listStopped = async (req: Request, env: AppEnv, id: string) => {
  const u = await requireUser(req, env)
  await ownEvent(env, id, u.id)
  const { results } = await env.DB.prepare('SELECT DISTINCT email FROM reminder_people WHERE stopped = 1 AND email IN (SELECT email FROM reminder_people WHERE event_id = ?)').bind(id).all<{ email: string }>()
  return json({ stopped: results.map((r) => r.email) })
}

/* ---------- Stopping them ---------- */

const page = (body: string, status = 200) =>
  new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Plotline reminders</title><body style="font-family:system-ui,sans-serif;max-width:440px;margin:15vh auto;padding:0 20px;color:#334155;line-height:1.5">${body}</body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  )

const byStopToken = async (req: Request, env: AppEnv) => {
  const token = new URL(req.url).searchParams.get('t') ?? ''
  return env.DB.prepare('SELECT token, email FROM reminder_people WHERE token = ?').bind(token).first<{ token: string; email: string }>()
}

/** The link in the email asks first, because mail scanners open every link. */
export const stopPage = async (req: Request, env: AppEnv) => {
  const row = await byStopToken(req, env)
  if (!row) return page('<h1 style="font-size:20px">That link has expired</h1><p>You won’t get reminders for that event any more.</p>', 404)
  return page(
    `<h1 style="font-size:20px;color:#0f172a">Stop reminder emails?</h1><p>We won’t send ${escapeHtml(row.email)} any more checklist reminders, for this event or any other.</p><form method="post"><button style="background:#4f46e5;color:#fff;border:0;border-radius:8px;padding:11px 18px;font:600 15px system-ui;cursor:pointer">Stop reminders</button></form>`,
  )
}

export const stop = async (req: Request, env: AppEnv) => {
  const row = await byStopToken(req, env)
  if (!row) throw new HttpError(404, 'That link has expired')
  await env.DB.prepare('UPDATE reminder_people SET stopped = 1 WHERE token = ?').bind(row.token).run()
  return page('<h1 style="font-size:20px;color:#0f172a">Done</h1><p>You won’t get any more checklist reminders from Plotline.</p>')
}
