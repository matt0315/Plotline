import type { ID, RoomSetup, Seat } from '../../types/event'
import { uid } from '../../lib/id'
import { doc, update } from '../../store/event'
import { useLayoutView } from './viewStore'

/**
 * Room setups: the same event laid out more than one way (airwalls open, half the ballroom, wet weather).
 * The setup in use is the live floor plan, so everything else keeps reading `layout`; the others wait in `layout.setups`.
 */
const snapshot = (id: ID, name: string): RoomSetup => {
  const d = doc()
  const seats: Record<ID, Seat> = {}
  for (const g of d.guests) if (g.seat) seats[g.id] = g.seat
  return { id, name, spaces: d.layout.spaces, items: d.layout.items, ...(d.layout.basePlan ? { basePlan: d.layout.basePlan } : {}), seats }
}

const done = () => useLayoutView.getState().set({ selected: [], chairEdit: null, chairSel: null, fill: null, fillPreview: [] })

/** Keep the plan as it is now, and carry on with a copy of it under a new name. */
export const addSetup = () => {
  const now = doc().layout.setup ?? { id: uid('u'), name: 'Setup 1' }
  const kept = snapshot(now.id, now.name)
  const n = (doc().layout.setups?.length ?? 0) + 2
  update((d) => {
    d.layout.setups = [...(d.layout.setups ?? []), kept]
    d.layout.setup = { id: uid('u'), name: `Setup ${n}` }
  })
  done()
}

/** Swap another setup in. Everyone goes back to the seat they had there. */
export const switchSetup = (id: ID) => {
  const { setup, setups = [] } = doc().layout
  const to = setups.find((s) => s.id === id)
  if (!to || !setup) return
  const kept = snapshot(setup.id, setup.name)
  const here = new Set(to.items.map((i) => i.id))
  update((d) => {
    d.layout.spaces = to.spaces
    d.layout.items = to.items
    if (to.basePlan) d.layout.basePlan = to.basePlan
    else delete d.layout.basePlan
    d.layout.setup = { id: to.id, name: to.name }
    d.layout.setups = setups.map((s) => (s.id === id ? kept : s))
    for (const g of d.guests) {
      const seat = to.seats[g.id]
      if (seat && here.has(seat.itemId) && g.rsvp !== 'no') g.seat = { ...seat }
      else delete g.seat
    }
  })
  done()
}

export const renameSetup = (name: string) =>
  update((d) => {
    if (d.layout.setup) d.layout.setup.name = name
  }, 'setup-name')

export const deleteSetup = (id: ID) =>
  update((d) => {
    d.layout.setups = d.layout.setups?.filter((s) => s.id !== id)
    if (!d.layout.setups?.length) {
      delete d.layout.setups
      delete d.layout.setup
    }
  })
