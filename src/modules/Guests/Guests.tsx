import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Plus, Upload, ClipboardPaste, Trash2, UserPlus, Search, Users, Download, Wand2, Armchair, StickyNote } from 'lucide-react'
import type { Guest, Rsvp } from '../../types/event'
import { useEvent, update } from '../../store/event'
import { useUI } from '../../store/ui'
import { isSeating, seatsLocal } from '../../lib/geometry'
import { mealCounts, seatingStats } from '../../lib/derived'
import { download, slug } from '../../lib/share'
import { autoSeat, importGuests, newGuest, seatGuest } from './guestActions'
import { buildGuests, columnsOf, decodeFile, isPlainList, matchColumns, readSheet, type Sheet } from './importGuests'
import { ImportGuests } from './ImportDialog'
import { Button, Cell, Empty, IconButton, Modal, PageHeader, Select, toast, focusSoon } from '../../components/ui'

const RSVP_TEXT: Record<Rsvp, string> = { yes: 'text-emerald-700 font-medium', no: 'text-red-600', maybe: 'text-amber-700', pending: 'text-slate-500' }
const RSVPS: { value: Rsvp; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'yes', label: 'Attending' },
  { value: 'maybe', label: 'Maybe' },
  { value: 'no', label: 'Declined' },
]

const NEEDS = ['Wheelchair space', 'High chair', 'Booster seat', 'Step-free access', 'Near the exit', 'Near the toilets', 'Hearing loop', 'Service animal']

type Filter = 'all' | Rsvp | 'unseated'

const edit = (id: string, field: keyof Guest, value: string) =>
  update((d) => {
    const g = d.guests.find((x) => x.id === id)
    if (g) (g as unknown as Record<string, string>)[field] = value
  }, `guest-${field}-${id}`)

const toCsv = (guests: Guest[], tableName: (id: string) => string) => {
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
  const rows = [['Name', 'Side', 'Group', 'RSVP', 'Meal', 'Dietary & allergies', 'Access & seating needs', 'Email', 'Phone', 'Table', 'Notes']]
  for (const g of guests) rows.push([g.name, g.side ?? '', g.group, g.rsvp, g.meal ?? '', g.dietary, g.needs ?? '', g.email, g.phone, g.seat ? tableName(g.seat.itemId) : '', g.notes])
  return rows.map((r) => r.map(esc).join(',')).join('\n')
}

export default function Guests() {
  const d = useEvent((s) => s.doc)!
  const readOnly = useEvent((s) => s.readOnly)
  const focusId = useUI((s) => s.focusId)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [paste, setPaste] = useState(false)
  const [pasted, setPasted] = useState('')
  const [details, setDetails] = useState<string | null>(null)
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const st = seatingStats(d)

  const tables = useMemo(() => d.layout.items.filter(isSeating).filter((i) => i.kind !== 'chair'), [d.layout.items])
  const tableName = (id: string) => d.layout.items.find((i) => i.id === id)?.label || 'Table'
  const groups = useMemo(() => [...new Set(d.guests.map((g) => g.group).filter(Boolean))].sort(), [d.guests])

  const list = d.guests.filter((g) => {
    if (q && !`${g.name} ${g.side ?? ''} ${g.group} ${g.email} ${g.meal ?? ''} ${g.dietary} ${g.needs ?? ''}`.toLowerCase().includes(q.toLowerCase())) return false
    if (filter === 'unseated') return !g.seat && g.rsvp !== 'no'
    if (filter !== 'all') return g.rsvp === filter
    return true
  })

  useEffect(() => {
    if (!focusId) return
    const el = document.getElementById(`row-${focusId}`)
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    el?.querySelector('input')?.focus()
  }, [focusId])

  const add = (over: Partial<Guest> = {}) => {
    const g = newGuest(over)
    update((x) => void x.guests.push(g))
    focusSoon(`#row-${g.id} input`)
  }

  const importText = (text: string) => {
    const s = readSheet(text)
    const cols = columnsOf(s)
    const map = matchColumns(cols, s.head >= 0)
    if (!cols.length) return toast('No names found')
    // Anything more than names and groups gets checked first, so nothing lands in the wrong place.
    if (!isPlainList(s, map) || d.guests.length) return setSheet(s)
    const { added } = importGuests(buildGuests(cols, map).list, false)
    toast(`Added ${added} guest${added === 1 ? '' : 's'}`)
  }

  const meals = mealCounts(d.guests)
  const side = d.type === 'wedding' || d.guests.some((g) => g.side)
  const sides = useMemo(() => [...new Set(['Bride', 'Groom', 'Both', ...d.guests.map((g) => g.side ?? '').filter(Boolean)])], [d.guests])

  const counts: Record<Filter, number> = {
    all: d.guests.length,
    yes: d.guests.filter((g) => g.rsvp === 'yes').length,
    pending: d.guests.filter((g) => g.rsvp === 'pending').length,
    maybe: d.guests.filter((g) => g.rsvp === 'maybe').length,
    no: d.guests.filter((g) => g.rsvp === 'no').length,
    unseated: st.unseated,
  }

  // How many the paste box would add, when it's a plain list that needs no checking.
  const plain = useMemo(() => {
    if (!paste || d.guests.length) return 0
    const s = readSheet(pasted)
    const cols = columnsOf(s)
    const map = matchColumns(cols, s.head >= 0)
    return isPlainList(s, map) ? buildGuests(cols, map).list.length : 0
  }, [paste, pasted, d.guests.length])

  return (
    <div>
      <PageHeader
        title="Guests"
        sub={`${d.guests.length} invited · ${counts.yes} attending · ${st.seated} seated`}
        actions={
          !readOnly && (
            <>
              <Button onClick={() => download(new Blob(['\ufeff', toCsv(d.guests, tableName)], { type: 'text/csv;charset=utf-8' }), `${slug(d.name)}-guests.csv`)} disabled={!d.guests.length}>
                <Download size={16} /> CSV
              </Button>
              <Button onClick={() => useUI.getState().set({ tablePlanOpen: true })} disabled={!st.seated}>
                <Armchair size={16} /> Table plan
              </Button>
              <Button onClick={() => file.current?.click()}>
                <Upload size={16} /> Import
              </Button>
              <Button onClick={() => setPaste(true)}>
                <ClipboardPaste size={16} /> Paste list
              </Button>
              <Button variant="primary" onClick={() => add()}>
                <Plus size={16} /> Add guest
              </Button>
            </>
          )
        }
      />
      <input
        ref={file}
        type="file"
        hidden
        accept=".csv,.txt,text/csv,text/plain"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) importText(await decodeFile(f))
        }}
      />

      {d.guests.length === 0 ? (
        <div className="card">
          <Empty
            icon={<Users />}
            title="Add your guest list"
            body="Paste names from a spreadsheet or email, one per line. Or import a CSV with meal choices, allergies, bride’s or groom’s side and wheelchair or high chair needs. You check each column before it’s added."
            action={
              !readOnly && (
                <div className="flex gap-2">
                  <Button onClick={() => setPaste(true)}>
                    <ClipboardPaste size={16} /> Paste names
                  </Button>
                  <Button variant="primary" onClick={() => add()}>
                    <Plus size={16} /> Add one
                  </Button>
                </div>
              )
            }
          />
        </div>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
              <input className="input pl-9" placeholder="Search guests" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="flex flex-wrap gap-1">
              {(['all', 'yes', 'pending', 'maybe', 'no', 'unseated'] as Filter[]).map((f) => (
                <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-3 py-1 text-xs font-medium ${filter === f ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}>
                  {f === 'all' ? 'All' : f === 'yes' ? 'Attending' : f === 'no' ? 'Declined' : f === 'unseated' ? 'Not seated' : f[0].toUpperCase() + f.slice(1)} · {counts[f]}
                </button>
              ))}
            </div>
            {st.unseated > 0 && tables.length > 0 && !readOnly && (
              <Button
                size="sm"
                className="ml-auto"
                onClick={() => {
                  const r = autoSeat()
                  toast(r.left ? `Seated ${r.seated}. ${r.left} need more seats.` : `Seated ${r.seated} — groups kept together`)
                }}
              >
                <Wand2 size={14} /> Auto-seat
              </Button>
            )}
          </div>

          <datalist id="groups">
            {groups.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
          <datalist id="sides">
            {sides.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          <datalist id="meals">
            {meals.list.map(([m]) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          <datalist id="needs">
            {NEEDS.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>

          {meals.list.length > 0 && (
            <p className="mb-3 text-sm text-slate-600">
              <span className="font-medium text-slate-800">Meals:</span> {meals.list.map(([m, n]) => `${m} ${n}`).join(' · ')}
              {meals.none > 0 && <span className="text-amber-700"> · {meals.none} not chosen</span>}
            </p>
          )}

          <div className="card overflow-x-auto">
            <table className="w-full min-w-[1120px] table-fixed text-sm">
              <thead className="border-b border-slate-200 text-left text-xs text-slate-500">
                <tr>
                  <th className="w-[14%] px-3 py-2 font-medium">Name</th>
                  {side && <th className="w-[8%] px-3 py-2 font-medium">Side</th>}
                  <th className="w-[12%] px-3 py-2 font-medium">Group</th>
                  <th className="w-[11%] px-3 py-2 font-medium">RSVP</th>
                  <th className="w-[10%] px-3 py-2 font-medium">Meal</th>
                  <th className="w-[13%] px-3 py-2 font-medium">Dietary & allergies</th>
                  <th className="w-[11%] px-3 py-2 font-medium">Access needs</th>
                  <th className="w-[9%] px-3 py-2 font-medium">Email</th>
                  <th className="w-[12%] px-3 py-2 font-medium">Table</th>
                  <th className="w-24" />
                </tr>
              </thead>
              <tbody className={readOnly ? 'pointer-events-none' : ''}>
                {list.map((g) => (
                  <Fragment key={g.id}>
                  <tr id={`row-${g.id}`} className={`group border-b border-slate-100 last:border-0 ${focusId === g.id ? 'bg-brand-50' : ''}`}>
                    <td className="px-1 py-0.5">
                      <div className="flex items-center">
                        {g.plusOneOf && <span className="pl-2 text-xs text-slate-400">+1</span>}
                        <Cell value={g.name} placeholder="Name" onChange={(v) => edit(g.id, 'name', v)} />
                      </div>
                    </td>
                    {side && (
                      <td className="px-1">
                        <input className="cell" list="sides" value={g.side ?? ''} placeholder="—" onChange={(e) => edit(g.id, 'side', e.target.value)} />
                      </td>
                    )}
                    <td className="px-1">
                      <input className="cell" list="groups" value={g.group} placeholder="—" onChange={(e) => edit(g.id, 'group', e.target.value)} />
                    </td>
                    <td className="px-1">
                      <Select value={g.rsvp} options={RSVPS} onChange={(v) => edit(g.id, 'rsvp', v)} className={RSVP_TEXT[g.rsvp]} />
                    </td>
                    <td className="px-1">
                      <input className="cell" list="meals" value={g.meal ?? ''} placeholder="—" onChange={(e) => edit(g.id, 'meal', e.target.value)} />
                    </td>
                    <td className="px-1" title={g.dietary}>
                      <Cell value={g.dietary} placeholder="—" onChange={(v) => edit(g.id, 'dietary', v)} />
                    </td>
                    <td className="px-1" title={g.needs}>
                      <input className="cell" list="needs" value={g.needs ?? ''} placeholder="—" onChange={(e) => edit(g.id, 'needs', e.target.value)} />
                    </td>
                    <td className="px-1">
                      <Cell value={g.email} placeholder="—" type="email" onChange={(v) => edit(g.id, 'email', v)} />
                    </td>
                    <td className="px-1">
                      <select
                        className="cell cursor-pointer"
                        value={g.seat?.itemId ?? ''}
                        disabled={g.rsvp === 'no'}
                        onChange={(e) => {
                          const t = tables.find((x) => x.id === e.target.value)
                          if (!t) return seatGuest(g.id, undefined)
                          const taken = new Set(d.guests.filter((o) => o.id !== g.id && o.seat?.itemId === t.id).map((o) => o.seat!.index))
                          const idx = seatsLocal(t).map((_, i) => i).find((i) => !taken.has(i))
                          if (idx === undefined) return toast(`${t.label || 'That table'} is full`)
                          seatGuest(g.id, { itemId: t.id, index: idx })
                        }}
                      >
                        <option value="">{g.rsvp === 'no' ? '—' : 'Not seated'}</option>
                        {tables.map((t) => {
                          const used = d.guests.filter((o) => o.seat?.itemId === t.id).length
                          return (
                            <option key={t.id} value={t.id}>
                              {t.label || 'Table'} ({used}/{seatsLocal(t).length})
                            </option>
                          )
                        })}
                      </select>
                    </td>
                    <td className="px-1">
                      <div className="flex justify-end">
                        <IconButton
                          title={g.notes ? `Notes: ${g.notes}` : 'Phone and notes'}
                          aria-label={`Phone and notes for ${g.name || 'guest'}`}
                          active={details === g.id}
                          className={g.notes ? 'text-amber-600' : 'opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100 max-sm:opacity-100'}
                          onClick={() => setDetails(details === g.id ? null : g.id)}
                        >
                          <StickyNote size={15} />
                        </IconButton>
                        <div className="flex opacity-0 transition group-hover:opacity-100 max-sm:opacity-100">
                        {!g.plusOneOf && (
                          <IconButton title="Add plus-one" onClick={() => add({ name: `Guest of ${g.name.split(' ')[0] || 'guest'}`, group: g.group, ...(g.side ? { side: g.side } : {}), plusOneOf: g.id, rsvp: g.rsvp })}>
                            <UserPlus size={15} />
                          </IconButton>
                        )}
                        <IconButton title="Remove" onClick={() => update((x) => void (x.guests = x.guests.filter((y) => y.id !== g.id)))}>
                          <Trash2 size={15} />
                        </IconButton>
                        </div>
                      </div>
                    </td>
                  </tr>
                  {details === g.id && (
                    <tr className="border-b border-slate-100 bg-slate-50/60">
                      <td colSpan={side ? 10 : 9} className="px-4 py-3">
                        <div className="flex max-w-2xl gap-4">
                          <label className="w-48 shrink-0 text-xs text-slate-500">
                            Phone
                            <input className="input mt-1" type="tel" value={g.phone} onChange={(e) => edit(g.id, 'phone', e.target.value)} />
                          </label>
                          <label className="flex-1 text-xs text-slate-500">
                            Notes
                            <textarea className="input mt-1 h-16" value={g.notes} onChange={(e) => edit(g.id, 'notes', e.target.value)} />
                          </label>
                        </div>
                      </td>
                    </tr>
                  )}
                  </Fragment>
                ))}
              </tbody>
            </table>
            {!list.length && <p className="p-6 text-center text-sm text-slate-500">No guests match.</p>}
          </div>
          {!readOnly && (
            <button onClick={() => add()} className="mt-2 flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-slate-500 hover:bg-white hover:text-slate-800">
              <Plus size={16} /> Add guest
            </button>
          )}
        </>
      )}

      {sheet && <ImportGuests sheet={sheet} onClose={() => setSheet(null)} />}

      <Modal
        open={paste}
        onClose={() => setPaste(false)}
        title="Paste your guest list"
        footer={
          <>
            <Button onClick={() => setPaste(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!pasted.trim()}
              onClick={() => {
                importText(pasted)
                setPasted('')
                setPaste(false)
              }}
            >
              {plain ? `Add ${plain} guest${plain === 1 ? '' : 's'}` : 'Next'}
            </Button>
          </>
        }
      >
        <p className="mb-2 text-sm text-slate-600">One guest per line. Add a group after a comma if you like. Or copy whole columns from a spreadsheet, headings included: meals, allergies, sides and access needs all come across.</p>
        <textarea
          autoFocus
          className="input h-56 font-mono text-xs"
          placeholder={'Alex Rivera, Bride’s family\nSam Chen, Bride’s family\nJordan Lee, College friends'}
          value={pasted}
          onChange={(e) => setPasted(e.target.value)}
        />
      </Modal>
    </div>
  )
}
