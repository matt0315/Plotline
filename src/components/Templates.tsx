import { useEffect, useState } from 'react'
import { BookmarkPlus, Trash2, Library } from 'lucide-react'
import type { EventType } from '../types/event'
import { doc, update, useEvent } from '../store/event'
import { useTemplates } from '../store/templates'
import { applyTemplate, hasAnything, KIND_NAME, makeTemplate, sizeOf, type SavedTemplate, type TemplateKind } from '../lib/templates'
import { CHECKLIST_SIZE, starterTasks } from '../data/checklists'
import { EVENT_TEMPLATES } from '../data/eventTemplates'
import { daysUntil } from '../lib/time'
import { track } from '../lib/track'
import { uid } from '../lib/id'
import { addSetup, renameSetup } from '../modules/Layout/setups'
import { Button, IconButton, Modal, toast } from './ui'

const use = (t: SavedTemplate, replace: boolean) => {
  if (t.kind === 'layout') {
    const d = doc()
    // Keep the plan that's there as another room setup rather than throwing it away.
    const keep = d.layout.items.length > 0
    if (keep) addSetup()
    update((x) => {
      x.layout.spaces = structuredClone(t.layout!.spaces)
      x.layout.items = structuredClone(t.layout!.items)
      if (t.layout!.tableKey) x.layout.tableKey = t.layout!.tableKey
      const here = new Set(x.layout.items.map((i) => i.id))
      for (const g of x.guests) if (g.seat && !here.has(g.seat.itemId)) delete g.seat
    })
    if (keep) renameSetup(t.name)
    toast(keep ? `“${t.name}” added. Your last plan is under Room setups` : `“${t.name}” added`)
  } else {
    update((d) => applyTemplate(d, t, replace))
    toast(`“${t.name}” added`)
  }
  track('template_used', t.kind)
}

const Dialog = ({ kind, onClose }: { kind: TemplateKind; onClose: () => void }) => {
  const d = useEvent((s) => s.doc)!
  const { entries, loaded, load, add, rename, remove } = useTemplates()
  const [name, setName] = useState('')
  const [replace, setReplace] = useState(false)
  const what = KIND_NAME[kind]
  const mine = entries.filter((t) => t.kind === kind)
  const filled = hasAnything(d, kind)

  useEffect(() => {
    if (!loaded) load()
  }, [loaded, load])

  const save = () => {
    const label = name.trim() || `${d.name} ${what}`
    add(makeTemplate(doc(), kind, label))
    setName('')
    toast(`Saved “${label}”`)
  }

  const starter = (type: EventType) => {
    const tasks = starterTasks(type, daysUntil(d.date))
    update((x) => void (x.tasks = replace ? tasks : [...(x.tasks ?? []), ...tasks.map((t) => ({ ...t, id: uid('t') }))]))
    track('template_used', 'starter')
    onClose()
  }

  return (
    <Modal open onClose={onClose} title={`${what[0].toUpperCase()}${what.slice(1)} templates`}>
      {filled && (
        <form
          className="mb-5"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <label className="text-sm font-medium" htmlFor="tpl-name">
            Save this {what} to use again
          </label>
          <div className="mt-1.5 flex gap-2">
            <input id="tpl-name" className="input" placeholder={`${d.name} ${what}`} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
            <Button type="submit" variant="primary" className="whitespace-nowrap">
              <BookmarkPlus size={16} /> Save
            </Button>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            {kind === 'tasks'
              ? 'Due dates are kept as time before the event. Tasks for a supplier go to whoever fills that role next time.'
              : kind === 'run'
                ? 'Times are kept relative to the start, so they fit an event that begins earlier or later.'
                : kind === 'budget'
                  ? 'Keeps categories, names and estimates. Quotes and payments stay with this event.'
                  : 'Keeps rooms, tables and furniture. Guests and the venue’s drawing stay with this event.'}
          </p>
        </form>
      )}

      <h3 className="mb-1.5 text-sm font-medium">Your templates</h3>
      {mine.length ? (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {mine.map((t) => (
            <li key={t.id} className="flex items-center gap-1 py-1 pr-2 pl-1">
              <input className="cell font-medium" aria-label="Template name" value={t.name} onChange={(e) => rename(t.id, e.target.value)} />
              <span className="shrink-0 text-xs text-slate-500">{sizeOf(t)}</span>
              <IconButton title={`Delete ${t.name}`} onClick={() => confirm(`Delete the template “${t.name}”?`) && remove(t.id)}>
                <Trash2 size={14} />
              </IconButton>
              <Button
                size="sm"
                onClick={() => {
                  use(t, replace)
                  onClose()
                }}
              >
                Use
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-500">None yet. Anything you save here is ready in all your events.</p>
      )}

      {kind === 'tasks' && (
        <>
          <h3 className="mt-5 mb-1.5 text-sm font-medium">Ready-made checklists</h3>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(EVENT_TEMPLATES) as EventType[]).map((type) => (
              <button key={type} onClick={() => starter(type)} className="rounded-lg border border-slate-200 px-3 py-2 text-left text-sm hover:border-brand-300 hover:bg-brand-50">
                <span className="font-medium">{EVENT_TEMPLATES[type].label}</span>
                <span className="block text-xs text-slate-500">{CHECKLIST_SIZE[type]} tasks</span>
              </button>
            ))}
          </div>
        </>
      )}

      {filled && kind !== 'layout' && (
        <label className="mt-4 flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" className="accent-brand-600" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
          Replace the {what} I have now, instead of adding to it
        </label>
      )}
      {filled && kind === 'layout' && mine.length > 0 && <p className="mt-3 text-xs text-slate-500">Using one keeps your current plan as a room setup, so you can switch back.</p>}
    </Modal>
  )
}

export const TemplatesButton = ({ kind, size = 'md' }: { kind: TemplateKind; size?: 'sm' | 'md' }) => {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button size={size} onClick={() => setOpen(true)}>
        <Library size={size === 'sm' ? 14 : 16} /> Templates
      </Button>
      {open && <Dialog kind={kind} onClose={() => setOpen(false)} />}
    </>
  )
}
