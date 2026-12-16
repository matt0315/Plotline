import { useEffect, useState } from 'react'
import { Crown } from 'lucide-react'
import type { Reminders as Settings } from '../../types/event'
import { update, useEvent } from '../../store/event'
import { gate, useAccount } from '../../store/account'
import { api } from '../../lib/api'
import { track } from '../../lib/track'
import { whoLabel } from '../../lib/tasks'
import { Button, Modal } from '../../components/ui'

const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
const OFF: Settings = { on: false, tz: 'UTC', me: true, client: false, suppliers: false, crew: false }

export const RemindersDialog = ({ onClose }: { onClose: () => void }) => {
  const d = useEvent((s) => s.doc)!
  const { isPro, user, cloud } = useAccount()
  const r = d.reminders ?? OFF
  const [stopped, setStopped] = useState<string[]>([])

  useEffect(() => {
    if (user && isPro) api<{ stopped: string[] }>(`/api/events/${encodeURIComponent(d.id)}/reminders`).then((x) => setStopped(x.stopped), () => {})
  }, [d.id, user, isPro])

  const set = (p: Partial<Settings>) =>
    update((x) => {
      x.reminders = { ...(x.reminders ?? OFF), ...p, tz: zone() }
    }, 'reminders')

  if (!isPro || !user)
    return (
      <Modal open onClose={onClose} title="Email reminders">
        <p className="text-sm text-slate-600">Plotline can email you, your client, your suppliers and your crew when their tasks are coming up, so you don’t have to chase.</p>
        <Button variant="primary" className="mt-4" onClick={() => (isPro && cloud ? useAccount.getState().setSignIn(true) : gate('reminders'))}>
          <Crown size={16} /> {isPro ? 'Sign in to switch on' : 'Unlock reminders'}
        </Button>
      </Modal>
    )

  const open = (d.tasks ?? []).filter((t) => !t.done && !t.private)
  const missing = (kind: 'supplier' | 'crew', list: { id: string; email: string }[]) => {
    const ids = new Set(open.filter((t) => t.who?.kind === kind).map((t) => t.who!.id))
    return list.filter((x) => ids.has(x.id) && !x.email.trim()).map((x) => whoLabel(d, { kind, id: x.id }))
  }
  const rows: { key: 'me' | 'client' | 'suppliers' | 'crew'; label: string; hint: string; warn?: string }[] = [
    { key: 'me', label: 'Me', hint: `${user.email}. Your own tasks, plus anything others are three days late with.` },
    { key: 'client', label: d.client?.name || 'My client', hint: d.client?.email || '', warn: d.client?.email ? undefined : 'Add their email below' },
    { key: 'suppliers', label: 'Suppliers', hint: 'Each gets only their own tasks.', warn: missing('supplier', d.suppliers).join(', ') },
    { key: 'crew', label: 'Crew', hint: 'Each gets only their own tasks.', warn: missing('crew', d.crew).join(', ') },
  ]

  return (
    <Modal open onClose={onClose} title="Email reminders" footer={<Button onClick={onClose}>Done</Button>}>
      <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
        <input
          type="checkbox"
          className="mt-1 accent-brand-600"
          checked={r.on}
          onChange={(e) => {
            set({ on: e.target.checked })
            if (e.target.checked) track('reminders_on')
          }}
        />
        <span>
          <span className="block text-sm font-medium">Send reminders for this event</span>
          <span className="block text-xs text-slate-500">Around 8 am your time: a week before something’s due, the day before, and once if it’s three days late. One email per person, however many tasks they have.</span>
        </span>
      </label>
      <fieldset disabled={!r.on} className={`mt-4 ${r.on ? '' : 'opacity-50'}`}>
        <legend className="mb-1 text-sm font-medium">Who gets them</legend>
        {rows.map((x) => (
          <label key={x.key} className="flex items-start gap-3 rounded-lg px-1 py-1.5">
            <input type="checkbox" className="mt-1 accent-brand-600" checked={r[x.key]} onChange={(e) => set({ [x.key]: e.target.checked })} />
            <span className="text-sm">
              {x.label}
              {x.hint && <span className="block text-xs text-slate-500">{x.hint}</span>}
              {x.warn && <span className="block text-xs text-amber-700">{x.key === 'client' ? x.warn : `No email yet for ${x.warn}`}</span>}
            </span>
          </label>
        ))}
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <ClientFields />
        </div>
      </fieldset>
      <p className="mt-4 text-xs text-slate-500">Clients, suppliers and crew see your email address ({user.email}) so they can reply to you, and can stop the emails at any time. They can tick tasks off from their own link, if you’ve made them one under Share.</p>
      {stopped.length > 0 && <p className="mt-2 text-xs text-amber-700">Asked us not to email them: {stopped.join(', ')}</p>}
    </Modal>
  )
}

/** The client's name and email, shared by the reminders and share dialogs. */
export const ClientFields = () => {
  const client = useEvent((s) => s.doc!.client)
  const set = (p: { name?: string; email?: string }) => update((d) => void (d.client = { name: '', email: '', ...d.client, ...p }), 'client')
  return (
    <>
      <label className="text-xs text-slate-500">
        Client’s name
        <input className="input mt-1" placeholder="Emma & Jack" value={client?.name ?? ''} maxLength={80} onChange={(e) => set({ name: e.target.value })} />
      </label>
      <label className="text-xs text-slate-500">
        Client’s email
        <input className="input mt-1" type="email" placeholder="emma@example.com" value={client?.email ?? ''} maxLength={200} onChange={(e) => set({ email: e.target.value })} />
      </label>
    </>
  )
}
