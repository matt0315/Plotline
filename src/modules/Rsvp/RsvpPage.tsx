import { useEffect, useState, type ReactNode } from 'react'
import { CalendarDays, Check, Loader2, MapPin, Navigation, UserPlus, X } from 'lucide-react'
import type { SubEvent } from '../../types/event'
import { useUI } from '../../store/ui'
import { ApiError } from '../../lib/api'
import { findParty, loadRsvp, sendReply, type PartyMember, type RsvpInfo } from '../../lib/rsvp'
import { fmt12 } from '../../lib/time'
import { track } from '../../lib/track'
import { Button } from '../../components/ui'
import MadeWith from '../../components/MadeWith'

interface Answer {
  /** Missing for someone new. */
  id?: string
  key: string
  name: string
  placeholder: string
  parts: SubEvent[]
  coming: boolean | null
  meal: string
  dietary: string
  needs: string
  yes: Record<string, boolean | undefined>
}

const longDate = (date: string) => new Date(`${date}T00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const when = (p: SubEvent) => [p.date && new Date(`${p.date}T00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }), p.time && fmt12(p.time), p.place].filter(Boolean).join(' · ')

let n = 0
const blank = (over: Partial<Answer> = {}): Answer => ({ key: `p${n++}`, name: '', placeholder: '', parts: [], coming: null, meal: '', dietary: '', needs: '', yes: {}, ...over })

const Choice = ({ value, onChange, label, yes = 'Coming', no = 'Can’t come' }: { value: boolean | null | undefined; onChange: (v: boolean) => void; label: string; yes?: string; no?: string }) => (
  <div role="radiogroup" aria-label={label} className="grid grid-cols-2 gap-2">
    {(
      [
        [true, yes],
        [false, no],
      ] as const
    ).map(([v, text]) => (
      <button
        key={text}
        type="button"
        role="radio"
        aria-checked={value === v}
        onClick={() => onChange(v)}
        className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 text-sm font-medium transition ${value === v ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'}`}
      >
        {value === v && <Check size={15} />}
        {text}
      </button>
    ))}
  </div>
)

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="block text-sm font-medium text-slate-700">
    {label}
    <div className="mt-1 font-normal">{children}</div>
  </label>
)

const Person = ({ a, info, set, remove }: { a: Answer; info: RsvpInfo; set: (p: Partial<Answer> | ((was: Answer) => Partial<Answer>)) => void; remove?: () => void }) => {
  const isNew = !a.id
  return (
    <fieldset className="rounded-xl border border-slate-200 p-4">
      <legend className="sr-only">{a.name || a.placeholder || 'Guest'}</legend>
      <div className="mb-3 flex items-center gap-2">
        {isNew || a.placeholder ? (
          <div className="flex-1">
            <Field label={a.placeholder ? `${a.placeholder}: their name` : 'Full name'}>
              <input className="input" autoComplete="off" maxLength={120} value={a.name} onChange={(e) => set({ name: e.target.value })} />
            </Field>
          </div>
        ) : (
          <h2 className="flex-1 text-lg font-semibold">{a.name}</h2>
        )}
        {remove && (
          <button type="button" aria-label="Remove this person" className="self-start rounded-lg p-1.5 text-slate-400 hover:bg-slate-100" onClick={remove}>
            <X size={16} />
          </button>
        )}
      </div>
      <Choice label={`Is ${a.name || 'this guest'} coming?`} value={a.coming} onChange={(coming) => set({ coming })} />
      {a.coming && (
        <div className="mt-4 space-y-4">
          {info.meals.length > 0 && (
            <Field label="Meal">
              <select className="input cursor-pointer" value={a.meal} onChange={(e) => set({ meal: e.target.value })}>
                <option value="">Choose a meal</option>
                {info.meals.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {info.askDietary && (
            <Field label="Allergies or dietary needs">
              <input className="input" maxLength={300} placeholder="Leave blank if none" value={a.dietary} onChange={(e) => set({ dietary: e.target.value })} />
            </Field>
          )}
          {info.askNeeds && (
            <Field label="Access or seating needs">
              <input className="input" maxLength={300} placeholder="Wheelchair space, high chair… Leave blank if none" value={a.needs} onChange={(e) => set({ needs: e.target.value })} />
            </Field>
          )}
        </div>
      )}
      {a.parts.map((p) => (
        <div key={p.id} className="mt-4 border-t border-slate-100 pt-4">
          <p className="mb-2 text-sm">
            <span className="font-medium">{p.name}</span>
            {when(p) && <span className="block text-xs text-slate-500">{when(p)}</span>}
          </p>
          <Choice label={`${p.name}: is ${a.name || 'this guest'} coming?`} value={a.yes[p.id]} onChange={(v) => set((was) => ({ yes: { ...was.yes, [p.id]: v } }))} />
        </div>
      ))}
    </fieldset>
  )
}

/** Where a guest lands from their invitation: find their name, say who's coming, done. No account. */
export default function RsvpPage() {
  const token = useUI((s) => s.shareToken)!
  const [info, setInfo] = useState<RsvpInfo | null>(null)
  const [fatal, setFatal] = useState('')
  const [name, setName] = useState('')
  const [parties, setParties] = useState<PartyMember[][] | null>(null)
  const [people, setPeople] = useState<Answer[] | null>(null)
  const [replied, setReplied] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  useEffect(() => {
    loadRsvp(token).then(
      (i) => {
        setInfo(i)
        useUI.getState().set({ shareRef: i.ref })
        document.title = `RSVP: ${i.name}`
      },
      (e) => setFatal(e instanceof ApiError && e.status < 500 ? e.message : 'This page couldn’t load. Check your connection and try again'),
    )
  }, [token])

  const say = (e: unknown) => setError(e instanceof Error ? e.message : 'Something went wrong. Please try again')

  const choose = (p: PartyMember[]) => {
    setReplied(p.some((x) => x.replied))
    setPeople(p.map((x) => blank({ id: x.id, name: x.name, placeholder: x.placeholder, parts: x.parts })))
    setError('')
  }

  const search = async () => {
    if (busy || !name.trim()) return
    setBusy(true)
    setError('')
    try {
      const found = await findParty(token, name)
      setParties(found)
      if (found.length === 1) choose(found[0])
    } catch (e) {
      say(e)
    }
    setBusy(false)
  }

  const send = async () => {
    if (busy || !people || !info) return
    const who = (a: Answer) => a.name.trim() || a.placeholder || 'everyone'
    const unsaid = people.find((a) => a.coming === null)
    if (unsaid) return setError(`Is ${who(unsaid)} coming?`)
    const nameless = people.find((a) => a.coming && !a.name.trim())
    if (nameless) return setError(nameless.placeholder ? `Who is “${nameless.placeholder}”? Add their name` : 'Add a name for everyone')
    const hungry = people.find((a) => a.coming && info.meals.length && !a.meal)
    if (hungry) return setError(`Choose a meal for ${who(hungry)}`)
    const part = people.flatMap((a) => a.parts.filter((p) => a.yes[p.id] === undefined).map((p) => ({ a, p })))[0]
    if (part) return setError(`Is ${who(part.a)} coming to the ${part.p.name}?`)
    setBusy(true)
    setError('')
    try {
      await sendReply(
        token,
        people.map((a) => ({ id: a.id, name: a.name.trim() || undefined, coming: !!a.coming, meal: a.meal, dietary: a.dietary, needs: a.needs, parts: a.yes as Record<string, boolean> })),
        message,
      )
      track('rsvp_reply')
      setDone(true)
      window.scrollTo(0, 0)
    } catch (e) {
      say(e)
    }
    setBusy(false)
  }

  const v = info?.venue
  const place = v ? [v.name, v.room, v.address && v.address !== v.name ? v.address : ''].filter(Boolean).join(', ') : ''
  const directions = v && (v.lat || v.lng) && v.name ? `https://www.google.com/maps/dir/?api=1&destination=${v.lat},${v.lng}` : ''

  let body: ReactNode
  if (fatal) body = <p className="py-6 text-center text-slate-600">{fatal}</p>
  else if (!info)
    body = (
      <div className="flex justify-center py-12 text-slate-400">
        <Loader2 className="animate-spin" />
      </div>
    )
  else if (done)
    body = (
      <div className="py-4 text-center" role="status">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <Check />
        </div>
        <h2 className="text-lg font-semibold">Thank you, your reply’s been sent</h2>
        <p className="mt-1 text-sm text-slate-600">{people?.some((p) => p.coming) ? 'See you there.' : 'Sorry you can’t make it.'}</p>
        <Button
          className="mt-5"
          onClick={() => {
            setDone(false)
            setPeople(null)
            setParties(null)
            setName('')
            setMessage('')
          }}
        >
          Change it, or reply for someone else
        </Button>
      </div>
    )
  else if (info.closed)
    body = <p className="py-4 text-center text-slate-600">Replies closed on {longDate(info.closes)}. If you still need to reply, please contact your host.</p>
  else if (people)
    body = (
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        {replied && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">We already have a reply from you. Sending this one replaces it.</p>}
        {people.map((a) => (
          <Person
            key={a.key}
            a={a}
            info={info}
            set={(p) => setPeople((all) => all && all.map((x) => (x.key === a.key ? { ...x, ...(typeof p === 'function' ? p(x) : p) } : x)))}
            remove={!a.id && people.length > 1 ? () => setPeople((all) => all && all.filter((x) => x.key !== a.key)) : undefined}
          />
        ))}
        {!people[0].id && people.length < 8 && (
          <Button type="button" onClick={() => setPeople([...people, blank({ parts: info.parts, coming: true })])}>
            <UserPlus size={16} /> Add someone coming with you
          </Button>
        )}
        <Field label="Message to your host (optional)">
          <textarea className="input h-20" maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} />
        </Field>
        {error && (
          <p role="alert" className="text-sm font-medium text-red-600">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <Button
            type="button"
            onClick={() => {
              setPeople(null)
              setParties(null)
              setError('')
            }}
          >
            Back
          </Button>
          <Button type="submit" variant="primary" className="flex-1 py-2.5" disabled={busy}>
            {busy && <Loader2 size={16} className="animate-spin" />} Send reply
          </Button>
        </div>
        {(info.askDietary || info.askNeeds) && (
          <p className="text-xs text-slate-500">
            Your answers go to the host of this event, who may pass meals and needs on to the caterer and venue. Plotline stores them for the host.{' '}
            <a className="underline" href="/privacy/" target="_blank" rel="noopener">
              Privacy
            </a>
          </p>
        )}
      </form>
    )
  else
    body = (
      <form
        onSubmit={(e) => {
          e.preventDefault()
          search()
        }}
      >
        <Field label="Your full name">
          <div className="flex gap-2">
            <input className="input" autoFocus autoComplete="name" maxLength={120} value={name} onChange={(e) => (setName(e.target.value), setParties(null), setError(''))} />
            <Button type="submit" variant="primary" disabled={busy || !name.trim()}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : 'Next'}
            </Button>
          </div>
        </Field>
        <p className="mt-1.5 text-xs text-slate-500">First and last name, the way your host would write it.</p>
        {parties && parties.length > 1 && (
          <div className="mt-4">
            <p className="mb-2 text-sm font-medium">Which is you?</p>
            <div className="space-y-2">
              {parties.map((p) => (
                <button key={p[0].id} type="button" onClick={() => choose(p)} className="block w-full rounded-lg border border-slate-200 px-3 py-2.5 text-left text-sm hover:border-brand-500">
                  {p.map((x) => x.name || x.placeholder).join(', ')}
                </button>
              ))}
            </div>
          </div>
        )}
        {parties && !parties.length && (
          <div role="alert" className="mt-4 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
            {/\s/.test(name.trim()) ? `We can’t find “${name.trim()}” on the list. ` : 'We need your first and last name to find you. '}
            {info.open ? 'Check the spelling, or reply as someone new.' : 'Try the full name your invitation was sent to, or check with your host.'}
            {info.open && (
              <Button type="button" size="sm" className="mt-2 block" onClick={() => (setReplied(false), setError(''), setPeople([blank({ name: name.trim(), parts: info.parts })]))}>
                Reply as {name.trim()}
              </Button>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm font-medium text-red-600">
            {error}
          </p>
        )}
      </form>
    )

  return (
    <div className="min-h-full bg-gradient-to-b from-brand-50 to-slate-50 px-4 py-8 sm:py-14">
      <main className="mx-auto max-w-lg">
        {info && (
          <header className="mb-6 text-center">
            <p className="text-sm text-slate-500">You’re invited to</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{info.name}</h1>
            <div className="mt-4 space-y-1.5 text-sm text-slate-600">
              {info.date && (
                <p className="flex items-center justify-center gap-1.5">
                  <CalendarDays size={15} className="shrink-0 text-slate-400" /> {longDate(info.date)}
                  {info.time && `, ${fmt12(info.time)}`}
                </p>
              )}
              {place && (
                <p className="flex items-center justify-center gap-1.5">
                  <MapPin size={15} className="shrink-0 text-slate-400" /> {place}
                </p>
              )}
              {directions && (
                <a href={directions} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-brand-600 hover:underline">
                  <Navigation size={13} /> Directions
                </a>
              )}
            </div>
            {info.message && <p className="mt-5 whitespace-pre-wrap text-slate-700">{info.message}</p>}
          </header>
        )}
        <div className="card p-5 sm:p-6">{body}</div>
        {info && !info.closed && info.closes && !done && <p className="mt-3 text-center text-sm text-slate-500">Please reply by {longDate(info.closes)}</p>}
        <p className="mt-8 text-center text-xs text-slate-400">
          <MadeWith source="rsvp" />
        </p>
      </main>
    </div>
  )
}
