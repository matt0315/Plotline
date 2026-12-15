import type { Draft } from 'immer'
import type { EventDoc, LayoutItem } from '../../types/event'
import { FURNITURE_BY_KEY } from '../../data/furniture'
import { ASSETS_BY_KEY } from '../../data/assets'
import { TENT_PRESETS_BY_KEY, tentName, tentSpec } from '../../data/tents'
import { kitKey } from '../../data/library'
import { kitEntries } from '../../lib/kit'
import { nextInRun, runOf } from '../../lib/runs'
import { doc, update } from '../../store/event'
import { uid } from '../../lib/id'
import { toast } from '../../components/ui'
import { CHAIR, bbox, footprint, isSeating, isTable, rotate as rotateBy2d, seatsLocal, snap as snapTo, toLocal, type Pt } from '../../lib/geometry'
import { SNAP, useLayoutView, viewCenter } from './viewStore'

/** Tables people sit at, for numbering the next one. */
const tableCount = () => doc().layout.items.filter((i) => isTable(i) && (i.kind !== 'asset' || i.seats > 0)).length

export const makeItem = (key: string, x: number, y: number): LayoutItem => {
  const base = { id: uid('i'), key, x: snapTo(x, SNAP), y: snapTo(y, SNAP), rotation: 0 }
  // Your own kit: a custom item with your sizes.
  if (key.startsWith('kit:')) {
    const k = kitEntries().find((e) => kitKey(e.id) === key)
    if (!k) throw new Error(`No kit item ${key}`)
    return {
      ...base,
      kind: 'asset',
      w: k.w,
      h: k.d,
      label: '',
      seats: 0,
      color: k.color,
      layer: 'furniture',
      height: k.z,
      asset: { kitId: k.id, name: k.name, shape: k.shape, icon: k.icon, ...(k.group === 'Tables' ? { table: true } : {}) },
    }
  }
  const tp = TENT_PRESETS_BY_KEY[key]
  if (tp) {
    const [, type, w, h] = tp
    return { ...base, kind: 'tent', w, h, label: '', seats: 0, layer: 'structure', tent: tentSpec(type, w) }
  }
  const a = ASSETS_BY_KEY[key]
  if (a)
    return {
      ...base,
      kind: 'asset',
      w: a.w,
      h: a.d,
      label: a.key === 'table-sweetheart' ? 'Sweetheart table' : a.seats ? `Table ${tableCount() + 1}` : '',
      seats: a.seats ?? 0,
      ...(a.sides ? { sides: a.sides } : {}),
      color: a.color,
      layer: a.group === 'Barriers & structure' ? 'structure' : a.group === 'Décor' ? 'decor' : 'furniture',
      height: a.z,
      asset: { key: a.key, name: a.name, shape: a.shape, icon: a.icon },
    }
  const f = FURNITURE_BY_KEY[key]
  return {
    ...base,
    kind: f.kind,
    w: f.w,
    h: f.h,
    label:
      f.kind === 'round-table' || (f.kind === 'banquet-table' && key !== 'head-table' && !f.joinable)
        ? `Table ${tableCount() + 1}`
        : f.key === 'head-table'
          ? 'Head table'
          : f.kind === 'label'
            ? 'Label'
            : f.kind === 'stage'
              ? f.name.split(' · ')[0] // "Band stage · 12 decks" → "Band stage"
              : '',
    seats: f.seats,
    rows: f.rows,
    cols: f.cols,
    color: f.color,
    layer: f.layer,
    ...(f.joinable ? { joinable: true } : {}),
    ...(f.decks ? { decks: { ...f.decks }, height: f.height } : {}),
  }
}

/** Add another trestle on the end of a run, butted flush. */
export const extendRun = (id: string) => {
  const items = doc().layout.items
  const run = runOf(items, id)
  const at = nextInRun(run)
  const last = run[run.length - 1]
  if (!at || !last) return
  const t: LayoutItem = { ...structuredClone(last), id: uid('i'), x: at.x, y: at.y, label: '', joined: undefined, locked: false }
  update((d) => void d.layout.items.push(t), `extend-${id}`)
  useLayoutView.getState().select([t.id])
}

/** Add at a point, or at the centre of the current view. */
export const addFurniture = (key: string, at?: { x: number; y: number }) => {
  const p = at ?? viewCenter()
  const item = makeItem(key, p.x, p.y)
  update((d) => void d.layout.items.push(item))
  useLayoutView.getState().select([item.id])
  return item
}

export const deleteItems = (ids: string[]) => {
  if (!ids.length) return
  const set = new Set(ids)
  update((d) => {
    d.layout.items = d.layout.items.filter((i) => !set.has(i.id))
    for (const g of d.guests) if (g.seat && set.has(g.seat.itemId)) delete g.seat
  })
  useLayoutView.getState().select([])
}

let clipboard: LayoutItem[] = []

export const copyItems = (ids: string[]) => {
  clipboard = doc().layout.items.filter((i) => ids.includes(i.id))
}

export const pasteItems = (offset = 1) => {
  if (!clipboard.length) return
  const copies = clipboard.map((i) => ({ ...i, id: uid('i'), x: i.x + offset, y: i.y + offset }))
  let n = tableCount()
  for (const c of copies) if (/^Table \d+/.test(c.label)) c.label = `Table ${++n}`
  update((d) => void d.layout.items.push(...copies))
  useLayoutView.getState().select(copies.map((c) => c.id))
  clipboard = copies
}

export const duplicateItems = (ids: string[]) => {
  copyItems(ids)
  pasteItems()
}

export const nudge = (ids: string[], dx: number, dy: number) =>
  update((d) => {
    for (const i of d.layout.items) if (ids.includes(i.id) && !i.locked) (i.x += dx), (i.y += dy)
  }, 'nudge')

export const rotateBy = (ids: string[], deg: number) =>
  update((d) => {
    for (const i of d.layout.items) if (ids.includes(i.id) && !i.locked) i.rotation = (((i.rotation + deg) % 360) + 360) % 360
  }, 'rotate')

type Align = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom'

export const align = (ids: string[], how: Align) => {
  const items = doc().layout.items.filter((i) => ids.includes(i.id))
  if (items.length < 2) return
  const boxes = new Map(items.map((i) => [i.id, bbox(footprint(i))]))
  const all = bbox(items.flatMap((i) => footprint(i)))
  update((d) => {
    for (const i of d.layout.items) {
      const b = boxes.get(i.id)
      if (!b || i.locked) continue
      if (how === 'left') i.x += all.minX - b.minX
      if (how === 'right') i.x += all.maxX - b.maxX
      if (how === 'hcenter') i.x += (all.minX + all.maxX) / 2 - (b.minX + b.maxX) / 2
      if (how === 'top') i.y += all.minY - b.minY
      if (how === 'bottom') i.y += all.maxY - b.maxY
      if (how === 'vcenter') i.y += (all.minY + all.maxY) / 2 - (b.minY + b.maxY) / 2
    }
  })
}

export const distribute = (ids: string[], axis: 'x' | 'y') => {
  const items = doc().layout.items.filter((i) => ids.includes(i.id)).sort((a, b) => a[axis] - b[axis])
  if (items.length < 3) return
  const first = items[0][axis]
  const step = (items[items.length - 1][axis] - first) / (items.length - 1)
  const pos = new Map(items.map((i, k) => [i.id, first + step * k]))
  update((d) => {
    for (const i of d.layout.items) if (pos.has(i.id)) i[axis] = pos.get(i.id)!
  })
}

/** Seats needed vs seats placed; used to offer "add tables for the rest". */
export const addTablesForShortfall = () => {
  const d = doc()
  const capacity = d.layout.items.filter(isSeating).reduce((s, i) => s + seatsLocal(i).length, 0)
  const short = d.guestCount - capacity
  if (short <= 0) return 0
  // More of whichever table this event uses.
  const key = d.layout.tableKey ?? 'round-66'
  const one = makeItem(key, 0, 0)
  const size = bbox(footprint(one))
  const n = Math.ceil(short / Math.max(1, seatsLocal(one).length))
  const items = d.layout.items
  const b = items.length ? bbox(items.flatMap(footprint)) : { minX: 0, maxX: 10, maxY: 0 }
  const px = Math.ceil((size.w + 1.25) * 2) / 2
  const py = Math.ceil((size.h + 1.25) * 2) / 2
  const cols = Math.max(1, Math.floor((b.maxX - b.minX) / px)) || 4
  const made: LayoutItem[] = []
  let count = tableCount()
  for (let k = 0; k < n; k++) {
    const it = makeItem(key, b.minX + px / 2 + (k % cols) * px, b.maxY + py / 2 + 0.5 + Math.floor(k / cols) * py)
    it.label = `Table ${++count}`
    made.push(it)
  }
  update((dd) => void dd.layout.items.push(...made))
  useLayoutView.getState().select(made.map((m) => m.id))
  return n
}

/** Put a marquee on the satellite site map (or update the one it's linked to), at the venue. */
export const tentToSite = (id: string) =>
  update((d) => {
    const it = d.layout.items.find((i) => i.id === id)
    if (!it?.tent) return
    const label = it.label || tentName(it.tent.type, it.w, it.h)
    const linked = it.tent.siteId ? d.site.items.find((x) => x.id === it.tent!.siteId) : undefined
    if (linked) Object.assign(linked, { w: it.w, h: it.h, rotation: it.rotation, label })
    else {
      const siteId = uid('x')
      d.site.items.push({ id: siteId, kind: 'marquee', lat: d.venue.lat, lng: d.venue.lng, w: it.w, h: it.h, rotation: it.rotation, label, color: '#f8fafc' })
      it.tent.siteId = siteId
    }
  })

/**
 * Turn each selected trestle run (or banquet table) about its own middle to square (0°) or 45° from square,
 * keeping the run joined. Square is taken from the nearest quarter turn it already sits on.
 */
export const angleRuns = (ids: string[], deg: 0 | 45) => {
  const items = doc().layout.items
  const done = new Set<string>()
  const moves = new Map<string, { x: number; y: number; rotation: number }>()
  for (const id of ids) {
    const t = items.find((i) => i.id === id)
    if (!t || t.kind !== 'banquet-table' || done.has(id)) continue
    const run = runOf(items, id)
    run.forEach((r) => done.add(r.id))
    const cx = run.reduce((s, r) => s + r.x, 0) / run.length
    const cy = run.reduce((s, r) => s + r.y, 0) / run.length
    const now = run[0].rotation
    // The square it's nearest to, measured from where it would sit unangled.
    const square = Math.round((now - (((now % 90) + 90) % 90 >= 22.5 && ((now % 90) + 90) % 90 < 67.5 ? 45 : 0)) / 90) * 90
    const delta = square + deg - now
    if (Math.abs(delta) < 0.01) continue
    for (const r of run) {
      const p = rotateBy2d({ x: r.x - cx, y: r.y - cy }, delta)
      moves.set(r.id, { x: cx + p.x, y: cy + p.y, rotation: (((r.rotation + delta) % 360) + 360) % 360 })
    }
  }
  if (moves.size)
    update((d) => {
      for (const i of d.layout.items) {
        const m = moves.get(i.id)
        if (m) Object.assign(i, m)
      }
    })
  return moves.size
}

/* ---------- Chairs ---------- */

const find = (d: Draft<EventDoc>, id: string) => d.layout.items.find((i) => i.id === id)

/** Guests past the last chair move to a free one at the same table, or lose their seat if there isn't one. */
export const fitGuests = (d: Draft<EventDoc>, id: string) => {
  const it = find(d, id)
  if (!it) return 0
  const n = seatsLocal(it).length
  const here = d.guests.filter((g) => g.seat?.itemId === id)
  const taken = new Set(here.map((g) => g.seat!.index))
  let lost = 0
  for (const g of here) {
    if (g.seat!.index < n) continue
    let free = 0
    while (taken.has(free)) free++
    if (free < n) (taken.add(free), (g.seat = { itemId: id, index: free }))
    else (delete g.seat, lost++)
  }
  return lost
}

const r2 = (v: number) => Math.round(v * 100) / 100

/** Switch a table from automatic spacing to chairs you can move one at a time. */
const freeChairs = (it: Draft<LayoutItem>) => {
  it.chairs = seatsLocal(it as LayoutItem).map((c) => ({ ...c, x: r2(c.x), y: r2(c.y) }))
  it.chairsFor = [it.w, it.h]
  return it.chairs
}

/** Set how many chairs a table has. Returns how many guests lost their seat, and whether it was already full. */
export const setSeats = (id: string, n: number) => {
  let lost = 0
  let full = false
  const sitting = () => doc().guests.filter((g) => g.seat?.itemId === id).length
  const before = sitting()
  update((d) => {
    const it = find(d, id)
    if (!it) return
    const want = Math.max(0, Math.min(40, n))
    if (it.chairs) {
      const chairs = freeChairs(it)
      while (chairs.length < want) chairs.push(gapFor(it as LayoutItem))
      // Empty chairs go first.
      const taken = new Set(d.guests.filter((g) => g.seat?.itemId === id).map((g) => g.seat!.index))
      while (chairs.length > want) {
        let k = chairs.length - 1
        while (k > 0 && taken.has(k)) k--
        dropChair(d, id, taken.has(k) ? chairs.length - 1 : k)
        taken.clear()
        for (const g of d.guests) if (g.seat?.itemId === id) taken.add(g.seat.index)
      }
      it.seats = chairs.length
    } else {
      it.seats = want
      // Spaced evenly, only so many fit; don't count chairs that aren't there.
      const fits = seatsLocal({ ...(it as LayoutItem), joined: undefined }).length
      if (fits < want) (it.seats = fits), (full = true)
    }
    fitGuests(d, id)
  }, `seats-${id}`)
  lost = before - sitting()
  return { lost, full }
}

/** Somewhere sensible for one more chair: the roomiest spot round the table. */
const gapFor = (it: LayoutItem): Pt => {
  const now = seatsLocal(it)
  const spots = seatsLocal({ ...it, chairs: undefined, sides: undefined, joined: undefined, seats: Math.max(8, now.length * 3) })
  const room = (p: Pt) => Math.min(9, ...now.map((c) => Math.hypot(c.x - p.x, c.y - p.y)))
  const best = spots.reduce((a, b) => (room(b) > room(a) + 0.01 ? b : a), spots[0] ?? { x: 0, y: -it.h / 2 - 0.3 })
  return { x: r2(best.x), y: r2(best.y) }
}

const dropChair = (d: Draft<EventDoc>, id: string, index: number) => {
  const it = find(d, id)
  if (!it?.chairs) return
  it.chairs.splice(index, 1)
  it.seats = it.chairs.length
  for (const g of d.guests) {
    if (g.seat?.itemId !== id) continue
    if (g.seat.index === index) delete g.seat
    else if (g.seat.index > index) g.seat.index--
  }
}

export const removeChair = (id: string, index: number) => {
  const who = doc().guests.find((g) => g.seat?.itemId === id && g.seat.index === index)
  update((d) => {
    const it = find(d, id)
    if (!it) return
    freeChairs(it)
    dropChair(d, id, index)
  })
  useLayoutView.getState().set({ chairSel: null })
  if (who) toast(`${who.name} needs a new seat`)
}

export const addChair = (id: string) => {
  let at = -1
  update((d) => {
    const it = find(d, id)
    if (!it) return
    const chairs = freeChairs(it)
    if (chairs.length >= 40) return
    chairs.push(gapFor(it as LayoutItem))
    it.seats = chairs.length
    at = chairs.length - 1
  })
  if (at >= 0) useLayoutView.getState().set({ chairSel: at })
}

/** Put one chair at a spot on the plan (world metres). */
export const moveChair = (id: string, index: number, to: Pt, key: string) =>
  update((d) => {
    const it = find(d, id)
    if (!it) return
    const chairs = it.chairs && it.chairsFor?.[0] === it.w && it.chairsFor[1] === it.h ? it.chairs : freeChairs(it)
    const p = toLocal(it, to)
    if (chairs[index]) Object.assign(chairs[index], { x: r2(p.x), y: r2(p.y) })
  }, key)

/** Turn one chair; undefined faces it back at the table. */
export const turnChair = (id: string, index: number, deg: number | undefined) =>
  update((d) => {
    const it = find(d, id)
    const c = it && freeChairs(it)[index]
    if (!c) return
    if (deg == null) delete c.a
    else c.a = ((deg % 360) + 360) % 360
  }, `chair-a-${id}-${index}`)

/** Back to evenly spaced chairs, keeping the number. */
export const resetChairs = (id: string) => {
  update((d) => {
    const it = find(d, id)
    if (!it) return
    it.seats = seatsLocal(it as LayoutItem).length
    delete it.chairs
    delete it.chairsFor
    fitGuests(d, id)
  })
  useLayoutView.getState().set({ chairSel: null })
}

/** Which chair is under a point, if any. */
export const chairAt = (it: LayoutItem, p: Pt, reach = CHAIR * 0.75) => {
  const l = toLocal(it, p)
  let best = -1
  let near = reach
  seatsLocal(it).forEach((c, i) => {
    const gap = Math.hypot(c.x - l.x, c.y - l.y)
    if (gap < near) (near = gap), (best = i)
  })
  return best
}
