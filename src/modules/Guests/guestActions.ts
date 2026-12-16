import { doc, update, useEvent } from '../../store/event'
import { isSeating, seatsLocal, seatsWorld } from '../../lib/geometry'
import { seatKey } from '../../lib/derived'
import { track } from '../../lib/track'
import { newGuest, sameName, type Imported } from './importGuests'

export { newGuest }

/** "Vegan" plus "Allergy: Nuts" is both; the same thing again changes nothing. */
const addTo = (had: string, now: string) => {
  const has = had.toLowerCase()
  const more = now.split(/,\s*/).filter((v) => v && !has.includes(v.toLowerCase()))
  return [had.trim(), ...more].filter(Boolean).join(', ')
}

/** Put an imported list into the event, updating people already on it if asked. Blank cells never wipe what's there. */
export const importGuests = (list: Imported[], updateExisting: boolean) => {
  const d = doc()
  const free = new Map(d.layout.items.filter((i) => isSeating(i) && i.kind !== 'chair').map((t) => [t.id, new Set(seatsLocal(t).map((_, i) => i))]))
  for (const g of d.guests) if (g.seat) free.get(g.seat.itemId)?.delete(g.seat.index)
  const label = (s: string) => s.trim().toLowerCase()
  // "1", "Table 1" and "Head table" all find "Table 1 · Head table".
  const tableFor = (want: string) => d.layout.items.find((i) => free.has(i.id) && [label(i.label), ...label(i.label).split(' · ')].some((l) => l === label(want) || l === `table ${label(want)}`))
  // The client doesn't do the seating, so their table column is passed on as a note.
  const seating = !useEvent.getState().readOnly
  let added = 0
  let updated = 0
  let unseated = 0
  update((x) => {
    const matched = new Set<string>()
    for (const { guest, table, rsvpKnown } of list) {
      const old = updateExisting ? x.guests.find((g) => !matched.has(g.id) && sameName(g.name, guest.name)) : undefined
      const g = old ?? guest
      if (old) {
        matched.add(old.id)
        for (const k of ['group', 'side', 'meal', 'email', 'phone'] as const) if (guest[k]) old[k] = guest[k]
        // Never drop a need because this list didn't mention it: add to what's there.
        for (const k of ['dietary', 'needs'] as const) if (guest[k]) old[k] = addTo(old[k] ?? '', guest[k])
        if (guest.notes && !old.notes.includes(guest.notes)) old.notes = [old.notes, guest.notes].filter(Boolean).join('\n')
        if (rsvpKnown) old.rsvp = guest.rsvp
        updated++
      } else {
        x.guests.push(g)
        added++
      }
      if (g.rsvp === 'no') delete g.seat
      if (!table || g.seat || g.rsvp === 'no') continue
      const t = seating ? tableFor(table) : undefined
      const seat = t && [...free.get(t.id)!][0]
      if (t && seat != null) {
        g.seat = { itemId: t.id, index: seat }
        free.get(t.id)!.delete(seat)
      } else {
        // No such table, or it's full: keep what the list said.
        const said = `Table: ${table}`
        if (!g.notes.includes(said)) g.notes = [g.notes, said].filter(Boolean).join('\n')
        unseated++
      }
    }
  })
  track('guests_import')
  return { added, updated, unseated }
}

/** Seat everyone attending who isn't seated, keeping groups together where possible. */
export const autoSeat = () => {
  const d = doc()
  const taken = new Set(d.guests.filter((g) => g.seat).map((g) => seatKey(g.seat!.itemId, g.seat!.index)))
  const tables = d.layout.items.filter(isSeating).sort((a, b) => a.y - b.y || a.x - b.x)
  const free = new Map(tables.map((t) => [t.id, seatsLocal(t).map((_, i) => i).filter((i) => !taken.has(seatKey(t.id, i)))]))
  const waiting = d.guests.filter((g) => !g.seat && g.rsvp !== 'no')
  const groups = new Map<string, typeof waiting>()
  for (const g of waiting) {
    const k = g.group || g.plusOneOf || `solo-${g.id}`
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k)!.push(g)
  }
  const assign = new Map<string, { itemId: string; index: number }>()
  // Largest groups first, into the table with the most room.
  for (const members of [...groups.values()].sort((a, b) => b.length - a.length)) {
    let rest = [...members]
    while (rest.length) {
      const best = tables.map((t) => ({ t, n: free.get(t.id)!.length })).filter((x) => x.n > 0)
      if (!best.length) break
      const fit = best.find((x) => x.n >= rest.length) ?? best.sort((a, b) => b.n - a.n)[0]
      const seats = free.get(fit.t.id)!
      for (const g of rest.splice(0, seats.length)) assign.set(g.id, { itemId: fit.t.id, index: seats.shift()! })
    }
  }
  update((dd) => {
    for (const g of dd.guests) if (assign.has(g.id)) g.seat = assign.get(g.id)
  })
  if (assign.size) track('auto_seat')
  return { seated: assign.size, left: waiting.length - assign.size }
}

/** Nearest free seat to a point (metres), within reach of a table. */
export const nearestFreeSeat = (p: { x: number; y: number }, ignoreGuest?: string) => {
  const d = doc()
  const taken = new Set(d.guests.filter((g) => g.seat && g.id !== ignoreGuest).map((g) => seatKey(g.seat!.itemId, g.seat!.index)))
  let best: { itemId: string; index: number; dist: number } | null = null
  for (const item of d.layout.items) {
    if (!isSeating(item)) continue
    const reach = Math.max(item.w, item.h) / 2 + 1.2
    if (Math.hypot(item.x - p.x, item.y - p.y) > reach + (item.kind === 'chair-block' ? Math.max(item.w, item.h) : 0)) continue
    seatsWorld(item).forEach((s, index) => {
      if (taken.has(seatKey(item.id, index))) return
      const dist = Math.hypot(s.x - p.x, s.y - p.y)
      if (!best || dist < best.dist) best = { itemId: item.id, index, dist }
    })
  }
  return best as { itemId: string; index: number; dist: number } | null
}

export const seatGuest = (guestId: string, seat: { itemId: string; index: number } | undefined) =>
  update((d) => {
    const g = d.guests.find((x) => x.id === guestId)
    if (!g) return
    if (seat) {
      // Swap if someone's already there.
      const other = d.guests.find((x) => x.id !== guestId && x.seat?.itemId === seat.itemId && x.seat.index === seat.index)
      if (other) {
        if (g.seat) other.seat = { ...g.seat }
        else delete other.seat
      }
      g.seat = { ...seat }
    } else delete g.seat
  })
