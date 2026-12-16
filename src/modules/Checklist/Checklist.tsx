import { useMemo, useState } from 'react'
import { Bell, ChevronDown, ChevronRight, ListChecks, Lock, Plus, StickyNote, Trash2 } from 'lucide-react'
import type { EventDoc, Task, TaskWho } from '../../types/event'
import { update, useCanEdit, useEvent } from '../../store/event'
import { useAccount } from '../../store/account'
import { useUI } from '../../store/ui'
import { beforeLabel, dueDate, dueLabel, daysBetween, sortTasks, taskCounts, taskIsFor, today, whoLabel } from '../../lib/tasks'
import { CLIENT } from '../../lib/packs'
import { CHECKLIST_SIZE, starterTasks } from '../../data/checklists'
import { EVENT_TEMPLATES } from '../../data/eventTemplates'
import { daysUntil } from '../../lib/time'
import { track } from '../../lib/track'
import { uid } from '../../lib/id'
import { TemplatesButton } from '../../components/Templates'
import { Button, Empty, IconButton, PageHeader, focusSoon } from '../../components/ui'
import { RemindersDialog } from './Reminders'

const edit = (id: string, fn: (t: Task) => void, key?: string) =>
  update((d) => {
    const t = d.tasks?.find((x) => x.id === id)
    if (t) fn(t)
  }, key && `task-${key}-${id}`)

export const tick = (id: string, on: boolean) =>
  edit(id, (t) => {
    if (on) t.done = new Date().toISOString()
    else {
      delete t.done
      delete t.doneBy
    }
  })

const keyOf = (w?: TaskWho) => (w ? `${w.kind}:${w.id ?? ''}` : 'me')
const fromKey = (k: string): TaskWho | undefined => {
  if (k === 'me') return undefined
  const [kind, id] = k.split(':') as [TaskWho['kind'], string]
  return { kind, ...(id ? { id } : {}) }
}

type Bucket = 'late' | 'week' | 'month' | 'later' | 'after' | 'none'
const BUCKETS: [Bucket, string][] = [
  ['late', 'Overdue'],
  ['week', 'Next 7 days'],
  ['month', 'Next 30 days'],
  ['later', 'Later'],
  ['after', 'After the event'],
  ['none', 'No due date'],
]

const bucketOf = (t: Task, d: EventDoc, now: string): Bucket => {
  const due = dueDate(t, d.date)
  if (!due) return t.before == null ? 'none' : t.before < 0 ? 'after' : 'later'
  const n = daysBetween(now, due)
  if (n < 0) return 'late'
  if (n <= 7) return 'week'
  if (d.date && due > d.date) return 'after'
  return n <= 30 ? 'month' : 'later'
}

const Due = ({ t, d, now }: { t: Task; d: EventDoc; now: string }) => {
  const due = dueDate(t, d.date)
  const rel = t.before != null && !t.date ? beforeLabel(t.before) : ''
  if (!due) return <span className="text-slate-400">{rel || 'No date'}</span>
  const late = !t.done && due < now
  const soon = !t.done && !late && daysBetween(now, due) <= 7
  return (
    <span className={late ? 'font-medium text-red-600' : soon ? 'font-medium text-amber-700' : 'text-slate-600'}>
      {dueLabel(due, now)}
      {rel && <span className="ml-1.5 hidden font-normal text-slate-400 lg:inline">{rel}</span>}
    </span>
  )
}

/** Counting back from the event, or a date that stays put. */
const DueEditor = ({ t }: { t: Task }) => {
  const n = Math.abs(t.before ?? 0)
  const mode = t.date ? 'date' : t.before == null ? 'none' : t.before < 0 ? 'after' : 'before'
  const [unit, setUnit] = useState<1 | 7>(n && n % 7 === 0 ? 7 : 1)
  const setCount = (v: number, sign: 1 | -1, u: number) => edit(t.id, (x) => ((x.before = v * u * sign), delete x.date), 'before')
  const eventDate = useEvent((s) => s.doc!.date)
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <select
        className="input w-auto cursor-pointer"
        aria-label="How the due date is set"
        value={mode}
        onChange={(e) => {
          const m = e.target.value
          edit(t.id, (x) => {
            const was = dueDate(x, eventDate)
            delete x.date
            if (m === 'none') delete x.before
            else if (m === 'date') (x.date = was ?? today()), delete x.before
            else {
              const away = was && eventDate ? Math.abs(daysBetween(was, eventDate)) : Math.abs(x.before ?? 7)
              x.before = (away || (m === 'after' ? 1 : 0)) * (m === 'after' ? -1 : 1)
            }
          })
        }}
      >
        <option value="before">Before the event</option>
        <option value="after">After the event</option>
        <option value="date">On a fixed date</option>
        <option value="none">No due date</option>
      </select>
      {(mode === 'before' || mode === 'after') && (
        <>
          <input className="input w-20 tabular-nums" type="number" min={0} max={999} aria-label="How long" value={n % unit === 0 ? n / unit : n} onChange={(e) => setCount(Math.max(0, parseInt(e.target.value) || 0), mode === 'after' ? -1 : 1, unit)} />
          <select
            className="input w-auto cursor-pointer"
            aria-label="Days or weeks"
            value={n % unit === 0 ? unit : 1}
            onChange={(e) => {
              const u = parseInt(e.target.value) as 1 | 7
              setUnit(u)
              setCount(u === 7 ? Math.max(1, Math.round(n / 7)) : n, mode === 'after' ? -1 : 1, u)
            }}
          >
            <option value={1}>days</option>
            <option value={7}>weeks</option>
          </select>
        </>
      )}
      {mode === 'date' && <input className="input w-auto" type="date" aria-label="Due date" value={t.date} onChange={(e) => e.target.value && edit(t.id, (x) => void (x.date = e.target.value), 'date')} />}
      {(mode === 'before' || mode === 'after') && <span className="text-xs text-slate-500">{eventDate ? 'Moves if the event date does' : 'Set the event date to see when this is'}</span>}
    </div>
  )
}

const Row = ({ t, d, now, owner, canTick }: { t: Task; d: EventDoc; now: string; owner: boolean; canTick: boolean }) => {
  const [open, setOpen] = useState(false)
  const body = owner || !!t.notes
  return (
    <li id={`task-${t.id}`} className="group border-b border-slate-100 last:border-0">
      <div className="flex items-start gap-2 px-3 py-1.5 sm:items-center">
        <input type="checkbox" className="mt-2.5 h-4 w-4 shrink-0 cursor-pointer accent-brand-600 disabled:cursor-default sm:mt-0" aria-label={`Done: ${t.title || 'task'}`} checked={!!t.done} disabled={!canTick} onChange={(e) => tick(t.id, e.target.checked)} />
        <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-2">
          {owner ? (
            <textarea
              data-title
              rows={1}
              maxLength={300}
              className={`cell field-sizing-content resize-none overflow-hidden font-medium ${t.done ? 'text-slate-400 line-through' : ''}`}
              value={t.title}
              placeholder="What needs doing?"
              aria-label="Task"
              // Wraps to show long titles in full, but it's still one line of text.
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur())}
              onChange={(e) => edit(t.id, (x) => void (x.title = e.target.value.replace(/\n/g, ' ')), 'title')}
            />
          ) : (
            <span className={`block flex-1 px-2 py-1.5 text-sm font-medium ${t.done ? 'text-slate-400 line-through' : ''}`}>{t.title}</span>
          )}
          <div className="flex items-center gap-2 pl-2 text-xs sm:pl-0">
            {t.private && <Lock size={12} className="shrink-0 text-slate-400" aria-label="Only you can see this" />}
            <button disabled={!owner} onClick={() => setOpen(!open)} className={`shrink-0 text-left whitespace-nowrap sm:w-28 lg:w-52 ${owner ? 'hover:underline' : ''}`} title={owner ? 'Change when it’s due' : undefined}>
              <Due t={t} d={d} now={now} />
            </button>
            {owner ? (
              <select className="cell w-36 shrink-0 cursor-pointer py-1 text-xs" aria-label="Who does it" value={keyOf(t.who)} onChange={(e) => edit(t.id, (x) => void (fromKey(e.target.value) ? (x.who = fromKey(e.target.value)) : delete x.who))}>
                <option value="me">Me</option>
                <option value="client:">{d.client?.name || 'Client'}</option>
                {d.suppliers.length > 0 && (
                  <optgroup label="Suppliers">
                    {d.suppliers
                      .filter((s) => s.status !== 'declined' || t.who?.id === s.id)
                      .map((s) => (
                        <option key={s.id} value={`supplier:${s.id}`}>
                          {s.name || s.category}
                        </option>
                      ))}
                  </optgroup>
                )}
                {d.crew.length > 0 && (
                  <optgroup label="Team">
                    {d.crew.map((c) => (
                      <option key={c.id} value={`crew:${c.id}`}>
                        {c.name || c.role}
                      </option>
                    ))}
                  </optgroup>
                )}
                {/* Someone who has since been removed still shows as something. */}
                {t.who?.id && ![...d.suppliers, ...d.crew].some((x) => x.id === t.who!.id) && <option value={keyOf(t.who)}>{whoLabel(d, t.who)}</option>}
              </select>
            ) : (
              <span className="w-32 shrink-0 truncate text-slate-500">{canTick ? 'You' : whoLabel(d, t.who)}</span>
            )}
          </div>
        </div>
        {body && (
          <IconButton title={open ? 'Close' : 'Notes and details'} aria-expanded={open} onClick={() => setOpen(!open)} className={t.notes ? 'text-amber-600' : ''}>
            {t.notes && !open ? <StickyNote size={15} /> : open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
          </IconButton>
        )}
      </div>
      {open && owner && (
        <div className="space-y-3 bg-slate-50/60 px-4 py-3 sm:pl-11">
          <DueEditor t={t} />
          <textarea className="input h-16" placeholder="Notes" aria-label="Notes" value={t.notes ?? ''} onChange={(e) => edit(t.id, (x) => void (e.target.value ? (x.notes = e.target.value) : delete x.notes), 'notes')} />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600">
            <label className="flex items-center gap-2">
              <input type="checkbox" className="accent-brand-600" checked={!!t.private} onChange={(e) => edit(t.id, (x) => void (e.target.checked ? (x.private = true) : delete x.private))} />
              Only I can see this
            </label>
            {t.done && (
              <span className="text-xs text-slate-500">
                Ticked off {t.doneBy ? `by ${t.doneBy} ` : ''}on {new Date(t.done).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
              </span>
            )}
            <button className="ml-auto flex items-center gap-1 text-xs text-red-600 hover:underline" onClick={() => update((x) => void (x.tasks = x.tasks?.filter((y) => y.id !== t.id)))}>
              <Trash2 size={13} /> Delete
            </button>
          </div>
        </div>
      )}
      {open && !owner && t.notes && <p className="px-4 pb-3 text-sm whitespace-pre-wrap text-slate-600 sm:pl-11">{t.notes}</p>}
    </li>
  )
}

export default function Checklist() {
  const d = useEvent((s) => s.doc)!
  const owner = !useEvent((s) => s.readOnly)
  const may = useCanEdit('tasks')
  const isClient = useUI((s) => s.pack?.audience.kind === 'client')
  const [who, setWho] = useState('all')
  const [showDone, setShowDone] = useState(false)
  const [reminders, setReminders] = useState(false)
  // They only go out while the account is on Pro.
  const reminding = useAccount((a) => a.isPro && !!a.user) && !!d.reminders?.on
  const now = today()
  const tasks = useMemo(() => sortTasks(d.tasks ?? [], d.date), [d.tasks, d.date])
  const n = taskCounts(d, now)
  const theirs = useMemo(() => taskIsFor(d, CLIENT), [d])

  const people = [...new Map(tasks.filter((t) => !t.done).map((t) => [keyOf(t.who), whoLabel(d, t.who)])).entries()]
  // Their last task just got ticked off: show everyone again rather than an empty list.
  const pick = people.some(([k]) => k === who) ? who : 'all'
  const open = tasks.filter((t) => !t.done && (pick === 'all' || keyOf(t.who) === pick))
  const done = tasks.filter((t) => t.done).sort((a, b) => b.done!.localeCompare(a.done!))

  const add = () => {
    const t: Task = { id: uid('t'), title: '', ...(pick !== 'all' && fromKey(pick) ? { who: fromKey(pick) } : {}) }
    update((x) => void (x.tasks = [...(x.tasks ?? []), t]))
    focusSoon(`#task-${t.id} [data-title]`)
  }

  const starter = () => {
    update((x) => void (x.tasks = starterTasks(x.type, daysUntil(x.date))))
    track('checklist', d.type)
  }

  const row = (t: Task) => <Row key={t.id} t={t} d={d} now={now} owner={owner} canTick={may && (owner || (isClient && theirs(t)))} />

  return (
    <div>
      <PageHeader
        title="Checklist"
        sub={n.total ? `${n.done} of ${n.total} done${n.overdue ? ` · ${n.overdue} overdue` : ''}${n.week ? ` · ${n.week} due this week` : ''}` : 'Everything that needs doing, and who’s doing it'}
        actions={
          owner && (
            <>
              <Button onClick={() => setReminders(true)}>
                <Bell size={16} className={reminding ? 'text-brand-600' : ''} /> {reminding ? 'Reminders on' : 'Email reminders'}
              </Button>
              <TemplatesButton kind="tasks" />
              <Button variant="primary" onClick={add}>
                <Plus size={16} /> Add task
              </Button>
            </>
          )
        }
      />

      {!tasks.length ? (
        <div className="card">
          <Empty
            icon={<ListChecks />}
            title={owner ? 'Start your checklist' : 'Nothing to do yet'}
            body={
              owner
                ? `Begin with our ${EVENT_TEMPLATES[d.type].label.toLowerCase()} list of ${CHECKLIST_SIZE[d.type]} tasks, timed back from the event date, and change anything you like.`
                : 'When the organiser gives you something to do, it’ll show here.'
            }
            action={
              owner && (
                <div className="flex gap-2">
                  <Button onClick={add}>
                    <Plus size={16} /> Add one
                  </Button>
                  <Button variant="primary" onClick={starter}>
                    <ListChecks size={16} /> Use our list
                  </Button>
                </div>
              )
            }
          />
        </div>
      ) : (
        <>
          <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-slate-200">
            <div className="h-full bg-emerald-500 transition-all" style={{ width: `${(n.done / n.total) * 100}%` }} />
          </div>
          {owner && !d.date && (
            <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Set the event date on the <button className="font-medium underline" onClick={() => useUI.getState().go('overview')}>Overview</button> and each task gets its due date.
            </p>
          )}
          {people.length > 1 && (
            <div className="mb-3 flex flex-wrap gap-1">
              {[['all', 'Everyone'] as [string, string], ...people].map(([k, label]) => (
                <button key={k} onClick={() => setWho(k)} className={`rounded-full px-3 py-1 text-xs font-medium ${pick === k ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}>
                  {k === 'me' && owner ? 'Me' : label} · {k === 'all' ? n.open : tasks.filter((t) => !t.done && keyOf(t.who) === k).length}
                </button>
              ))}
            </div>
          )}
          <div className="space-y-4">
            {BUCKETS.map(([b, label]) => {
              const list = open.filter((t) => bucketOf(t, d, now) === b)
              if (!list.length) return null
              return (
                <section key={b} className="card overflow-hidden">
                  <h2 className={`border-b border-slate-100 px-4 py-2 text-sm font-semibold ${b === 'late' ? 'text-red-700' : ''}`}>
                    {label} <span className="font-normal text-slate-400">{list.length}</span>
                  </h2>
                  <ul>{list.map(row)}</ul>
                </section>
              )
            })}
            {!open.length && <p className="card p-6 text-center text-sm text-emerald-700">All done. Nice work.</p>}
            {owner && (
              <button onClick={add} className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-slate-500 hover:bg-white hover:text-slate-800">
                <Plus size={16} /> Add task
              </button>
            )}
            {done.length > 0 && (
              <section className="card overflow-hidden">
                <button className="flex w-full items-center gap-1.5 px-4 py-2 text-left text-sm font-semibold hover:bg-slate-50" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
                  {showDone ? <ChevronDown size={15} /> : <ChevronRight size={15} />} Done <span className="font-normal text-slate-400">{done.length}</span>
                </button>
                {showDone && <ul className="border-t border-slate-100">{done.map(row)}</ul>}
              </section>
            )}
          </div>
        </>
      )}
      {reminders && <RemindersDialog onClose={() => setReminders(false)} />}
    </div>
  )
}
