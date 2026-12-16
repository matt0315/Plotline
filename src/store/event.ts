import { useMemo } from 'react'
import { create } from 'zustand'
import { produce, type Draft } from 'immer'
import type { EventDoc, EventSummary, LinkEdits } from '../types/event'
import { storage } from './persistence'
import { moneyFor } from '../lib/money'
import { fixJoins } from '../lib/runs'

const HISTORY = 100
const COALESCE_MS = 800

type SaveState = 'idle' | 'saving' | 'saved' | 'error'

interface EventState {
  doc: EventDoc | null
  past: EventDoc[]
  future: EventDoc[]
  lastKey: string | null
  lastAt: number
  readOnly: boolean
  /** On a shared link: the few things its holder may change. Everything else stays read-only. */
  edits: LinkEdits | null
  saveState: SaveState
  events: EventSummary[]

  /** Mutate the document. Updates with the same `key` inside 800ms merge into one undo step (drags, typing). */
  update: (fn: (d: Draft<EventDoc>) => void, key?: string) => void
  undo: () => void
  redo: () => void
  /** Merge someone else's changes. They join every undo step, so undoing your own work never undoes theirs. */
  receive: (fn: (d: Draft<EventDoc>) => void) => void
  open: (doc: EventDoc, opts?: { readOnly?: boolean; edits?: LinkEdits | null }) => void
  close: () => void
  refreshEvents: () => Promise<void>
}

/** What a link's holder changed, minus anything they aren't allowed to. The server checks again. */
const allowed = (was: EventDoc, next: EventDoc, may: LinkEdits): EventDoc => {
  let guests = may.guests ? next.guests : was.guests
  if (guests !== was.guests) {
    const had = new Set(was.guests.map((g) => g.id))
    if (guests.some((g) => !had.has(g.id) && !g.from)) guests = guests.map((g) => (had.has(g.id) || g.from ? g : { ...g, from: 'client' }))
  }
  // Tasks can be ticked off, not added, reworded or removed.
  let tasks = was.tasks
  if (may.tasks && next.tasks !== was.tasks) {
    const now = new Map(next.tasks?.map((t) => [t.id, t.done]))
    if (was.tasks?.some((t) => now.has(t.id) && now.get(t.id) !== t.done)) tasks = was.tasks.map((t) => (now.has(t.id) && now.get(t.id) !== t.done ? { ...t, done: now.get(t.id) } : t))
  }
  const out = { ...was, guests, tasks, mood: may.mood ? next.mood : was.mood }
  return out.guests === was.guests && out.tasks === was.tasks && out.mood === was.mood ? was : out
}

export const useEvent = create<EventState>((set, get) => ({
  doc: null,
  past: [],
  future: [],
  lastKey: null,
  lastAt: 0,
  readOnly: false,
  edits: null,
  saveState: 'idle',
  events: [],

  update: (fn, key) => {
    const { doc, past, lastKey, lastAt, readOnly, edits } = get()
    if (!doc || (readOnly && !edits)) return
    const made = produce(doc, (d) => {
      fn(d)
      // Trestle runs: keep each table's joined ends current whatever moved it.
      if (d.layout.items.some((i) => i.joinable)) fixJoins(d.layout.items)
      d.meta.updated = new Date().toISOString()
    })
    const next = readOnly && edits ? allowed(doc, made, edits) : made
    if (next === doc) return
    const now = Date.now()
    const merge = key != null && key === lastKey && now - lastAt < COALESCE_MS
    set({
      doc: next,
      past: merge ? past : [...past.slice(-HISTORY + 1), doc],
      future: [],
      lastKey: key ?? null,
      lastAt: now,
    })
  },

  undo: () => {
    const { doc, past, future } = get()
    if (!doc || !past.length) return
    set({ doc: past[past.length - 1], past: past.slice(0, -1), future: [doc, ...future], lastKey: null })
  },

  redo: () => {
    const { doc, past, future } = get()
    if (!doc || !future.length) return
    set({ doc: future[0], past: [...past, doc], future: future.slice(1), lastKey: null })
  },

  receive: (fn) => {
    const { doc, past, future } = get()
    if (!doc) return
    const merge = (d: EventDoc) => produce(d, fn)
    set({ doc: produce(merge(doc), (d) => void (d.meta.updated = new Date().toISOString())), past: past.map(merge), future: future.map(merge), lastKey: null })
  },

  open: (doc, opts) =>
    set({ doc, past: [], future: [], lastKey: null, readOnly: !!opts?.readOnly, edits: opts?.edits ?? null, saveState: 'idle' }),

  close: () => set({ doc: null, past: [], future: [] }),

  refreshEvents: async () => set({ events: await storage().listEvents() }),
}))

/* ---------- Autosave ---------- */

let timer: ReturnType<typeof setTimeout> | undefined
let lastSaved: EventDoc | null = null

useEvent.subscribe((s, prev) => {
  if (!s.doc || s.readOnly || s.doc === prev.doc || s.doc === lastSaved) return
  if (prev.doc?.id !== s.doc.id) {
    // Just opened — nothing to save yet.
    lastSaved = s.doc
    return
  }
  clearTimeout(timer)
  useEvent.setState({ saveState: 'saving' })
  timer = setTimeout(async () => {
    const doc = useEvent.getState().doc
    if (!doc) return
    try {
      await storage().saveEvent(doc)
      lastSaved = doc
      useEvent.setState({ saveState: 'saved' })
      useEvent.getState().refreshEvents()
    } catch (e) {
      console.error('Save failed', e)
      useEvent.setState({ saveState: 'error' })
    }
  }, 400)
})

/** Flush pending saves when the tab closes. */
window.addEventListener('beforeunload', () => {
  const doc = useEvent.getState().doc
  if (doc && doc !== lastSaved && !useEvent.getState().readOnly) storage().saveEvent(doc)
})

export const doc = () => useEvent.getState().doc!
export const update = (fn: (d: Draft<EventDoc>) => void, key?: string) => useEvent.getState().update(fn, key)

/** Formatter for the open event's currency. */
export const useMoney = () => {
  const currency = useEvent((s) => s.doc?.currency ?? 'USD')
  return useMemo(() => moneyFor(currency), [currency])
}

/** Whether the person here can change this part: always on your own event, and only what the link allows on a shared one. */
export const useCanEdit = (part: keyof LinkEdits) => useEvent((s) => !s.readOnly || !!s.edits?.[part])
