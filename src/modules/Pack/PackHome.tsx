import { CalendarDays, ClipboardList, FileCheck2, LayoutGrid, MapPin, Map as MapIcon, Navigation, Phone, Clock, Utensils, Users, ListChecks, Images } from 'lucide-react'
import type { EventDoc, Guest } from '../../types/event'
import { useEvent } from '../../store/event'
import { tick } from '../Checklist/Checklist'
import { dueDate, dueLabel, sortTasks, taskIsFor, today } from '../../lib/tasks'
import { useUI } from '../../store/ui'
import { loadList, mealCounts, runDays, runSheet, type RunRow } from '../../lib/derived'
import { namesThem, packShifts, packSpots } from '../../lib/packs'
import { dateLabel, dayTitle, eventLength } from '../../lib/roster'
import { fmt12 } from '../../lib/time'
import { Button } from '../../components/ui'
import MadeWith from '../../components/MadeWith'

const Card = ({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) => (
  <section className="card overflow-hidden">
    <header className="flex items-center gap-2 border-b border-slate-100 px-4 py-2.5 text-sm font-semibold">
      <span className="text-slate-400">{icon}</span>
      {title}
    </header>
    <div className="p-4 pt-3">{children}</div>
  </section>
)

/** Meals, dietary or access needs per table, without names. */
const byTable = (d: EventDoc, of: (g: Guest) => string | undefined) => {
  const tables = new Map<string, Map<string, number>>()
  const label = (id?: string) => (id ? d.layout.items.find((i) => i.id === id)?.label || 'Unnamed table' : 'Not seated yet')
  for (const g of d.guests) {
    const diet = of(g)?.trim()
    if (!diet) continue
    const t = label(g.seat?.itemId)
    const m = tables.get(t) ?? new Map<string, number>()
    m.set(diet, (m.get(diet) ?? 0) + 1)
    tables.set(t, m)
  }
  return [...tables.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }))
}

/** What someone opening their pack sees first: when they're needed, where, and what to read or fill in. */
export default function PackHome() {
  const d = useEvent((s) => s.doc)!
  const pack = useUI((s) => s.pack)!
  const go = useUI((s) => s.go)
  const a = pack.audience
  const o = pack.opts
  const len = eventLength(d)
  const all = runSheet(d)
  const days = runDays(d, all)

  // Their rows: their arrivals, their shifts, and run sheet items that name them.
  const shifts = new Set(packShifts(d, a).map((s) => s.id))
  const named = namesThem(d, a)
  const mine = (r: RunRow) =>
    r.source ? (r.source.kind === 'supplier' ? a.kind === 'supplier' && r.source.id === a.id : shifts.has(r.source.id)) : named(r)
  const visitor = a.kind === 'public'
  const client = a.kind === 'client'
  const tasks = sortTasks((d.tasks ?? []).filter(taskIsFor(d, a)), d.date)
  const now = today()
  const rows = visitor ? all : client ? all.filter((r) => r.phase === 'event' && !r.source) : all.filter(mine)
  const spots = packSpots(d, a)
  // With several stages or areas, say where each thing is on.
  const places = new Set(rows.map((r) => r.location).filter(Boolean)).size
  const myDays = [...new Set(rows.map((r) => r.day))]

  const v = d.venue
  const directions = v.lat || v.lng ? `https://www.google.com/maps/dir/?api=1&destination=${v.lat},${v.lng}` : v.address ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(v.address)}` : ''
  const contacts = [
    ...d.suppliers.filter((s) => s.phone || s.contact).map((s) => ({ id: s.id, name: s.contact || s.name, what: s.name && s.contact ? `${s.name} · ${s.category}` : s.category, phone: s.phone })),
    ...d.crew.filter((c) => c.phone).map((c) => ({ id: c.id, name: c.name, what: c.role, phone: c.phone })),
  ]
  const meals = mealCounts(d.guests)
  const tables = (
    [
      ['Meals by table', (g) => g.meal],
      ['Dietary needs and allergies', (g) => g.dietary],
      ['Access and seating needs', (g) => g.needs],
    ] as [string, (g: Guest) => string | undefined][]
  )
    .map(([title, of]) => ({ title, rows: o.dietary ? byTable(d, of) : [] }))
    .filter((t) => t.rows.length)
  const load = o.load ? loadList(d) : []
  const range = days.length > 1 && d.date ? `${dateLabel(d.date, days[0])} – ${dateLabel(d.date, days[days.length - 1])}` : d.date ? dateLabel(d.date, 0) : ''

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="card p-5">
        <p className="text-xs font-semibold tracking-wide text-brand-600 uppercase">{visitor ? 'Welcome' : client ? `Welcome${d.client?.name ? `, ${d.client.name}` : ''}` : `Pack for ${a.label}`}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{d.name}</h1>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600">
          {range && (
            <span className="flex items-center gap-1.5">
              <CalendarDays size={15} className="text-slate-400" />
              {range}
              {d.startTime && days.length === 1 ? ` · starts ${fmt12(d.startTime)}` : ''}
            </span>
          )}
          {(v.name || v.address) && (
            <span className="flex items-center gap-1.5">
              <MapPin size={15} className="text-slate-400" />
              {[v.name, v.room, v.address].filter(Boolean).join(', ')}
            </span>
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {directions && (
            <a href={directions} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium hover:bg-slate-50">
              <Navigation size={14} /> Directions
            </a>
          )}
          {client && o.guests && (
            <Button size="sm" variant="primary" onClick={() => go('guests')}>
              <Users size={14} /> {d.guests.length ? 'Guest list' : 'Add your guests'}
            </Button>
          )}
          {client && o.mood && (
            <Button size="sm" onClick={() => go('mood')}>
              <Images size={14} /> Mood board
            </Button>
          )}
          {o.floor && d.layout.items.length > 0 && (
            <Button size="sm" onClick={() => go('layout')}>
              <LayoutGrid size={14} /> Floor plan
            </Button>
          )}
          {o.site && (
            <Button size="sm" onClick={() => go('site')}>
              <MapIcon size={14} /> Site map
            </Button>
          )}
          {o.run && !visitor && (
            <Button size="sm" onClick={() => go('run')}>
              <Clock size={14} /> {client ? 'Run sheet' : 'Full run sheet'}
            </Button>
          )}
        </div>
        <p className="mt-3 text-xs text-slate-400">This page is live — it always shows the latest {visitor ? 'information' : 'plan'}.</p>
      </div>

      {tasks.length > 0 && (
        <Card icon={<ListChecks size={15} />} title={client ? 'Your to-do list' : 'Your tasks'}>
          <ul className="divide-y divide-slate-100">
            {[...tasks.filter((t) => !t.done), ...tasks.filter((t) => t.done)].slice(0, client ? 8 : 40).map((t) => {
              const due = dueDate(t, d.date)
              return (
                <li key={t.id}>
                  <label className="flex cursor-pointer items-start gap-3 py-2 text-sm">
                    <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600" checked={!!t.done} onChange={(e) => tick(t.id, e.target.checked)} />
                    <span className="min-w-0 flex-1">
                      <span className={t.done ? 'text-slate-400 line-through' : 'font-medium'}>{t.title}</span>
                      {t.notes && <span className="block text-xs whitespace-pre-wrap text-slate-500">{t.notes}</span>}
                    </span>
                    {due && !t.done && <span className={`shrink-0 text-xs leading-5 ${due < now ? 'font-medium text-red-600' : 'text-slate-500'}`}>{due < now ? `Was due ${dueLabel(due)}` : `Due ${dueLabel(due)}`}</span>}
                  </label>
                </li>
              )
            })}
          </ul>
          {client && tasks.length > 8 && (
            <Button size="sm" className="mt-2" onClick={() => go('tasks')}>
              See all {tasks.length}
            </Button>
          )}
        </Card>
      )}

      {spots.length > 0 && (
        <Card icon={<MapPin size={15} />} title="Where you set up">
          <ul className="divide-y divide-slate-100">
            {spots.map((sp) => (
              <li key={sp.id} className="flex items-center gap-3 py-1.5 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{sp.label}</span>
                  <span className="block text-xs text-slate-500">
                    {sp.w.toFixed(sp.w % 1 ? 1 : 0)} × {sp.h.toFixed(sp.h % 1 ? 1 : 0)} m{sp.notes ? ` · ${sp.notes}` : ''}
                  </span>
                </span>
                {o.site ? (
                  <Button size="sm" onClick={() => go('site', sp.id)}>
                    <MapIcon size={14} /> Show on the map
                  </Button>
                ) : (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${sp.lat},${sp.lng}`}
                    target="_blank"
                    rel="noopener"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                  >
                    <Navigation size={13} /> Open in Maps
                  </a>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {((!visitor && !client) || o.run) && (
      <Card icon={<Clock size={15} />} title={visitor ? 'What’s on' : client ? 'How the day runs' : rows.length ? 'Your times' : 'Times'}>
        {rows.length ? (
          <div className="space-y-3">
            {myDays.map((day) => (
              <div key={day}>
                {(myDays.length > 1 || len > 1 || day !== 0) && <h3 className="mb-1 text-xs font-semibold text-slate-500">{dayTitle(d.date, day, len)}</h3>}
                <ul className="divide-y divide-slate-100">
                  {rows
                    .filter((r) => r.day === day)
                    .map((r) => (
                      <li key={r.id} className="flex gap-3 py-1.5 text-sm">
                        <span className="w-[72px] shrink-0 font-medium tabular-nums">{fmt12(r.time)}</span>
                        <span className="min-w-0 flex-1">
                          {r.title}
                          {r.duration > 0 && visitor && <span className="text-slate-400"> · {r.duration >= 60 ? `${+(r.duration / 60).toFixed(1)} h` : `${r.duration} min`}</span>}
                          {(r.location || r.notes) && <span className={`block text-xs ${visitor && places > 1 ? 'font-medium text-brand-700' : 'text-slate-500'}`}>{[r.location, r.notes].filter(Boolean).join(' · ')}</span>}
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">{visitor || client ? 'The programme will appear here soon.' : `No times set for you yet. ${o.run ? 'The full run sheet has the whole plan.' : 'Check back — this page updates as the plan changes.'}`}</p>
        )}
      </Card>
      )}

      {d.docs.length > 0 && (
        <Card icon={<FileCheck2 size={15} />} title="To read or fill in">
          <ul className="space-y-1">
            {d.docs.map((f) => (
              <li key={f.id}>
                <button onClick={() => go('docs', f.id)} className="w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-slate-50">
                  <span className="font-medium text-brand-700">{f.title || 'Untitled form'}</span>
                  {f.description && <span className="block text-xs text-slate-500">{f.description}</span>}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {o.dietary && (
        <Card icon={<Utensils size={15} />} title="Meals, dietary and access needs">
          {meals.list.length > 0 && (
            <p className="mb-3 text-sm">
              <span className="font-medium">Total:</span> {meals.list.map(([m, n]) => `${n} × ${m}`).join(' · ')}
              {meals.none > 0 && <span className="text-amber-700"> · {meals.none} not chosen yet</span>}
            </p>
          )}
          {tables.map((t) => (
            <div key={t.title} className="mb-3">
              <h3 className="text-xs font-semibold text-slate-500">{t.title}</h3>
              <ul className="divide-y divide-slate-100 text-sm">
                {t.rows.map(([table, m]) => (
                  <li key={table} className="flex gap-3 py-1.5">
                    <span className="w-32 shrink-0 font-medium">{table}</span>
                    <span className="text-slate-600">{[...m.entries()].map(([k, n]) => `${n} × ${k}`).join(' · ')}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {!tables.length && <p className="text-sm text-slate-500">No meals, dietary or access needs recorded yet.</p>}
          <p className="mt-2 text-xs text-slate-400">{d.guests.length} guests attending or still to reply.</p>
        </Card>
      )}

      {o.load && (
        <Card icon={<ClipboardList size={15} />} title="Load list">
          {load.length ? (
            <ul className="grid gap-x-6 text-sm sm:grid-cols-2">
              {load.map(([what, n]) => (
                <li key={what} className="flex justify-between gap-3 border-b border-slate-100 py-1">
                  <span>{what}</span>
                  <span className="font-medium tabular-nums">{n}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">Nothing on the floor plan yet.</p>
          )}
        </Card>
      )}

      {o.contacts && contacts.length > 0 && (
        <Card icon={<Users size={15} />} title="Contacts">
          <ul className="divide-y divide-slate-100 text-sm">
            {contacts.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-1.5">
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{c.name}</span>
                  {c.what && <span className="block text-xs text-slate-500">{c.what}</span>}
                </span>
                {c.phone && (
                  <a href={`tel:${c.phone.replace(/[^\d+]/g, '')}`} className="flex items-center gap-1 rounded-md px-2 py-1 text-brand-600 hover:bg-brand-50">
                    <Phone size={13} /> {c.phone}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <p className="pb-2 text-center text-xs text-slate-500">
        <MadeWith source="pack" />
      </p>
    </div>
  )
}
