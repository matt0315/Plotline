import { useEffect, useState } from 'react'
import { Copy, Crown, Download, ExternalLink, Link2Off, Loader2, Plus, X } from 'lucide-react'
import type { RsvpPage } from '../../types/event'
import { doc, update, useEvent } from '../../store/event'
import { gate, useAccount } from '../../store/account'
import { storage } from '../../store/persistence'
import { createRsvpLink, defaultRsvp, deleteRsvpLink, rsvpLink, rsvpUrl } from '../../lib/rsvp'
import { download, listViews, slug, viewsLabel, type LinkViews } from '../../lib/share'
import { track } from '../../lib/track'
import { Button, Modal, toast } from '../../components/ui'

/** Set up the page guests reply on, and get its link. */
export const RsvpDialog = ({ onClose, onParts }: { onClose: () => void; onParts: () => void }) => {
  const d = useEvent((s) => s.doc)!
  const { isPro, user, cloud } = useAccount()
  const [token, setToken] = useState<string | null | undefined>(undefined)
  const [views, setViews] = useState<LinkViews | undefined>()
  const [busy, setBusy] = useState(false)
  const [meal, setMeal] = useState('')
  const [draft] = useState(() => defaultRsvp(d))
  const r = d.rsvp ?? draft
  const ready = isPro && !!user && cloud

  useEffect(() => {
    if (!ready) return
    rsvpLink(d.id).then((t) => {
      setToken(t)
      if (t) listViews(d.id).then((v) => setViews(v.find((x) => x.token === t)))
    })
  }, [ready, d.id])

  const set = (p: Partial<RsvpPage>, key?: string) => update((x) => void (x.rsvp = { ...(x.rsvp ?? draft), ...p }), key && `rsvp-${key}`)

  const addMeal = () => {
    const m = meal.trim().slice(0, 120)
    if (m && !r.meals.some((x) => x.toLowerCase() === m.toLowerCase())) set({ meals: [...r.meals, m] })
    setMeal('')
  }

  const create = async () => {
    setBusy(true)
    try {
      if (!doc().rsvp) set({})
      // The page reads the saved event, so the latest version has to be there first.
      await storage().saveEvent(doc())
      setToken(await createRsvpLink(d.id))
      track('rsvp_page')
    } catch {
      toast('Couldn’t create the page. Try again')
    }
    setBusy(false)
  }

  if (!ready)
    return (
      <Modal open onClose={onClose} title="RSVP page">
        <p className="text-sm text-slate-600">One link for every invitation. Guests find their name, say who’s coming, pick a meal and tell you about allergies and access needs. It all lands in your guest list, with nothing to retype.</p>
        <Button variant="primary" className="mt-4" onClick={() => (isPro && cloud ? useAccount.getState().setSignIn(true) : gate('rsvp'))}>
          <Crown size={16} /> {isPro ? 'Sign in to set it up' : 'Unlock the RSVP page'}
        </Button>
      </Modal>
    )

  const url = token ? rsvpUrl(token) : ''
  const qr = async () => {
    const Q = await import('qrcode')
    const png = await Q.toDataURL(url, { margin: 1, width: 1000 })
    download(await (await fetch(png)).blob(), `${slug(d.name)}-rsvp-qr.png`)
  }
  const copyInvite = () => {
    navigator.clipboard.writeText(`You’re invited to ${d.name}! Please let us know if you can make it${r.closes ? ` by ${new Date(`${r.closes}T00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}` : ''}: ${url}`)
    toast('Message copied')
  }
  const replies = d.guests.filter((g) => g.reply).length
  const surnames = d.guests.filter((g) => g.name.trim() && !/\s/.test(g.name.trim()) && !g.plusOneOf).length

  return (
    <Modal open onClose={onClose} title="RSVP page" width="max-w-xl" footer={<Button onClick={onClose}>Done</Button>}>
      {token === undefined ? (
        <div className="flex justify-center py-6 text-slate-400">
          <Loader2 className="animate-spin" />
        </div>
      ) : token ? (
        <div className="mb-5 rounded-xl bg-brand-50 p-3">
          <div className="flex gap-2">
            <input className="input text-xs" readOnly aria-label="RSVP page link" value={url} onFocus={(e) => e.target.select()} />
            <Button variant="primary" title="Copy link" onClick={() => (navigator.clipboard.writeText(url), toast('Link copied'))}>
              <Copy size={16} />
            </Button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Button size="sm" onClick={copyInvite}>
              <Copy size={14} /> Copy a message to send
            </Button>
            <Button size="sm" onClick={qr}>
              <Download size={14} /> QR code for invitations
            </Button>
            <Button size="sm" onClick={() => window.open(url, '_blank', 'noopener')}>
              <ExternalLink size={14} /> Preview
            </Button>
          </div>
          <p className="mt-2 text-xs text-slate-600">
            {viewsLabel(views)}. {replies ? `${replies} guest${replies === 1 ? ' has' : 's have'} replied.` : 'No replies yet.'} Replies appear in your guest list within a minute while you have it open.
          </p>
        </div>
      ) : (
        <div className="mb-5">
          <p className="text-sm text-slate-600">Guests open your link, find their name and reply for themselves and their plus-one. Answers go straight into your guest list. Check the settings below, then create the link.</p>
          <Button variant="primary" className="mt-3" disabled={busy} onClick={create}>
            {busy && <Loader2 size={16} className="animate-spin" />} Create RSVP page
          </Button>
        </div>
      )}

      {!d.guests.length && !r.open && <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Your guest list is empty, so nobody will find their name yet. Add your guests, or let anyone reply below.</p>}
      {surnames > 0 && !r.open && (
        <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {surnames} guest{surnames === 1 ? ' has' : 's have'} only a first name on your list. Add last names so they can be found.
        </p>
      )}

      <div className="space-y-4">
        <label className="block text-sm font-medium">
          Message
          <textarea className="input mt-1 h-20 font-normal" maxLength={2000} placeholder="We can’t wait to celebrate with you. Dress code: garden party." value={r.message} onChange={(e) => set({ message: e.target.value }, 'message')} />
        </label>
        <label className="block text-sm font-medium">
          Reply by
          <input type="date" className="input mt-1 block w-auto font-normal" value={r.closes} onChange={(e) => set({ closes: e.target.value }, 'closes')} />
          <span className="mt-1 block text-xs font-normal text-slate-500">The page stops taking replies the day after. Leave it blank to keep it open.</span>
        </label>
        <div>
          <p className="text-sm font-medium">Meals to choose from</p>
          {r.meals.length > 0 && (
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {r.meals.map((m) => (
                <li key={m} className="flex items-center gap-1 rounded-full bg-slate-100 py-1 pr-1.5 pl-3 text-sm">
                  {m}
                  <button aria-label={`Remove ${m}`} className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700" onClick={() => set({ meals: r.meals.filter((x) => x !== m) })}>
                    <X size={13} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {r.meals.length < 20 && (
            <form
              className="mt-2 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                addMeal()
              }}
            >
              <input className="input" aria-label="Add a meal" placeholder="Roast chicken" value={meal} maxLength={120} onChange={(e) => setMeal(e.target.value)} />
              <Button type="submit" disabled={!meal.trim()}>
                <Plus size={16} /> Add
              </Button>
            </form>
          )}
          {!r.meals.length && <p className="mt-1 text-xs text-slate-500">With none listed, guests aren’t asked about food choices. Add “Kids’ meal” if children are coming.</p>}
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-medium">Also ask</p>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="accent-brand-600" checked={r.askDietary} onChange={(e) => set({ askDietary: e.target.checked })} />
            Allergies and dietary needs
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="accent-brand-600" checked={r.askNeeds} onChange={(e) => set({ askNeeds: e.target.checked })} />
            Access and seating needs
          </label>
          {(d.parts ?? []).map((p) => (
            <label key={p.id} className="flex items-center gap-2">
              <input type="checkbox" className="accent-brand-600" checked={!r.skipParts?.includes(p.id)} onChange={(e) => set({ skipParts: e.target.checked ? (r.skipParts ?? []).filter((x) => x !== p.id) : [...(r.skipParts ?? []), p.id] })} />
              {p.name || 'Unnamed event'}, for the {d.guests.filter((g) => g.parts?.[p.id]).length} invited to it
            </label>
          ))}
          <button className="text-xs text-brand-600 hover:underline" onClick={onParts}>
            {d.parts?.length ? 'Edit other events' : 'Add a rehearsal dinner, brunch or other event'}
          </button>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 accent-brand-600" checked={!!r.open} onChange={(e) => set({ open: e.target.checked || undefined })} />
          <span>
            Let people who aren’t on my list reply too
            <span className="block text-xs text-slate-500">For open invitations and registrations. They’re added to your guest list.</span>
          </span>
        </label>
      </div>
      {token && (
        <button
          className="mt-5 flex items-center gap-1 text-xs text-red-600 hover:underline"
          onClick={async () => {
            if (!confirm('Turn off the RSVP page? Links and QR codes you’ve already sent will stop working. Replies you have are kept.')) return
            await deleteRsvpLink(d.id)
            setToken(null)
          }}
        >
          <Link2Off size={12} /> Turn off this page
        </button>
      )}
    </Modal>
  )
}
