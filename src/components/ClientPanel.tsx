import { useEffect, useState } from 'react'
import { Copy, Link2Off, Loader2, Mail } from 'lucide-react'
import type { Pack, PackOptions } from '../types/event'
import { useEvent } from '../store/event'
import { recentChanges } from '../store/inbox'
import { storage } from '../store/persistence'
import { CLIENT, defaultOptions } from '../lib/packs'
import { describeChange, type Received } from '../lib/changes'
import { ago, deletePack, listPacks, listViews, packUrl, savePack, viewsLabel, type LinkViews } from '../lib/share'
import { ClientFields } from '../modules/Checklist/Reminders'
import { Button, toast } from './ui'

const CAN_EDIT: [keyof PackOptions, string, string][] = [
  ['guests', 'Guest list', 'They can add and edit guests. Your notes are hidden, and only you can remove people you added'],
  ['mood', 'Mood board', 'They can add photos'],
]
const CAN_SEE: [keyof PackOptions, string, string][] = [
  ['tasks', 'Whole checklist', 'Without this they see just their own tasks. Private ones never show'],
  ['floor', 'Floor plan', 'Including 3D'],
  ['site', 'Site map', 'Without your notes'],
  ['run', 'Run sheet', 'With notes and supplier arrivals, without crew calls'],
  ['budget', 'Budget', 'Estimates, actuals and what’s paid'],
]

/** The client's own link: what they can change, what they can see, and what they've done lately. */
export const ClientPanel = () => {
  const d = useEvent((s) => s.doc)!
  const [pack, setPack] = useState<Pack | null | undefined>(undefined)
  const [opts, setOpts] = useState<PackOptions>(() => defaultOptions(d, CLIENT))
  const [views, setViews] = useState<LinkViews | undefined>()
  const [recent, setRecent] = useState<Received[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    listPacks(d.id).then((list) => {
      const p = list.find((x) => x.audience.kind === 'client') ?? null
      setPack(p)
      if (!p) return
      setOpts(p.opts)
      listViews(d.id).then((v) => setViews(v.find((x) => x.token === p.token)))
      recentChanges(d.id).then((r) => setRecent(r.filter((x) => x.change.op !== 'rsvp').slice(0, 12)))
    })
  }, [d.id])

  const save = async (next: PackOptions) => {
    const was = opts
    setOpts(next)
    setBusy(true)
    try {
      await storage().saveEvent(useEvent.getState().doc!)
      setPack(await savePack(d.id, CLIENT, next))
    } catch {
      setOpts(was)
      toast('Couldn’t save that. Try again')
    }
    setBusy(false)
  }

  if (pack === undefined)
    return (
      <div className="flex justify-center py-8 text-slate-400">
        <Loader2 className="animate-spin" />
      </div>
    )

  const url = pack ? packUrl(pack.token) : ''
  const email = () => {
    const body = `Hi${d.client?.name ? ` ${d.client.name}` : ''},\n\nHere's your page for ${d.name}. You can see the plan and the things on your list${opts.guests ? ', and add your guests' : ''}. It stays up to date, so keep the link handy:\n\n${url}\n\nThanks!`
    location.href = `mailto:${d.client?.email ?? ''}?subject=${encodeURIComponent(`${d.name}: your planning page`)}&body=${encodeURIComponent(body)}`
  }

  const option = ([k, label, hint]: [keyof PackOptions, string, string]) => (
    <label key={k} className="flex cursor-pointer items-start gap-2 rounded-md px-1.5 py-1 text-sm hover:bg-slate-50">
      <input
        type="checkbox"
        className="mt-0.5 accent-brand-600"
        checked={!!opts[k]}
        onChange={(e) => {
          const next = { ...opts, [k]: e.target.checked }
          if (pack) save(next)
          else setOpts(next)
        }}
      />
      <span>
        {label}
        <span className="block text-xs text-slate-500">{hint}</span>
      </span>
    </label>
  )

  return (
    <div>
      <p className="mb-3 text-sm text-slate-600">A page for the couple or company you’re planning for. They can tick off their tasks and change what you allow here. No account needed, so only share it with them.</p>
      <div className="mb-4 grid gap-2 sm:grid-cols-2">
        <ClientFields />
      </div>
      {pack ? (
        <div className="mb-4 rounded-xl bg-brand-50 p-3">
          <div className="flex gap-2">
            <input className="input text-xs" readOnly aria-label="Client’s link" value={url} onFocus={(e) => e.target.select()} />
            <Button title="Email the link" onClick={email}>
              <Mail size={16} />
            </Button>
            <Button variant="primary" title="Copy link" onClick={() => (navigator.clipboard.writeText(url), toast('Link copied'))}>
              <Copy size={16} />
            </Button>
          </div>
          <p className="mt-1.5 text-xs text-slate-600">{viewsLabel(views)}. Changes they make join your plan within a minute while you have it open.</p>
        </div>
      ) : null}
      <h3 className="text-sm font-medium">They can change</h3>
      <div className="mb-3">
        <p className="px-1.5 py-1 text-sm text-slate-600">Their own checklist tasks, always</p>
        {CAN_EDIT.map(option)}
      </div>
      <h3 className="text-sm font-medium">They can see</h3>
      <div>{CAN_SEE.map(option)}</div>
      {!pack && (
        <Button variant="primary" className="mt-4" disabled={busy} onClick={() => save(opts)}>
          {busy && <Loader2 size={16} className="animate-spin" />} Create their link
        </Button>
      )}
      {recent.length > 0 && (
        <div className="mt-4 border-t border-slate-100 pt-3">
          <h3 className="mb-1 text-sm font-medium">Latest from your links</h3>
          <ul className="space-y-1 text-sm text-slate-600">
            {recent.map((r) => (
              <li key={r.seq} className="flex gap-2">
                <span className="min-w-0 flex-1">
                  <span className="font-medium text-slate-800">{r.by}</span>: {describeChange(d, r.change)}
                </span>
                <span className="shrink-0 text-xs text-slate-400">{ago(r.at.slice(0, 19).replace('T', ' '))}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {pack && (
        <button
          className="mt-4 flex items-center gap-1 text-xs text-red-600 hover:underline"
          onClick={async () => {
            await deletePack(d.id, pack.token)
            setPack(null)
            toast('Link turned off')
          }}
        >
          <Link2Off size={12} /> Turn off this link
        </button>
      )}
    </div>
  )
}
