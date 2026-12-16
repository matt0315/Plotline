import { Plus, Trash2 } from 'lucide-react'
import { update, useEvent } from '../../store/event'
import type { SubEvent } from '../../types/event'
import { addDays } from '../../lib/tasks'
import { uid } from '../../lib/id'
import { Button, IconButton, Modal } from '../../components/ui'

/** Gatherings around the main event, each with its own guest list. */
export const SubEventsDialog = ({ onClose }: { onClose: (opened?: string) => void }) => {
  const d = useEvent((s) => s.doc)!
  const parts = d.parts ?? []
  const add = (name: string, days: number, time: string) =>
    update((x) => void (x.parts = [...(x.parts ?? []), { id: uid('q'), name, date: x.date ? addDays(x.date, days) : '', time, place: '' }]))
  const set = (id: string, p: Partial<SubEvent>, key: string) =>
    update((x) => {
      const s = x.parts?.find((y) => y.id === id)
      if (s) Object.assign(s, p)
    }, `part-${key}-${id}`)
  const remove = (p: SubEvent) => {
    const n = d.guests.filter((g) => g.parts?.[p.id]).length
    if (n && !confirm(`Remove ${p.name || 'this event'} and its list of ${n} guest${n === 1 ? '' : 's'}? They stay on your main guest list.`)) return
    update((x) => {
      x.parts = x.parts?.filter((y) => y.id !== p.id)
      if (!x.parts?.length) delete x.parts
      for (const g of x.guests)
        if (g.parts) {
          delete g.parts[p.id]
          if (!Object.keys(g.parts).length) delete g.parts
        }
    })
  }
  const ideas: [string, number, string][] = d.type === 'wedding' ? [['Rehearsal dinner', -1, '18:00'], ['Welcome drinks', -1, '19:00'], ['Farewell brunch', 1, '10:00']] : [['Welcome drinks', -1, '18:00'], ['VIP dinner', 0, '19:00'], ['After-party', 0, '22:00']]

  return (
    <Modal open onClose={() => onClose()} title="Other events" width="max-w-2xl" footer={<Button onClick={() => onClose()}>Done</Button>}>
      <p className="mb-3 text-sm text-slate-600">Smaller gatherings with their own guest list, chosen from your main one. Your RSVP page asks people only about the ones they’re invited to.</p>
      <ul className="space-y-2">
        {parts.map((p) => (
          <li key={p.id} className="rounded-xl border border-slate-200 p-3">
            <div className="flex items-center gap-2">
              <input className="input font-medium" aria-label="Event name" placeholder="Event name" maxLength={80} value={p.name} onChange={(e) => set(p.id, { name: e.target.value }, 'name')} />
              <IconButton title="Remove" onClick={() => remove(p)}>
                <Trash2 size={15} />
              </IconButton>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-[auto_auto_1fr]">
              <input className="input" type="date" aria-label="Date" value={p.date} onChange={(e) => set(p.id, { date: e.target.value }, 'date')} />
              <input className="input" type="time" aria-label="Time" value={p.time} onChange={(e) => set(p.id, { time: e.target.value }, 'time')} />
              <input className="input max-sm:col-span-2" aria-label="Place" placeholder="Where?" maxLength={120} value={p.place} onChange={(e) => set(p.id, { place: e.target.value }, 'place')} />
            </div>
            <button className="mt-2 text-xs font-medium text-brand-600 hover:underline" onClick={() => onClose(p.id)}>
              {d.guests.filter((g) => g.parts?.[p.id]).length || 'No'} guests invited. Choose who’s invited
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        {ideas
          .filter(([n]) => !parts.some((p) => p.name === n))
          .map(([n, day, t]) => (
            <Button key={n} size="sm" onClick={() => add(n, day, t)}>
              <Plus size={14} /> {n}
            </Button>
          ))}
        <Button size="sm" onClick={() => add('', 0, '')}>
          <Plus size={14} /> Something else
        </Button>
      </div>
    </Modal>
  )
}
