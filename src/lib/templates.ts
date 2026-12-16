import type { BudgetLine, EventDoc, LayoutItem, Phase, ScheduleItem, Space, Task } from '../types/event'
import { convert } from './money'
import { addMinutes, toMinutes } from './time'
import { daysBetween } from './tasks'
import { uid } from './id'

/** A planner's own checklist, run sheet, budget or floor plan, kept to start the next event from. Nothing about the people at this one is saved. */
export type TemplateKind = 'tasks' | 'run' | 'budget' | 'layout'

interface TaskTpl extends Pick<Task, 'title' | 'notes' | 'before' | 'private'> {
  /** 'client', 'crew', or a supplier category to look for in the next event. */
  who?: string
}
interface RunTpl extends Omit<ScheduleItem, 'id' | 'time'> {
  /** Minutes from the event's start time. */
  at: number
}
type BudgetTpl = Pick<BudgetLine, 'category' | 'name' | 'estimate'> & { source?: BudgetLine['source'] }
interface LayoutTpl {
  spaces: Space[]
  items: LayoutItem[]
  tableKey?: string
}

export interface SavedTemplate {
  id: string
  kind: TemplateKind
  name: string
  made: string
  tasks?: TaskTpl[]
  run?: RunTpl[]
  budget?: { currency: string; lines: BudgetTpl[] }
  layout?: LayoutTpl
}

export const KIND_NAME: Record<TemplateKind, string> = { tasks: 'checklist', run: 'run sheet', budget: 'budget', layout: 'floor plan' }

export const sizeOf = (t: SavedTemplate) => {
  const n = t.tasks?.length ?? t.run?.length ?? t.budget?.lines.length ?? t.layout?.items.length ?? 0
  const what = t.kind === 'tasks' ? 'task' : t.kind === 'budget' ? 'line' : 'item'
  return `${n} ${what}${n === 1 ? '' : 's'}`
}

export const hasAnything = (d: EventDoc, kind: TemplateKind) => (kind === 'tasks' ? !!d.tasks?.length : kind === 'run' ? d.schedule.length > 0 : kind === 'budget' ? d.budget.length > 0 : d.layout.items.length + d.layout.spaces.length > 0)

/** ±12 hours around the start, so a 1 am pack-down stays after an evening event. */
const fromStart = (time: string, start: string) => {
  const n = toMinutes(time) - toMinutes(start)
  return Number.isNaN(n) ? 0 : ((n + 1440 + 720) % 1440) - 720
}

export const makeTemplate = (d: EventDoc, kind: TemplateKind, name: string): SavedTemplate => {
  const t: SavedTemplate = { id: uid('tp'), kind, name, made: new Date().toISOString() }
  if (kind === 'tasks')
    t.tasks = (d.tasks ?? []).map((x) => {
      // A fixed date only means something for this event, so keep how far ahead of it that was.
      const before = x.date ? (d.date ? daysBetween(x.date, d.date) : undefined) : x.before
      const who = x.who?.kind === 'supplier' ? d.suppliers.find((s) => s.id === x.who!.id)?.category : x.who?.kind
      return { title: x.title, ...(x.notes ? { notes: x.notes } : {}), ...(before != null ? { before } : {}), ...(x.private ? { private: true } : {}), ...(who ? { who } : {}) }
    })
  if (kind === 'run') t.run = d.schedule.map(({ id: _id, time, ...s }) => ({ ...s, at: fromStart(time, d.startTime) }))
  if (kind === 'budget') t.budget = { currency: d.currency, lines: d.budget.map((l) => ({ category: l.category, name: l.name, estimate: l.estimate, ...(l.source ? { source: l.source } : {}) })) }
  if (kind === 'layout')
    t.layout = { spaces: d.layout.spaces, items: d.layout.items.map((i) => (i.tent?.siteId ? { ...i, tent: { ...i.tent, siteId: undefined } } : i)), ...(d.layout.tableKey ? { tableKey: d.layout.tableKey } : {}) }
  return t
}

/** Put a template into an event (an Immer draft). `replace` clears what's there first; otherwise it's added. Floor plans are handled by the caller, which keeps the old one as a setup. */
export const applyTemplate = (d: EventDoc, t: SavedTemplate, replace: boolean) => {
  if (t.tasks) {
    const made = t.tasks.map(({ who, ...x }): Task => {
      const sup = who && who !== 'client' && who !== 'crew' ? d.suppliers.find((s) => s.category === who && s.status !== 'declined') : undefined
      return { ...x, id: uid('t'), ...(who === 'client' ? { who: { kind: 'client' } } : sup ? { who: { kind: 'supplier', id: sup.id } } : {}) }
    })
    d.tasks = replace ? made : [...(d.tasks ?? []), ...made]
  }
  if (t.run) {
    const made = t.run.map(({ at, ...s }): ScheduleItem => ({ ...s, id: uid('r'), time: addMinutes(d.startTime, at), phase: s.phase as Phase }))
    d.schedule = replace ? made : [...d.schedule, ...made]
  }
  if (t.budget) {
    const { currency, lines } = t.budget
    const kept = replace ? [] : d.budget
    // One live crew or kit line is enough.
    const made = lines.filter((l) => !l.source || !kept.some((k) => k.source === l.source)).map((l): BudgetLine => ({ ...l, id: uid('b'), estimate: convert(l.estimate, currency, d.currency), actual: 0, paid: 0 }))
    // Lines for suppliers already in this event pick their live figures back up.
    const taken = new Set(kept.map((k) => k.supplierId))
    for (const l of made) {
      if (l.source) continue
      const s = d.suppliers.find((x) => x.category === l.category && x.status !== 'declined' && !taken.has(x.id))
      if (!s) continue
      taken.add(s.id)
      l.supplierId = s.id
      s.budgetLineId = l.id
    }
    d.budget = [...kept, ...made]
    if (replace) for (const s of d.suppliers) if (!d.budget.some((l) => l.id === s.budgetLineId)) delete s.budgetLineId
  }
}
