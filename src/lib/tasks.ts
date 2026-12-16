// The checklist. Shared by the Worker (reminder emails) and the app, so keep it free of browser-only code.
import type { EventDoc, PackAudience, Task, TaskWho } from '../types/event'

/** "2027-03-06" plus or minus days, without time zones getting involved. */
export const addDays = (date: string, days: number) => {
  const t = Date.parse(`${date}T00:00:00Z`)
  return Number.isNaN(t) ? '' : new Date(t + days * 86400_000).toISOString().slice(0, 10)
}

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400_000)

/** Today's date here, as "YYYY-MM-DD". */
export const today = () => {
  const n = new Date()
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`
}

/** When a task is due: its fixed date, or counted back from the event. Null when neither is known. */
export const dueDate = (t: Task, eventDate: string): string | null => t.date || (eventDate && t.before != null ? addDays(eventDate, -t.before) || null : null)

/** "12 weeks before", "the day before", "on the day", "3 days after" */
export const beforeLabel = (n: number) => {
  if (n === 0) return 'on the day'
  const a = Math.abs(n)
  const what = a === 1 ? 'the day' : a >= 56 || (a >= 14 && a % 7 === 0) ? `${Math.round(a / 7)} weeks` : a === 7 ? '1 week' : `${a} days`
  return `${what} ${n > 0 ? 'before' : 'after'}`
}

/** "Sat, Mar 6", with the year when it isn't this one. */
export const dateText = (date: string, now = today()) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC', ...(date.slice(0, 4) !== now.slice(0, 4) ? { year: 'numeric' } : {}) })

export const dueLabel = (date: string, now = today()) => {
  const n = daysBetween(now, date)
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  if (n === -1) return 'yesterday'
  return dateText(date, now)
}

const order = (t: Task, eventDate: string) => dueDate(t, eventDate) ?? (t.before != null ? `9998-${String(5000 - t.before).padStart(5, '0')}` : '9999')

/** Soonest first. Without an event date, the ones furthest ahead of the event come first. */
export const sortTasks = (list: Task[], eventDate: string) =>
  list.map((t, i) => ({ t, i, k: order(t, eventDate) })).sort((a, b) => a.k.localeCompare(b.k) || a.i - b.i).map((x) => x.t)

export const whoLabel = (d: Pick<EventDoc, 'suppliers' | 'crew' | 'client'>, who?: TaskWho): string => {
  if (!who) return 'Organiser'
  if (who.kind === 'client') return d.client?.name || 'Client'
  if (who.kind === 'supplier') {
    const s = d.suppliers.find((x) => x.id === who.id)
    return s ? s.name || s.category : 'A supplier'
  }
  const c = d.crew.find((x) => x.id === who.id)
  return c ? c.name || c.role : 'The team'
}

/** Whether a task belongs to the people a link is for. A team's link covers everyone rostered on it. */
export const taskIsFor = (d: Pick<EventDoc, 'shifts'>, a: PackAudience) => {
  const team = a.kind === 'team' ? new Set(d.shifts.filter((s) => s.section === a.id).flatMap((s) => s.crewIds)) : null
  return (t: Task) => {
    if (t.private || !t.who) return false
    if (a.kind === 'client') return t.who.kind === 'client'
    if (a.kind === 'supplier') return t.who.kind === 'supplier' && t.who.id === a.id
    if (a.kind === 'crew') return t.who.kind === 'crew' && t.who.id === a.id
    return !!team && t.who.kind === 'crew' && team.has(t.who.id ?? '')
  }
}

export const taskCounts = (d: EventDoc, now = today()) => {
  const open = (d.tasks ?? []).filter((t) => !t.done)
  const due = open.map((t) => dueDate(t, d.date)).filter((x): x is string => !!x)
  return { total: d.tasks?.length ?? 0, done: (d.tasks?.length ?? 0) - open.length, open: open.length, overdue: due.filter((x) => x < now).length, week: due.filter((x) => x >= now && daysBetween(now, x) <= 7).length }
}

/**
 * Fit a checklist written for a long run-up into the time actually left.
 * Anything that would already be late is spread over the first part of what remains, in its original order.
 */
export const squeeze = <T extends { before?: number }>(list: T[], daysLeft: number | null): T[] => {
  if (daysLeft == null || daysLeft < 0) return list
  const late = list.filter((t) => (t.before ?? 0) > daysLeft).sort((a, b) => b.before! - a.before!)
  if (!late.length) return list
  const next = Math.max(0, ...list.filter((t) => (t.before ?? 0) <= daysLeft).map((t) => t.before ?? 0))
  // At least four weeks to catch up where there's room, so a short run-up doesn't start with a task a day.
  const span = Math.max(1, Math.min(Math.max(daysLeft - next, 28), Math.ceil(daysLeft * 0.4)))
  const at = new Map(late.map((t, i) => [t, Math.max(0, daysLeft - Math.round(((i + 1) / late.length) * span))]))
  return list.map((t) => (at.has(t) ? { ...t, before: at.get(t)! } : t))
}

/* ---------- Reminder emails ---------- */

export type Stage = 'week' | 'day' | 'late'

/** Which nudge an open task is up to: a week out, the day before, or three days late. */
export const stageOf = (due: string, now: string): Stage | null => {
  const n = daysBetween(now, due)
  return n <= -3 ? 'late' : n < 0 ? null : n <= 1 ? 'day' : n <= 7 ? 'week' : null
}
