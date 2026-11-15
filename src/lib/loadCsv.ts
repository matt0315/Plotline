import type { EventDoc } from '../types/event'
import { loadList } from './derived'
import { kitRows } from './kit'
import { download, slug } from './share'
import { track } from './track'

const esc = (v: string | number) => {
  const s = String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** The load list as a spreadsheet: everything on the floor plan and site map, with your stock and prices when your kit has them. */
export const loadCsv = (d: EventDoc) => {
  const rows = kitRows(d)
  const keys = new Set(rows.map((r) => r.label))
  // Site-map assets, fencing, barriers and cable aren't in your kit; they follow the floor-plan lines.
  const rest = loadList(d).filter(([k]) => !keys.has(k))
  const lines: (string | number)[][] = [
    ['Item', 'From', 'Quantity', 'You own', 'Short by', `Price each (${d.currency})`, `Cost (${d.currency})`],
    ...rows.map((r) => [r.label, 'Floor plan', r.qty, r.owned ?? '', r.owned != null ? r.short : '', r.unit ?? '', r.cost || '']),
    ...rest.map(([k, n]) => [k.replace(/ \(site\)$/, ''), 'Site map', n, '', '', '', '']),
  ]
  return lines.map((l) => l.map(esc).join(',')).join('\r\n')
}

export const exportLoadCsv = (d: EventDoc) => {
  track('export_csv')
  // The BOM makes Excel read accents and symbols correctly.
  download(new Blob(['﻿', loadCsv(d)], { type: 'text/csv;charset=utf-8' }), `${slug(d.name)}-load-list.csv`)
}
