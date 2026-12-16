import { useState } from 'react'
import { Search } from 'lucide-react'
import type { Guest, Rsvp, SubEvent } from '../../types/event'
import { update, useEvent } from '../../store/event'
import { Button, Select } from '../../components/ui'
import { RSVPS, RSVP_TEXT } from './rsvpOptions'

const invite = (ids: Set<string>, part: string, on: boolean) =>
  update((d) => {
    for (const g of d.guests) {
      if (!ids.has(g.id) || !!g.parts?.[part] === on) continue
      if (on) g.parts = { ...g.parts, [part]: 'pending' }
      else if (g.parts) {
        delete g.parts[part]
        if (!Object.keys(g.parts).length) delete g.parts
      }
    }
  })

/** One sub-event's guest list: tick who's invited, and see who's coming. */
export const PartList = ({ part, guests, may }: { part: SubEvent; guests: Guest[]; may: boolean }) => {
  const [q, setQ] = useState('')
  const showSide = useEvent((s) => s.doc!.guests.some((g) => g.side))
  const invited = guests.filter((g) => g.parts?.[part.id])
  const [everyone, setEveryone] = useState(!invited.length && may)
  const n = (r: Rsvp) => invited.filter((g) => g.parts![part.id] === r).length
  const list = (everyone ? guests : invited).filter((g) => !q || `${g.name} ${g.side ?? ''} ${g.group}`.toLowerCase().includes(q.toLowerCase()))
  const ids = new Set(list.map((g) => g.id))
  const allIn = list.length > 0 && list.every((g) => g.parts?.[part.id])

  return (
    <>
      <p className="mb-3 text-sm text-slate-600">
        <span className="font-medium text-slate-800">{invited.length} invited</span> · {n('yes')} attending · {n('pending') + n('maybe')} waiting · {n('no')} declined
      </p>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Search by name, side or group" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {may && (
          <>
            <div className="flex gap-1">
              {([false, true] as const).map((v) => (
                <button key={String(v)} onClick={() => setEveryone(v)} className={`rounded-full px-3 py-1 text-xs font-medium ${everyone === v ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}>
                  {v ? 'Choose who’s invited' : 'Invited'}
                </button>
              ))}
            </div>
            {everyone && list.length > 0 && (
              <Button size="sm" className="ml-auto" onClick={() => invite(ids, part.id, !allIn)}>
                {allIn ? 'Uninvite' : 'Invite'} {q ? `these ${list.length}` : `all ${list.length}`}
              </Button>
            )}
          </>
        )}
      </div>
      <div className="card overflow-x-auto">
        <table className={`w-full text-sm ${may ? '' : 'pointer-events-none'}`}>
          <thead className="border-b border-slate-200 text-left text-xs text-slate-500">
            <tr>
              {everyone && <th className="w-16 px-3 py-2 font-medium">Invited</th>}
              <th className="px-3 py-2 font-medium">Name</th>
              {showSide && <th className="px-3 py-2 font-medium max-sm:hidden">Side</th>}
              <th className="px-3 py-2 font-medium max-sm:hidden">Group</th>
              <th className="w-36 px-3 py-2 font-medium">RSVP</th>
            </tr>
          </thead>
          <tbody>
            {list.map((g) => {
              const r = g.parts?.[part.id]
              return (
                <tr key={g.id} className="border-b border-slate-100 last:border-0">
                  {everyone && (
                    <td className="px-3 py-1.5">
                      <input type="checkbox" className="h-4 w-4 cursor-pointer accent-brand-600" aria-label={`${g.name} is invited`} checked={!!r} onChange={(e) => invite(new Set([g.id]), part.id, e.target.checked)} />
                    </td>
                  )}
                  <td className="px-3 py-1.5 font-medium">{g.name || 'No name yet'}</td>
                  {showSide && <td className="px-3 py-1.5 text-slate-600 max-sm:hidden">{g.side}</td>}
                  <td className="px-3 py-1.5 text-slate-600 max-sm:hidden">{g.group}</td>
                  <td className="px-1 py-0.5">
                    {r && (
                      <Select
                        value={r}
                        options={RSVPS}
                        className={RSVP_TEXT[r]}
                        onChange={(v) =>
                          update((d) => {
                            const x = d.guests.find((y) => y.id === g.id)
                            if (x) x.parts = { ...x.parts, [part.id]: v }
                          })
                        }
                      />
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!list.length && <p className="p-6 text-center text-sm text-slate-500">{q ? 'No guests match.' : 'Nobody’s invited yet.'}</p>}
      </div>
    </>
  )
}
