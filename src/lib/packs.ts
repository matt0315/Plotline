// Packs: one live link per audience. Shared by the Worker (which cuts the event down before sending it)
// and the app (which shows the audience their part). Keep this file free of browser-only code.
import type { DocForm, EventDoc, LinkEdits, PackAudience, PackOptions, ScheduleItem } from '../types/event'
import { taskIsFor } from './tasks'
import { crewCost } from './roster'

/** Lower-case words that identify an audience in free-text run sheet owners and titles. */
const wordsFor = (d: EventDoc, a: PackAudience) => {
  const sup = a.kind === 'supplier' ? d.suppliers.find((s) => s.id === a.id) : undefined
  const person = a.kind === 'crew' ? d.crew.find((c) => c.id === a.id) : undefined
  return [sup?.name, sup?.category, a.kind === 'team' ? a.id : '', person?.name, person?.role].map((w) => (w ?? '').trim().toLowerCase()).filter((w) => w.length > 2)
}

/** Run sheet items that name this audience. */
export const namesThem = (d: EventDoc, a: PackAudience) => {
  const words = wordsFor(d, a)
  return (s: Pick<ScheduleItem, 'owner' | 'title'>) => words.some((w) => `${s.owner} ${s.title}`.toLowerCase().includes(w))
}

/** Crew ids this pack belongs to: the person, or everyone rostered on the team. */
export const packCrew = (d: EventDoc, a: PackAudience) =>
  new Set(a.kind === 'team' ? d.shifts.filter((s) => s.section === a.id).flatMap((s) => s.crewIds) : a.kind === 'crew' ? [a.id] : [])

/** Shifts this audience works: their own, their team's, or their company's. */
export const packShifts = (d: EventDoc, a: PackAudience) =>
  d.shifts.filter((s) => (a.kind === 'supplier' ? s.supplierId === a.id : a.kind === 'team' ? s.section === a.id : s.crewIds.includes(a.id)))

/** The organiser's own working, left out of every pack. Anything an audience should have is added back by name. */
const PRIVATE = { tasks: undefined, client: undefined, parts: undefined, rsvp: undefined, reminders: undefined, mood: undefined, inbox: undefined, venueList: undefined, tablePlan: undefined } satisfies Partial<EventDoc>

/** What someone holding this link may change. */
export const linkEdits = (p: { audience: PackAudience; opts: PackOptions }): LinkEdits | null =>
  p.audience.kind === 'public' ? null : p.audience.kind === 'client' ? { guests: !!p.opts.guests, tasks: true, mood: !!p.opts.mood } : { guests: false, tasks: true, mood: false }

/** The whole-plan link shows everything except what was marked private and who gets emailed. */
export const sharedDoc = (d: EventDoc): EventDoc => ({ ...d, tasks: d.tasks?.filter((t) => !t.private), client: d.client && { name: d.client.name, email: '' }, reminders: undefined, rsvp: undefined })

/** The event as one audience should see it: their times, their forms, and only the extras the organiser ticked. */
export const packDoc = (d: EventDoc, p: { audience: PackAudience; opts: PackOptions }): EventDoc => {
  const a = p.audience
  const o = p.opts
  if (a.kind === 'public') return publicDoc(d, o)
  if (a.kind === 'client') return clientDoc(d, o)
  const supId = a.kind === 'supplier' ? a.id : undefined
  const ours = packCrew(d, a)
  const mine = (f: DocForm) => !!f.attachedTo && ((f.attachedTo.kind === 'supplier' && f.attachedTo.id === supId) || (f.attachedTo.kind === 'crew' && ours.has(f.attachedTo.id)))
  const forThem = namesThem(d, a)
  return {
    ...d,
    ...PRIVATE,
    tasks: d.tasks?.filter(taskIsFor(d, a)),
    budget: [],
    budgetTarget: 0,
    // Caterers get meals, dietary and access needs by seat, never names or contact details.
    guests: o.dietary ? d.guests.filter((g) => g.rsvp !== 'no').map((g) => ({ ...g, name: '', group: '', side: undefined, email: '', phone: '', notes: '', plusOneOf: undefined, parts: undefined, from: undefined, reply: undefined })) : [],
    suppliers: d.suppliers
      .filter((s) => s.status !== 'declined')
      .map((s) => {
        const own = s.id === supId
        const show = own || o.contacts
        return { ...s, contact: show ? s.contact : '', email: show ? s.email : '', phone: show ? s.phone : '', quote: 0, paid: 0, dueDate: '', notes: own ? s.notes : '', budgetLineId: undefined, rule: undefined }
      }),
    crew: d.crew.map((c) => {
      const own = ours.has(c.id)
      const show = own || o.contacts
      return { ...c, phone: show ? c.phone : '', email: show ? c.email : '', rate: 0, notes: own ? c.notes : '' }
    }),
    docs: d.docs.filter(mine).map((f) => ({ ...f, responses: [] })),
    schedule: o.run ? d.schedule : d.schedule.filter(forThem),
    // The load list is worked out from the floor plan, so a load-list-only pack still needs its items.
    // Only the room setup in use; the alternatives are the organiser's working.
    layout: o.floor ? { ...d.layout, setups: undefined } : o.load ? { spaces: d.layout.spaces, items: d.layout.items } : { spaces: [], items: [] },
    // Without the site map they still get told where their own spot is.
    site: o.site ? d.site : { items: d.site.items.filter((i) => supId && i.supplierId === supId), zones: [], measures: [], lines: [] },
  }
}

/** Run sheet items the public would come for: the event itself, not the set-up or pack-down around it. */
const duringEvent = (d: EventDoc) => {
  const len = Math.max(1, Math.round(d.eventDays ?? 1))
  return (s: ScheduleItem) => {
    const day = s.day ?? 0
    return day === 0 ? s.phase === 'event' : day > 0 && day < len
  }
}

/** Where this audience sets up on the site map: the spots marked as theirs. */
export const packSpots = (d: EventDoc, a: PackAudience) => (a.kind === 'supplier' ? d.site.items.filter((i) => i.supplierId === a.id) : [])

/**
 * The event as the public should see it: the map, what's on and where to go.
 * No guests, suppliers, crew, money, forms, set-up or pack-down times, and none of the team's notes.
 */
const publicDoc = (d: EventDoc, o: PackOptions): EventDoc => ({
  ...d,
  ...PRIVATE,
  budget: [],
  budgetTarget: 0,
  guests: [],
  suppliers: [],
  crew: [],
  shifts: [],
  docs: [],
  schedule: o.run ? d.schedule.filter(duringEvent(d)).map((s) => ({ ...s, owner: '', notes: '' })) : [],
  layout: o.floor ? { ...d.layout, setups: undefined, setup: undefined } : { spaces: [], items: [] },
  site: o.site
    ? {
        ...d.site,
        // Cable runs and the team's notes are back-of-house.
        items: d.site.items.filter((i) => i.kind !== 'note').map((i) => ({ ...i, notes: undefined, supplierId: undefined })),
        lines: d.site.lines.filter((l) => l.kind !== 'cable'),
        measures: [],
      }
    : { items: [], zones: [], measures: [], lines: [] },
})

/**
 * The event as the client should see it: only the sections switched on.
 * Never the organiser's notes on guests or on other people's tasks, private tasks, quotes by supplier, crew, or anyone's contact details but the guests'.
 */
const clientDoc = (d: EventDoc, o: PackOptions): EventDoc => {
  const theirs = taskIsFor(d, CLIENT)
  return {
    ...d,
    ...PRIVATE,
    client: d.client && { name: d.client.name, email: '' },
    parts: o.guests ? d.parts : undefined,
    guests: o.guests ? d.guests.map((g) => ({ ...g, notes: '', seat: o.floor ? g.seat : undefined })) : [],
    tasks: d.tasks?.filter((t) => (o.tasks ? !t.private : theirs(t))).map((t) => (theirs(t) ? t : { ...t, notes: undefined })),
    mood: o.mood ? (d.mood ?? { notes: '', colors: [], pins: [] }) : undefined,
    // Names only, so tasks and run sheet arrivals can say who.
    suppliers:
      o.run || o.tasks
        ? d.suppliers
            .filter((s) => s.status !== 'declined')
            .map((s) => ({ ...s, contact: '', email: '', phone: '', quote: 0, paid: 0, dueDate: '', notes: '', budgetLineId: undefined, rule: undefined, ...(o.run ? {} : { arrival: '', departure: '' }) }))
        : [],
    crew: [],
    shifts: [],
    docs: [],
    schedule: o.run ? d.schedule : [],
    budgetTarget: o.budget ? d.budgetTarget : 0,
    // Figures are worked out here, because the quotes and rates they come from aren't sent.
    budget: o.budget
      ? d.budget.map((l) => {
          const s = l.supplierId ? d.suppliers.find((x) => x.id === l.supplierId) : undefined
          const live = l.supplierId ? (s && s.status !== 'declined' ? s.quote : 0) : l.source === 'crew' ? Math.round(crewCost(d)) : l.source === 'kit' ? 0 : l.actual
          return { ...l, actual: live, paid: l.supplierId ? (s?.paid ?? 0) : l.paid, supplierId: undefined, source: undefined }
        })
      : [],
    layout: o.floor ? { ...d.layout, setups: undefined } : { spaces: [], items: [] },
    site: o.site ? { ...d.site, items: d.site.items.map((i) => ({ ...i, notes: undefined })) } : { items: [], zones: [], measures: [], lines: [] },
  }
}

export const CLIENT: PackAudience = { kind: 'client', id: 'client', label: 'Client' }

export const VISITORS: PackAudience = { kind: 'public', id: 'visitors', label: 'Visitors' }

/** Sensible extras for each audience; the organiser can change them. */
export const defaultOptions = (d: EventDoc, a: PackAudience): PackOptions => {
  if (a.kind === 'client') return { floor: true, site: d.site.items.length > 0, run: true, load: false, dietary: false, contacts: false, guests: true, tasks: false, mood: true, budget: false }
  if (a.kind === 'public') return { floor: false, site: true, run: true, load: false, dietary: false, contacts: false }
  if (a.kind !== 'supplier') return { floor: true, site: true, run: false, load: false, dietary: false, contacts: true }
  const s = d.suppliers.find((x) => x.id === a.id)
  const what = `${s?.category} ${s?.name}`.toLowerCase()
  const venue = /venue/.test(what)
  return {
    floor: true,
    site: true,
    run: venue || /coordinat|planner|manage/.test(what),
    load: /hire|rental|marquee|tent|furniture|staging|av\b|audio|lighting/.test(what),
    dietary: /cater|food|chef|kitchen/.test(what),
    contacts: venue,
  }
}

/** Everyone who could get a pack: suppliers, roster teams and crew members. */
export const packAudiences = (d: EventDoc): PackAudience[] => [
  ...d.suppliers.filter((s) => s.status !== 'declined').map((s): PackAudience => ({ kind: 'supplier', id: s.id, label: s.name || s.category })),
  ...[...new Set(d.shifts.filter((s) => !s.supplierId && s.section).map((s) => s.section))].map((t): PackAudience => ({ kind: 'team', id: t, label: `${t} team` })),
  ...d.crew.map((c): PackAudience => ({ kind: 'crew', id: c.id, label: c.name || c.role })),
]
