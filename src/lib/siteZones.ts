// What a zone on the site map is for, and how many people, pitches or cars it holds.
import type { EventDoc, SiteItem, Zone, ZoneUse } from '../types/event'
import { areaM2, offsetLatLng, rotate } from './geometry'

/**
 * Square metres each, by use — common planning figures, gross (allowing for aisles and access).
 * A guide only: your licence, local code and a crowd safety plan set the real numbers.
 */
export const ZONE_USES: Record<ZoneUse, { label: string; each: number; unit: string; units: string; people: boolean; hint: string }> = {
  crowd: { label: 'Standing crowd', each: 0.5, unit: 'person', units: 'people', people: true, hint: '0.5 m² each is a full concert crowd; use 1 m² for room to move.' },
  seated: { label: 'Seated rows', each: 0.75, unit: 'seat', units: 'seats', people: true, hint: 'Rows of chairs with aisles.' },
  picnic: { label: 'Picnic & relaxed', each: 2, unit: 'person', units: 'people', people: true, hint: 'Rugs, deck chairs and space between groups.' },
  queue: { label: 'Queue', each: 0.65, unit: 'person', units: 'people', people: true, hint: 'A waiting line at a gate, bar or toilets.' },
  camping: { label: 'Camping', each: 50, unit: 'pitch', units: 'pitches', people: false, hint: '50 m² a pitch allows for a tent, a car and fire lanes. Use 25 m² for tents only.' },
  parking: { label: 'Parking', each: 25, unit: 'car', units: 'cars', people: false, hint: '25 m² a car includes the aisles.' },
}

export const zoneCapacity = (z: Zone) => {
  const area = areaM2(z.points)
  if (!z.use) return { area, use: null, each: 0, count: 0, unit: '', units: '' }
  const u = ZONE_USES[z.use]
  const each = z.each && z.each > 0 ? z.each : u.each
  return { area, use: u, each, count: Math.floor(area / each), unit: u.unit, units: u.units }
}

/** "1,200 people" */
export const zoneCount = (z: Zone) => {
  const c = zoneCapacity(z)
  return c.use ? `${c.count.toLocaleString()} ${c.count === 1 ? c.unit : c.units}` : ''
}

/** How many people the site's crowd, seated, picnic and queue zones hold together. 0 when none are set. */
export const siteCapacity = (d: EventDoc) =>
  d.site.zones.reduce((s, z) => {
    const c = zoneCapacity(z)
    return s + (c.use?.people && z.use !== 'queue' ? c.count : 0)
  }, 0)

/** "Bar 2" → ["Bar", 2]; "Bar" → ["Bar", 1] */
const numbered = (label: string): [string, number] => {
  const m = /^(.*?)[\s#]*(\d+)$/.exec(label.trim())
  return m && m[1] ? [m[1].trim(), parseInt(m[2])] : [label.trim(), 1]
}

/** Copies of an item in a straight row along its width, a set gap apart — a row of stalls, toilets or food trucks. */
export const rowOf = (it: SiteItem, count: number, gap: number, newId: () => string): SiteItem[] => {
  const [base, start] = numbered(it.label)
  const step = it.w + Math.max(0, gap)
  const out: SiteItem[] = []
  for (let i = 1; i < count; i++) {
    const o = rotate({ x: step * i, y: 0 }, it.rotation)
    const [lat, lng] = offsetLatLng(it.lat, it.lng, o.x, o.y)
    out.push({ ...it, id: newId(), lat, lng, label: `${base} ${start + i}`, supplierId: undefined })
  }
  return out
}

/** The label a row's first item takes, so the row reads 1, 2, 3… */
export const rowFirstLabel = (label: string) => {
  const [base, start] = numbered(label)
  return `${base} ${start}`
}

/** Metres covered by one screen pixel at a zoom level — for drawing things a steady size on screen. */
export const metresPerPx = (lat: number, zoom: number) => (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom

/** The three corners of an arrowhead at the end of a path. `want` is its length in metres; it never outgrows the arrow. */
export const arrowHead = (points: [number, number][], want = 6): [number, number][] | null => {
  if (points.length < 2) return null
  const [la, ln] = points[points.length - 1]
  const [pa, pn] = points[points.length - 2]
  // Work in local metres around the tip. y grows southwards, as in offsetLatLng.
  const k = Math.cos((la * Math.PI) / 180)
  const dx = (ln - pn) * k
  const dy = -(la - pa)
  const len = Math.hypot(dx, dy)
  if (!len) return null
  const ux = dx / len
  const uy = dy / len
  const total = points.slice(1).reduce((s, p, i) => s + Math.hypot((p[1] - points[i][1]) * k, p[0] - points[i][0]) * 111_320, 0)
  const size = Math.min(want, total * 0.5)
  const back = { x: -ux * size, y: -uy * size }
  const side = { x: -uy * size * 0.5, y: ux * size * 0.5 }
  return [[la, ln], offsetLatLng(la, ln, back.x + side.x, back.y + side.y), offsetLatLng(la, ln, back.x - side.x, back.y - side.y)]
}
