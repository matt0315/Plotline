import type { BudgetLine, EventDoc, Guest, Phase } from '../types/event'
import { formatMoney } from './money'
import { kitCost, kitRows } from './kit'
import { egressIssues, outsideRoom } from './capacity'
import { sightlineSummary } from './sightlines'
import { toMinutes } from './time'
import { crewCost, dayRole, doubleBookings, eventLength, openPositions } from './roster'
import { SITE_KIND_LABEL } from '../data/siteAssets'
import { lineLoad } from './siteLines'
import { siteCapacity } from './siteZones'
import { clearanceIssues, isSeating, seatsLocal } from './geometry'
import { taskCounts } from './tasks'

/* ---------- Budget ---------- */

export { crewCost } from './roster'

/** A line linked to a supplier or crew reads its numbers live from there. */
export const lineActual = (l: BudgetLine, d: EventDoc): number => {
  if (l.supplierId) {
    const s = d.suppliers.find((x) => x.id === l.supplierId)
    return s && s.status !== 'declined' ? s.quote : 0
  }
  if (l.source === 'crew') return crewCost(d)
  if (l.source === 'kit') return kitCost(d)
  return l.actual
}

export const linePaid = (l: BudgetLine, d: EventDoc): number => {
  if (l.supplierId) return d.suppliers.find((x) => x.id === l.supplierId)?.paid ?? 0
  return l.paid
}

export const budgetTotals = (d: EventDoc) => {
  let estimate = 0
  let actual = 0
  let paid = 0
  for (const l of d.budget) {
    estimate += l.estimate
    actual += lineActual(l, d)
    paid += linePaid(l, d)
  }
  /** What we expect to spend: real figures where we have them, estimates otherwise. */
  const forecast = d.budget.reduce((s, l) => {
    const a = lineActual(l, d)
    return s + (a > 0 ? a : l.estimate)
  }, 0)
  return { estimate, actual, paid, due: actual - paid, forecast, target: d.budgetTarget, variance: d.budgetTarget - forecast }
}

/* ---------- Seating ---------- */

export const seatKey = (itemId: string, index: number) => `${itemId}:${index}`

export const seatMap = (guests: Guest[]) => {
  const m = new Map<string, Guest>()
  for (const g of guests) if (g.seat) m.set(seatKey(g.seat.itemId, g.seat.index), g)
  return m
}

export const seatingStats = (d: EventDoc) => {
  const capacity = d.layout.items.filter(isSeating).reduce((s, i) => s + seatsLocal(i).length, 0)
  const attending = d.guests.filter((g) => g.rsvp !== 'no')
  const seated = attending.filter((g) => g.seat).length
  return { capacity, attending: attending.length, seated, unseated: attending.length - seated, invited: d.guests.length }
}

/** Meal choices of everyone who hasn't declined, most popular first, and how many haven't chosen. */
export const mealCounts = (guests: Guest[]) => {
  const m = new Map<string, [string, number]>()
  let none = 0
  for (const g of guests) {
    if (g.rsvp === 'no') continue
    const meal = g.meal?.trim()
    if (!meal) none++
    else m.set(meal.toLowerCase(), [m.get(meal.toLowerCase())?.[0] ?? meal, (m.get(meal.toLowerCase())?.[1] ?? 0) + 1])
  }
  return { list: [...m.values()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])), none }
}

/** Told apart by people with the common kinds of colour blindness, and dark enough for white initials. */
const MEAL_COLORS = ['#0072b2', '#c2410c', '#047857', '#b4457f', '#6d28d9', '#8c6d1f', '#0e7490', '#991b1b', '#4d7c0f', '#475569']
export const NO_MEAL = '#cbd5e1'

export interface MealColor {
  name: string
  color: string
  n: number
}

/** A colour for each meal, by lower-case name. In alphabetical order, so they don't shuffle as replies come in. */
export const mealColors = (guests: Guest[]) =>
  new Map(
    [...mealCounts(guests).list].sort((a, b) => a[0].localeCompare(b[0])).map(([name, n], i): [string, MealColor] => [name.toLowerCase(), { name, n, color: MEAL_COLORS[i % MEAL_COLORS.length] }]),
  )

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')

/* ---------- Run sheet ---------- */

export interface RunRow {
  id: string
  /** Days relative to the event date: negative = set-up days, 0…length-1 = event days, then pack-down days. */
  day: number
  time: string
  duration: number
  title: string
  owner: string
  location: string
  notes: string
  phase: Phase
  /** Where a derived row comes from — edit it there. */
  source?: { kind: 'supplier' | 'crew'; id: string }
}

/** Minutes relative to the start time, wrapped to ±12h so overnight builds and 1am pack-downs sort correctly. */
const relMinutes = (d: EventDoc, t: string) => {
  const m = toMinutes(t)
  if (Number.isNaN(m)) return 9999
  return ((m - toMinutes(d.startTime) + 1440 + 720) % 1440) - 720
}

/** The first event day splits into set-up, event and pack-down by the event's own items; other days take their role. */
const phaseFor = (d: EventDoc, day: number, time: string): Phase => {
  const len = eventLength(d)
  if (day !== 0) return dayRole(day, len)
  const t = relMinutes(d, time)
  const ev = d.schedule.filter((s) => s.phase === 'event' && !s.day)
  const lo = ev.length ? Math.min(...ev.map((s) => relMinutes(d, s.time))) : 0
  const hi = ev.length ? Math.max(...ev.map((s) => relMinutes(d, s.time) + s.duration)) : 240
  return t < lo ? 'setup' : t >= hi ? 'breakdown' : 'event'
}

/** Every day with something on it, plus every event day, in order. */
export const runDays = (d: EventDoc, rows: RunRow[] = runSheet(d)) => {
  const days = new Set(rows.map((r) => r.day))
  for (let i = 0; i < eventLength(d); i++) days.add(i)
  return [...days].sort((a, b) => a - b)
}

export const runSheet = (d: EventDoc): RunRow[] => {
  const rows: RunRow[] = d.schedule.map((s) => ({ ...s, day: s.day ?? 0, phase: (s.day ?? 0) === 0 ? s.phase : dayRole(s.day!, eventLength(d)) }))
  for (const s of d.suppliers) {
    if (s.status === 'declined') continue
    const who = s.name || s.category
    const ad = s.arrivalDay ?? 0
    const dd = s.departureDay ?? 0
    if (s.arrival)
      rows.push({ id: `sa-${s.id}`, day: ad, time: s.arrival, duration: 0, title: `${who} arrives`, owner: s.contact, location: '', notes: s.phone, phase: phaseFor(d, ad, s.arrival), source: { kind: 'supplier', id: s.id } })
    if (s.departure)
      rows.push({ id: `sd-${s.id}`, day: dd, time: s.departure, duration: 0, title: `${who} departs`, owner: s.contact, location: '', notes: '', phase: phaseFor(d, dd, s.departure), source: { kind: 'supplier', id: s.id } })
  }
  // Roster shifts appear on the day they're rostered.
  const names = new Map(d.crew.map((c) => [c.id, c.name || c.role]))
  for (const sh of d.shifts) {
    const sup = sh.supplierId ? d.suppliers.find((s) => s.id === sh.supplierId) : undefined
    const who = sup ? sup.name || sup.category : sh.crewIds.map((id) => names.get(id)).filter(Boolean).join(', ') || 'Unassigned'
    const gap = !sup && sh.crewIds.length < sh.needed ? ` · ${sh.needed - sh.crewIds.length} to fill` : ''
    rows.push({ id: `sh-${sh.id}`, day: sh.day, time: sh.start, duration: 0, title: `${sh.section}: ${sh.task || 'crew'}`, owner: who, location: sh.location, notes: `until ${sh.end}${gap}`, phase: phaseFor(d, sh.day, sh.start), source: { kind: 'crew', id: sh.id } })
  }
  const order: Record<Phase, number> = { setup: 0, event: 1, breakdown: 2 }
  return rows.sort((a, b) => a.day - b.day || order[a.phase] - order[b.phase] || relMinutes(d, a.time) - relMinutes(d, b.time))
}

/* ---------- Load list ---------- */

/** Kit to bring: floor-plan items (with stage parts and chairs) plus site-map assets. */
export const loadList = (d: EventDoc): [string, number][] => {
  const rows: [string, number][] = kitRows(d).map((r) => [r.label, r.qty])
  const site = new Map<string, number>()
  for (const s of d.site.items.filter((i) => i.kind !== 'note')) site.set(`${SITE_KIND_LABEL[s.kind]} (site)`, (site.get(`${SITE_KIND_LABEL[s.kind]} (site)`) ?? 0) + 1)
  return [...rows, ...site.entries(), ...lineLoad(d)].sort((a, b) => b[1] - a[1])
}

/** Categories where the venue insists on someone, but someone else is booked. */
export const ruleClashes = (d: EventDoc) =>
  d.suppliers.flatMap((required) => {
    if (required.rule !== 'required') return []
    const same = d.suppliers.filter((s) => s.category === required.category)
    const taken = same.filter((s) => s.status === 'booked' || s.status === 'paid')
    if (taken.some((s) => s.rule === 'required')) return []
    const booked = taken[0]
    // Report each category once, whichever required supplier comes first.
    return booked && same.find((s) => s.rule === 'required') === required ? [{ category: required.category, required, booked }] : []
  })

/* ---------- What to do next ---------- */

export type Tab = 'pack' | 'overview' | 'tasks' | 'mood' | 'layout' | 'site' | 'guests' | 'run' | 'suppliers' | 'budget' | 'docs' | 'crew'

export const nextSteps = (d: EventDoc): { text: string; tab: Tab }[] => {
  const out: { text: string; tab: Tab }[] = []
  const todo = taskCounts(d)
  if (todo.overdue) out.push({ text: `${todo.overdue} task${todo.overdue === 1 ? ' is' : 's are'} overdue`, tab: 'tasks' })
  if (todo.week) out.push({ text: `${todo.week} task${todo.week === 1 ? '' : 's'} due in the next 7 days`, tab: 'tasks' })
  if (!todo.total) out.push({ text: 'Start your checklist', tab: 'tasks' })
  const st = seatingStats(d)
  const at = d.venue.name.split(',')[0].trim()
  if (d.type !== 'festival') {
    if (at && !d.venue.room?.trim()) out.push({ text: `Which room at ${at}? Many venues have several`, tab: 'overview' })
    for (const s of d.layout.spaces.filter((x) => x.guess)) out.push({ text: `Check the size of ${s.name} with the venue. It’s our guess from your guest count`, tab: 'layout' })
  }
  const stray = outsideRoom(d)
  if (stray.length) out.push({ text: `${stray.length} table${stray.length === 1 ? ' is' : 's are'} outside the room`, tab: 'layout' })
  if (!d.guests.length && d.type !== 'festival') out.push({ text: 'Add your guest list — paste names straight in', tab: 'guests' })
  else if (st.unseated > 0) out.push({ text: `${st.unseated} attending guest${st.unseated === 1 ? '' : 's'} not seated yet`, tab: 'layout' })
  // Festivals are standing crowds — seat counts don't apply.
  if (d.type !== 'festival' && st.capacity < d.guestCount) out.push({ text: `Seats for ${st.capacity} but expecting ${d.guestCount}`, tab: 'layout' })
  const crowd = siteCapacity(d)
  if (crowd > 0 && crowd < d.guestCount) out.push({ text: `Site zones hold ${crowd.toLocaleString()} but expecting ${d.guestCount.toLocaleString()}`, tab: 'site' })
  const issues = clearanceIssues(d.layout.items)
  if (issues.length) out.push({ text: `${issues.length} spacing issue${issues.length === 1 ? '' : 's'} on the floor plan`, tab: 'layout' })
  for (const z of egressIssues(d)) out.push({ text: `${z.name}: ${z.short}`, tab: 'layout' })
  const sight = sightlineSummary(d.layout.items)
  if (sight.blocked.length) {
    const tables = [...sight.byTable.keys()].map((id) => d.layout.items.find((i) => i.id === id)?.label || 'a table').slice(0, 3)
    out.push({ text: `${sight.blocked.length} seat${sight.blocked.length === 1 ? ' can’t' : 's can’t'} see ${sight.focus!.label} (${tables.join(', ')}${sight.byTable.size > 3 ? '…' : ''})`, tab: 'layout' })
  }
  if (at && !d.venueList) out.push({ text: `Ask ${at} which suppliers it requires or prefers`, tab: 'suppliers' })
  for (const { category, required, booked } of ruleClashes(d)) out.push({ text: `${booked.name || 'A supplier'} is booked for ${category}, but the venue requires ${required.name || 'its own'}`, tab: 'suppliers' })
  const open = d.suppliers.filter((s) => s.status === 'researching' || s.status === 'quoted')
  if (open.length) out.push({ text: `${open.length} supplier${open.length === 1 ? '' : 's'} still to book`, tab: 'suppliers' })
  const b = budgetTotals(d)
  if (b.target > 0 && b.variance < 0) out.push({ text: `Forecast is ${formatMoney(-b.variance, d.currency)} over budget`, tab: 'budget' })
  const meals = mealCounts(d.guests)
  if (meals.list.length && meals.none) out.push({ text: `${meals.none} guest${meals.none === 1 ? ' hasn’t' : 's haven’t'} chosen a meal`, tab: 'guests' })
  const pending = d.guests.filter((g) => g.rsvp === 'pending').length
  if (pending) out.push({ text: `${pending} RSVP${pending === 1 ? '' : 's'} outstanding`, tab: 'guests' })
  if (!d.docs.some((f) => /risk/i.test(f.title)) && d.guestCount >= 100)
    out.push({ text: 'No risk assessment yet — recommended for 100+ guests', tab: 'docs' })
  if (!d.shifts.length) out.push({ text: 'Build your crew roster — set-up, service and pack-down', tab: 'crew' })
  const unfilled = openPositions(d)
  if (unfilled) out.push({ text: `${unfilled} rostered position${unfilled === 1 ? '' : 's'} still to fill`, tab: 'crew' })
  const clashes = doubleBookings(d)
  if (clashes.length) out.push({ text: `${clashes.length} crew double-booking${clashes.length === 1 ? '' : 's'} on the roster`, tab: 'crew' })
  return out
}
