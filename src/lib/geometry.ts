import type { LayoutItem, PlacedChair } from '../types/event'

export type Pt = { x: number; y: number }

export const CHAIR = 0.45 // chair footprint, metres
export const CHAIR_GAP = 0.08 // chair edge to table edge
export const WALKWAY_MIN = 0.915 // 36in accessible route
export const EXIT_CLEAR = 1.2

const rad = (deg: number) => (deg * Math.PI) / 180

export const rotate = (p: Pt, deg: number): Pt => {
  const c = Math.cos(rad(deg))
  const s = Math.sin(rad(deg))
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }
}

export const toWorld = (item: Pick<LayoutItem, 'x' | 'y' | 'rotation'>, p: Pt): Pt => {
  const r = rotate(p, item.rotation)
  return { x: item.x + r.x, y: item.y + r.y }
}

export const toLocal = (item: Pick<LayoutItem, 'x' | 'y' | 'rotation'>, p: Pt): Pt =>
  rotate({ x: p.x - item.x, y: p.y - item.y }, -item.rotation)

export const snap = (v: number, step: number) => Math.round(v / step) * step

export const isRound = (item: Pick<LayoutItem, 'kind'>) =>
  item.kind === 'round-table' || item.kind === 'cocktail-table' || item.kind === 'pillar' || item.kind === 'plant'

/** Library and kit tables (square, oval, half-moon, serpentine…), which take chairs like the built-in ones. */
const isAssetTable = (item: Pick<LayoutItem, 'kind' | 'asset'>) => item.kind === 'asset' && (!!item.asset?.table || !!item.asset?.key?.startsWith('table-'))

/** A table you can put chairs round. */
export const isTable = (item: Pick<LayoutItem, 'kind' | 'asset'>) => item.kind === 'round-table' || item.kind === 'banquet-table' || isAssetTable(item)

export const isSeating = (item: Pick<LayoutItem, 'kind' | 'seats' | 'asset'>) =>
  item.kind === 'round-table' || item.kind === 'banquet-table' || item.kind === 'chair' || item.kind === 'chair-block' || (isAssetTable(item) && item.seats > 0)

/** A table standing straight-sided, so chairs line up along its edges. */
export const isStraight = (item: Pick<LayoutItem, 'kind' | 'asset'>) => item.kind === 'banquet-table' || (isAssetTable(item) && item.asset!.shape === 'rect')

const OFF = CHAIR_GAP + CHAIR / 2

/** A serpentine: the quarter ring that fills a w × h box, bowed towards −y. Radii and the height of its centre. */
export const serpentine = (w: number, h: number) => {
  const R = w / Math.SQRT2
  const r = Math.max(R * 0.1, Math.min(R * 0.9, (R - h) / Math.SQRT1_2))
  return { R, r, cy: R - h / 2 }
}

/** n points evenly spaced along a curve by distance, not by parameter. */
const spread = (at: (t: number) => Pt, n: number, closed: boolean): Pt[] => {
  if (n <= 0) return []
  const N = 240
  const pts = Array.from({ length: N + 1 }, (_, i) => at(i / N))
  const len = [0]
  for (let i = 1; i <= N; i++) len.push(len[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y))
  return Array.from({ length: n }, (_, k) => {
    const want = (len[N] * (closed ? k : k + 0.5)) / n
    let i = 1
    while (i < N && len[i] < want) i++
    const f = (want - len[i - 1]) / (len[i] - len[i - 1] || 1)
    return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f }
  })
}

const arcAt = (r: number, cy: number) => (t: number): Pt => {
  const a = rad(-135 + 90 * t)
  return { x: Math.cos(a) * r, y: cy + Math.sin(a) * r }
}

/** Chairs round a library table, by its shape. */
const shapedSeats = (item: LayoutItem, n: number): Pt[] => {
  const { w, h } = item
  switch (item.asset?.shape) {
    case 'round':
      return spread((t) => ({ x: Math.sin(t * Math.PI * 2) * (w / 2 + OFF), y: -Math.cos(t * Math.PI * 2) * (h / 2 + OFF) }), n, true)
    case 'half':
      // Round the curve, leaving the flat edge open.
      return spread((t) => ({ x: -Math.cos(t * Math.PI) * (w / 2 + OFF), y: -h / 2 + Math.sin(t * Math.PI) * (h + OFF) }), n, false)
    case 'curve': {
      const { R, r, cy } = serpentine(w, h)
      const outer = Math.min(n, Math.max(1, Math.floor(((R + OFF) * Math.PI) / 2 / 0.6)))
      return [...spread(arcAt(R + OFF, cy), outer, false), ...spread(arcAt(Math.max(0.1, r - OFF), cy), n - outer, false)]
    }
    default: {
      if (item.sides === 'one' || Math.max(w, h) / Math.min(w, h) > 1.3) return seatsLocal({ ...item, kind: 'banquet-table', asset: undefined })
      // Square: share them round the four sides, starting with the top.
      const per = [0, 1, 2, 3].map((s) => Math.floor(n / 4) + ((n % 4) > [0, 2, 1, 3][s] ? 1 : 0))
      return per.flatMap((k, s) =>
        Array.from({ length: k }, (_, i) => {
          const along = s % 2 ? h : w
          const t = -along / 2 + (along / k) * (i + 0.5)
          const out = (s % 2 ? w : h) / 2 + OFF
          return s === 0 ? { x: t, y: -out } : s === 1 ? { x: out, y: t } : s === 2 ? { x: -t, y: out } : { x: -out, y: -t }
        }),
      )
    }
  }
}

/** Hand-placed chairs, kept the same distance from the edge if the table has been resized since. */
const placedChairs = (item: LayoutItem): PlacedChair[] => {
  const [w0, h0] = item.chairsFor ?? [item.w, item.h]
  if (Math.abs(w0 - item.w) < 0.001 && Math.abs(h0 - item.h) < 0.001) return item.chairs!
  const move = (v: number, from: number, to: number) => (Math.abs(v) >= from / 2 ? v + (Math.sign(v) * (to - from)) / 2 : (v * to) / from)
  return item.chairs!.map((c) => ({ ...c, x: move(c.x, w0, item.w), y: move(c.y, h0, item.h) }))
}

/** Which way a chair faces, in degrees in the table's frame: 0 faces +y, like a chair above the table. */
export const seatAngle = (item: LayoutItem, p: PlacedChair): number => {
  if (p.a != null) return p.a
  if (!isTable(item)) return 0
  const toDeg = (x: number, y: number) => (Math.atan2(y, x) * 180) / Math.PI + 90
  const { w, h } = item
  const shape = item.kind === 'round-table' ? 'round' : item.kind === 'banquet-table' ? 'rect' : item.asset?.shape
  if (shape === 'round') return toDeg(p.x / (w * w), p.y / (h * h))
  if (shape === 'half' && p.y > -h / 2) return toDeg(p.x / ((w * w) / 4), (p.y + h / 2) / (h * h))
  if (shape === 'curve') {
    const { R, r, cy } = serpentine(w, h)
    const outside = Math.hypot(p.x, p.y - cy) > (R + r) / 2
    return toDeg(p.x, p.y - cy) + (outside ? 0 : 180)
  }
  // Whichever side it's furthest out from.
  return Math.abs(p.y) - h / 2 >= Math.abs(p.x) - w / 2 ? (p.y < 0 ? 0 : 180) : p.x < 0 ? -90 : 90
}

/** Seat positions in the item's local frame (centre origin, unrotated). */
export const seatsLocal = (item: LayoutItem): PlacedChair[] => {
  if (item.chairs) return placedChairs(item)
  const n = Math.max(0, Math.floor(item.seats))
  if (!n) return []
  switch (item.kind) {
    case 'round-table': {
      const r = item.w / 2 + CHAIR_GAP + CHAIR / 2
      return Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2
        return { x: Math.cos(a) * r, y: Math.sin(a) * r }
      })
    }
    case 'banquet-table': {
      // Chairs along both long sides, extras at the ends.
      const long = item.w >= item.h
      const L = long ? item.w : item.h
      const off = (long ? item.h : item.w) / 2 + CHAIR_GAP + CHAIR / 2
      if (item.sides === 'one')
        return Array.from({ length: n }, (_, i) => {
          const t = -L / 2 + (L / n) * (i + 0.5)
          return long ? { x: t, y: -off } : { x: -off, y: t }
        })
      const perSide = Math.max(1, Math.min(Math.ceil(n / 2), Math.floor(L / 0.6)))
      const pts: Pt[] = []
      for (let side = 0; side < 2 && pts.length < n; side++) {
        for (let i = 0; i < perSide && pts.length < n; i++) {
          const t = -L / 2 + (L / perSide) * (i + 0.5)
          const d = side === 0 ? -off : off
          pts.push(long ? { x: t, y: d } : { x: d, y: t })
        }
      }
      const endOff = L / 2 + CHAIR_GAP + CHAIR / 2
      for (let e = 0; pts.length < n && e < 2; e++) {
        // A trestle butted against another has no room for an end chair there.
        if (item.joined?.[e]) continue
        const d = e === 0 ? -endOff : endOff
        pts.push(long ? { x: d, y: 0 } : { x: 0, y: d })
      }
      return pts
    }
    case 'asset':
      return isAssetTable(item) ? shapedSeats(item, n) : []
    case 'chair':
      return [{ x: 0, y: 0 }]
    case 'chair-block': {
      const rows = Math.max(1, item.rows ?? 1)
      const cols = Math.max(1, item.cols ?? n)
      const pts: Pt[] = []
      const aisle = cols > 8 ? 1.2 : 0 // centre aisle on wide blocks
      const pitchX = (item.w - aisle) / cols
      const pitchY = item.h / rows
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols && pts.length < n; c++) {
          const extra = aisle && c >= cols / 2 ? aisle : 0
          pts.push({ x: -item.w / 2 + pitchX * (c + 0.5) + extra, y: -item.h / 2 + pitchY * (r + 0.5) })
        }
      return pts
    }
    default:
      return []
  }
}

export const seatsWorld = (item: LayoutItem): Pt[] => seatsLocal(item).map((p) => toWorld(item, p))

/** Size a chair-block from rows × cols at standard 0.5m × 0.9m pitch. */
export const chairBlockSize = (rows: number, cols: number) => ({
  w: cols * 0.5 + (cols > 8 ? 1.2 : 0),
  h: rows * 0.9,
})

/** Rectangle corners of the item body in world coordinates. */
export const corners = (item: Pick<LayoutItem, 'x' | 'y' | 'w' | 'h' | 'rotation'>, pad = 0): Pt[] => {
  const hw = item.w / 2 + pad
  const hh = item.h / 2 + pad
  return [
    { x: -hw, y: -hh },
    { x: hw, y: -hh },
    { x: hw, y: hh },
    { x: -hw, y: hh },
  ].map((p) => toWorld(item, p))
}

/** The table top itself, for shapes a rectangle or circle doesn't describe. */
export const bodyOutline = (item: LayoutItem): Pt[] => {
  const { w, h } = item
  const arc = (n: number, f: (t: number) => Pt) => Array.from({ length: n + 1 }, (_, i) => f(i / n))
  switch (item.asset?.shape) {
    case 'round':
      return arc(23, (t) => ({ x: (Math.cos((t * 23 * Math.PI * 2) / 24) * w) / 2, y: (Math.sin((t * 23 * Math.PI * 2) / 24) * h) / 2 }))
    case 'half':
      return arc(16, (t) => ({ x: (Math.cos(t * Math.PI) * w) / 2, y: -h / 2 + Math.sin(t * Math.PI) * h }))
    case 'curve': {
      const { R, r, cy } = serpentine(w, h)
      return [...arc(12, arcAt(R, cy)), ...arc(12, (t) => arcAt(r, cy)(1 - t))]
    }
    default:
      return [
        { x: -w / 2, y: -h / 2 },
        { x: w / 2, y: -h / 2 },
        { x: w / 2, y: h / 2 },
        { x: -w / 2, y: h / 2 },
      ]
  }
}

/** Smallest outward-bulging outline round a set of points. */
const hull = (pts: Pt[]): Pt[] => {
  const s = [...pts].sort((a, b) => a.x - b.x || a.y - b.y)
  const half = (list: Pt[]) => {
    const out: Pt[] = []
    for (const p of list) {
      while (out.length > 1) {
        const a = out[out.length - 2]
        const b = out[out.length - 1]
        if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 1e-9) break
        out.pop()
      }
      out.push(p)
    }
    return out.slice(0, -1)
  }
  return [...half(s), ...half([...s].reverse())]
}

/** Outline including chairs — what actually takes up floor. */
export const footprint = (item: LayoutItem): Pt[] => {
  // Anything but the standard arrangements: wrap the top and wherever its chairs are.
  if (item.chairs || item.sides || isAssetTable(item)) {
    const round = item.kind === 'round-table'
    const body = round ? bodyOutline({ ...item, asset: { name: '', shape: 'round' } }) : bodyOutline(item)
    const c = CHAIR / 2
    const chairs = seatsLocal(item).flatMap((p) => {
      const a = seatAngle(item, p)
      return [
        { x: -c, y: -c },
        { x: c, y: -c },
        { x: c, y: c },
        { x: -c, y: c },
      ].map((q) => {
        const t = rotate(q, a)
        return { x: p.x + t.x, y: p.y + t.y }
      })
    })
    return (chairs.length ? hull([...body, ...chairs]) : body).map((p) => toWorld(item, p))
  }
  if (item.kind === 'round-table' || item.kind === 'cocktail-table') {
    const r = item.w / 2 + (item.seats ? CHAIR_GAP + CHAIR : 0)
    return Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2
      return { x: item.x + Math.cos(a) * r, y: item.y + Math.sin(a) * r }
    })
  }
  if (item.kind === 'tent' && item.tent?.type === 'tipi') {
    const r = item.w / 2
    return Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2
      return { x: item.x + Math.cos(a) * r, y: item.y + Math.sin(a) * r }
    })
  }
  if (item.kind === 'banquet-table' && item.seats) {
    const long = item.w >= item.h
    const pad = CHAIR_GAP + CHAIR
    const withEnds = item.seats > 2 * Math.floor((long ? item.w : item.h) / 0.6)
    const w = item.w + (long ? (withEnds ? pad * 2 : 0) : pad * 2)
    const h = item.h + (long ? pad * 2 : withEnds ? pad * 2 : 0)
    return corners({ ...item, w, h })
  }
  return corners(item)
}

export const bbox = (pts: Pt[]) => {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity
  for (const p of pts) {
    if (p.x < minX) minX = p.x
    if (p.y < minY) minY = p.y
    if (p.x > maxX) maxX = p.x
    if (p.y > maxY) maxY = p.y
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY }
}

export const hitTest = (item: LayoutItem, p: Pt): boolean => {
  const l = toLocal(item, p)
  // Marquees grab by their walls or poles, so you can still click and box-select the furniture inside.
  if (item.kind === 'tent') {
    const band = 0.45
    if (item.tent?.type === 'tipi') return Math.abs(Math.hypot(l.x, l.y) - item.w / 2) <= band || Math.hypot(l.x, l.y) < 0.4
    const inside = Math.abs(l.x) <= item.w / 2 + band && Math.abs(l.y) <= item.h / 2 + band
    const deep = Math.abs(l.x) < item.w / 2 - band && Math.abs(l.y) < item.h / 2 - band
    return inside && (!deep || tentPoles(item).some((q) => Math.hypot(q.x - l.x, q.y - l.y) < 0.35))
  }
  if (isRound(item)) return Math.hypot(l.x, l.y) <= item.w / 2 + 0.05
  const pad = item.kind === 'wall' ? 0.15 : 0.02
  return Math.abs(l.x) <= item.w / 2 + pad && Math.abs(l.y) <= item.h / 2 + pad
}

const segDist = (p: Pt, a: Pt, b: Pt) => {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = dx * dx + dy * dy
  const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

export const pointInPoly = (p: Pt, poly: Pt[]) => {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c
  }
  return c
}

/** Shortest gap between two polygons; 0 if they touch or overlap. */
export const polyGap = (A: Pt[], B: Pt[]): number => {
  if (A.some((p) => pointInPoly(p, B)) || B.some((p) => pointInPoly(p, A))) return 0
  let d = Infinity
  for (let i = 0; i < A.length; i++) {
    const a1 = A[i]
    const a2 = A[(i + 1) % A.length]
    for (let j = 0; j < B.length; j++) {
      const b1 = B[j]
      const b2 = B[(j + 1) % B.length]
      d = Math.min(d, segDist(a1, b1, b2), segDist(a2, b1, b2), segDist(b1, a1, a2), segDist(b2, a1, a2))
    }
  }
  return d
}

export type Clash = { a: string; b: string; gap: number; kind: 'walkway' | 'exit' | 'overlap' | 'pole' }

/** Two trestles in a run touch end to end by design — that's not an overlap. */
const buttedTrestles = (A: LayoutItem, B: LayoutItem) => {
  // Serpentines are made to be run together into curves and circles.
  if (A.asset?.shape === 'curve' && B.asset?.shape === 'curve' && Math.hypot(A.x - B.x, A.y - B.y) > Math.min(A.w, B.w) * 0.4) return true
  if (!A.joinable || !B.joinable) return false
  // Same long-axis direction (either way round), centres in line along it, half of each length apart.
  const axis = (i: LayoutItem) => i.rotation + (i.w >= i.h ? 0 : 90)
  const turn = Math.abs((((axis(A) - axis(B)) % 180) + 180) % 180)
  if (Math.min(turn, 180 - turn) > 1) return false
  const a = rotate({ x: 1, y: 0 }, axis(A))
  const dx = B.x - A.x
  const dy = B.y - A.y
  const along = dx * a.x + dy * a.y
  const across = -dx * a.y + dy * a.x
  return Math.abs(across) < 0.05 && Math.abs(Math.abs(along) - (Math.max(A.w, A.h) + Math.max(B.w, B.h)) / 2) < 0.05
}

// Things you stand or place furniture on — a table on a stage isn't a clash.
const FLOOR_KINDS = new Set(['wall', 'label', 'door', 'dancefloor', 'pillar', 'stage', 'tent'])

/**
 * Walkway and exit checks. Furniture closer than an accessible walkway
 * width is flagged; anything inside an exit's clear zone is flagged.
 */
export const clearanceIssues = (items: LayoutItem[]): Clash[] => {
  const out: Clash[] = []
  const solids = items.filter((i) => !FLOOR_KINDS.has(i.kind) && i.kind !== 'exit' && i.kind !== 'chair')
  const polys = new Map(solids.map((i) => [i.id, footprint(i)]))
  for (let i = 0; i < solids.length; i++) {
    for (let j = i + 1; j < solids.length; j++) {
      const A = solids[i]
      const B = solids[j]
      // Cheap reject before the polygon test.
      if (Math.hypot(A.x - B.x, A.y - B.y) > Math.max(A.w, A.h) + Math.max(B.w, B.h) + 3) continue
      if (buttedTrestles(A, B)) continue
      const gap = polyGap(polys.get(A.id)!, polys.get(B.id)!)
      if (gap === 0) out.push({ a: A.id, b: B.id, gap, kind: 'overlap' })
      else if (gap < WALKWAY_MIN && isSeating(A) && isSeating(B)) out.push({ a: A.id, b: B.id, gap, kind: 'walkway' })
    }
  }
  // Platforms don't clash with furniture, but they can still block a fire exit.
  const blockers = [...solids, ...items.filter((i) => i.kind === 'stage')]
  for (const exit of items.filter((i) => i.kind === 'exit')) {
    const zone = corners({ ...exit, h: exit.h + EXIT_CLEAR * 2 })
    for (const s of blockers) {
      if (polyGap(zone, polys.get(s.id) ?? footprint(s)) === 0) out.push({ a: exit.id, b: s.id, gap: 0, kind: 'exit' })
    }
  }
  // Tent poles are solid: anything standing on one (chairs included) is flagged.
  for (const tent of items.filter((i) => i.kind === 'tent')) {
    const poles = tentPoles(tent).map((q) => toWorld(tent, q))
    for (const s of [...solids, ...items.filter((i) => i.kind === 'stage')]) {
      const poly = polys.get(s.id) ?? footprint(s)
      if (Math.hypot(s.x - tent.x, s.y - tent.y) > Math.max(tent.w, tent.h) + Math.max(s.w, s.h)) continue
      if (poles.some((q) => pointInPoly(q, poly) || polyGap([q], poly) < POLE_R)) out.push({ a: s.id, b: tent.id, gap: 0, kind: 'pole' })
    }
  }
  return out
}

/* ---------- Marquees ---------- */

export const POLE_R = 0.08

/** n+1 evenly spaced values from a to b, about `step` apart. */
const spaced = (a: number, b: number, step: number) => {
  const n = Math.max(1, Math.round(Math.abs(b - a) / step))
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n)
}

/** Pole and leg positions in a tent's own frame (x across the span, y along the bays). */
export const tentPoles = (item: Pick<LayoutItem, 'w' | 'h' | 'tent'>): Pt[] => {
  const t = item.tent
  if (!t) return []
  const { w, h } = item
  const hw = w / 2
  const hh = h / 2
  const pts: Pt[] = []
  const perimeter = (step: number) => {
    for (const y of spaced(-hh, hh, step)) pts.push({ x: -hw, y }, { x: hw, y })
    for (const x of spaced(-hw, hw, step).slice(1, -1)) pts.push({ x, y: -hh }, { x, y: hh })
  }
  switch (t.type) {
    case 'frame':
    case 'clearspan': {
      for (const y of spaced(-hh, hh, t.bay || 3)) pts.push({ x: -hw, y }, { x: hw, y })
      // Gable-end uprights on wider spans.
      if (t.type === 'clearspan' || w > 6) for (const x of spaced(-hw, hw, t.type === 'clearspan' ? 5 : 3).slice(1, -1)) pts.push({ x, y: -hh }, { x, y: hh })
      break
    }
    case 'pole': {
      perimeter(3)
      const n = Math.max(1, Math.round(h / (t.bay || 4.5)))
      for (let k = 1; k < n; k++) pts.push({ x: 0, y: -hh + (h * k) / n })
      break
    }
    case 'sailcloth': {
      // Straight sides between the rounded ends, poles round the ends, peak poles down the middle.
      const r = hw
      const straight = Math.max(0, hh - r)
      for (const y of spaced(-straight, straight, 3)) pts.push({ x: -hw, y }, { x: hw, y })
      for (const sgn of [-1, 1])
        for (let k = 1; k < 4; k++) {
          const a = (k / 4) * Math.PI
          pts.push({ x: -Math.cos(a) * r, y: sgn * (straight + Math.sin(a) * r) })
        }
      const peaks = Math.max(2, Math.round(h / 7))
      for (const y of spaced(-straight - r * 0.45, straight + r * 0.45, (2 * straight + r * 0.9) / (peaks - 1))) pts.push({ x: 0, y })
      break
    }
    case 'stretch': {
      perimeter(4)
      if (h >= 12) pts.push({ x: 0, y: -h / 4 }, { x: 0, y: h / 4 })
      else pts.push({ x: 0, y: 0 })
      break
    }
    case 'tipi': {
      pts.push({ x: 0, y: 0 })
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2
        pts.push({ x: Math.cos(a) * hw * 0.92, y: Math.sin(a) * hw * 0.92 })
      }
      break
    }
  }
  return pts
}

/** Wall run, metres, less doorways — for sidewall hire. */
export const tentWallLength = (item: Pick<LayoutItem, 'w' | 'h' | 'tent'>) => {
  const t = item.tent
  if (!t || t.walls === 'open') return 0
  const perim = t.type === 'tipi' ? Math.PI * item.w : t.type === 'sailcloth' ? 2 * Math.max(0, item.h - item.w) + Math.PI * item.w : 2 * (item.w + item.h)
  return Math.max(0, perim - t.doors.reduce((s, d) => s + d.w, 0))
}

/* ---------- Geo helpers for the site map ---------- */

const R = 6378137

export const offsetLatLng = (lat: number, lng: number, dx: number, dy: number): [number, number] => [
  lat - (dy / R) * (180 / Math.PI),
  lng + (dx / (R * Math.cos((lat * Math.PI) / 180))) * (180 / Math.PI),
]

/** Corners of a real-size rotated rectangle centred on lat/lng. y grows southwards. */
export const rectLatLngs = (lat: number, lng: number, w: number, h: number, rotation: number): [number, number][] =>
  [
    { x: -w / 2, y: -h / 2 },
    { x: w / 2, y: -h / 2 },
    { x: w / 2, y: h / 2 },
    { x: -w / 2, y: h / 2 },
  ].map((p) => {
    const r = rotate(p, rotation)
    return offsetLatLng(lat, lng, r.x, r.y)
  })

export const distanceM = (a: [number, number], b: [number, number]): number => {
  const toR = Math.PI / 180
  const dLat = (b[0] - a[0]) * toR
  const dLng = (b[1] - a[1]) * toR
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * toR) * Math.cos(b[0] * toR) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export const pathLengthM = (pts: [number, number][]) =>
  pts.slice(1).reduce((s, p, i) => s + distanceM(pts[i], p), 0)

/** Planar polygon area — accurate at event-site scale. */
export const areaM2 = (pts: [number, number][]): number => {
  if (pts.length < 3) return 0
  const lat0 = pts[0][0]
  const k = Math.cos((lat0 * Math.PI) / 180)
  const xy = pts.map(([la, ln]) => ({ x: ((ln * Math.PI) / 180) * R * k, y: ((la * Math.PI) / 180) * R }))
  let s = 0
  for (let i = 0; i < xy.length; i++) {
    const a = xy[i]
    const b = xy[(i + 1) % xy.length]
    s += a.x * b.y - b.x * a.y
  }
  return Math.abs(s / 2)
}

export const fmtM = (m: number) => (m >= 100 ? `${Math.round(m)} m` : `${m.toFixed(m < 10 ? 2 : 1)} m`)
export const fmtFt = (m: number) => `${(m * 3.28084).toFixed(m < 3 ? 1 : 0)} ft`
export const fmtArea = (m2: number) =>
  `${Math.round(m2).toLocaleString()} m² · ${Math.round(m2 * 10.7639).toLocaleString()} ft²`
