import type { Guest, Rsvp } from '../../types/event'
import { uid } from '../../lib/id'

/** Reading a guest list from a spreadsheet or a paste. No store access, so it can be checked on its own. */

export const newGuest = (over: Partial<Guest> = {}): Guest => ({
  id: uid('g'),
  name: '',
  group: '',
  rsvp: 'pending',
  dietary: '',
  email: '',
  phone: '',
  notes: '',
  ...over,
})

export type Field = 'name' | 'first' | 'last' | 'side' | 'group' | 'rsvp' | 'meal' | 'dietary' | 'allergies' | 'needs' | 'email' | 'phone' | 'table' | 'notes' | 'skip'

export const FIELDS: { value: Field; label: string }[] = [
  { value: 'name', label: 'Full name' },
  { value: 'first', label: 'First name' },
  { value: 'last', label: 'Last name' },
  { value: 'side', label: 'Side' },
  { value: 'group', label: 'Group' },
  { value: 'rsvp', label: 'RSVP' },
  { value: 'meal', label: 'Meal choice' },
  { value: 'dietary', label: 'Dietary needs' },
  { value: 'allergies', label: 'Allergies' },
  { value: 'needs', label: 'Access & seating needs' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
  { value: 'table', label: 'Table' },
  { value: 'notes', label: 'Keep in notes' },
  { value: 'skip', label: 'Don’t import' },
]

/** These can come from several columns (starter and main, say); the rest take one. */
const JOINS = new Set<Field>(['meal', 'dietary', 'allergies', 'needs', 'notes', 'skip'])

const NAME = /^(full |guest'?s? |invitee'?s? |attendee'?s? )?names?$|^(guests?|invitees?|attendees?)$/i
const FIRST = /^(guest'?s? )?(first|given|fore) ?-?names?$|^first$/i

/** What a column heading means, or undefined when it isn't one we know. Dietary comes before meal so "Meal restrictions" isn't read as a menu choice. */
export const fieldFor = (heading: string): Field | undefined => {
  const h = heading.trim().toLowerCase().replace(/[_*]+/g, ' ').replace(/\s+/g, ' ')
  if (!h) return undefined
  if (NAME.test(h)) return 'name'
  if (FIRST.test(h)) return 'first'
  if (/^(guest'?s? )?(last|family) ?-?names?$|^last$|surname/.test(h)) return 'last'
  if (/e-?mail/.test(h)) return 'email'
  if (/phone|mobile|\bcell\b|^tel\b/.test(h)) return 'phone'
  if (/wheel ?chair|high ?chair|booster|accommodation|accessib|mobility|^access\b|special (needs?|assist|req)|\bassist/.test(h)) return 'needs'
  if (/diet|vegan|vegetarian|gluten|halal|kosher|coeliac|celiac|(food|meal|menu).*(requir|restrict|need|prefer)/.test(h)) return 'dietary'
  if (/allerg|intoleran/.test(h)) return 'allergies'
  if (/meal|entr[eé]e|\bmenu\b|\bmains?\b|starter|dessert|dinner|\bcourse\b|\bdish\b|food/.test(h)) return 'meal'
  if (/rsvp|attending|attendance|response|reply|^status$|^coming/.test(h)) return 'rsvp'
  if (/size|count|number in|how many|plus ?-?one|\+1/.test(h)) return undefined
  if (/\bsides?\b|bride (or|\/) groom|bride\/groom|^guest of$|invited by/.test(h)) return 'side'
  if (/^table|^seat/.test(h)) return 'table'
  if (/group|party|household|family|relation|category|circle|^tags?$/.test(h)) return 'group'
  if (/notes?\b|comments?\b|message/.test(h)) return 'notes'
  if (/^needs?$/.test(h)) return 'needs'
  return undefined
}

/** Split CSV, tab- or semicolon-separated text into cells. Handles quotes, doubled quotes and line breaks inside quotes. */
export const readTable = (text: string): string[][] => {
  const src = text.replace(/^﻿/, '')
  const line = src.split(/\r?\n/).find((l) => l.trim()) ?? ''
  const sep = line.includes('\t') ? '\t' : (line.match(/;/g)?.length ?? 0) > (line.match(/,/g)?.length ?? 0) ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const endCell = () => (row.push(cell.trim()), (cell = ''))
  const endRow = () => {
    endCell()
    if (row.some(Boolean)) rows.push(row)
    row = []
  }
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch !== '"') cell += ch
      else if (src[i + 1] === '"') (cell += '"'), i++
      else quoted = false
    } else if (ch === '"' && !cell.trim()) (quoted = true), (cell = '')
    else if (ch === sep) endCell()
    else if (ch === '\n' || ch === '\r') endRow()
    else cell += ch
  }
  endRow()
  return rows
}

const RSVP_WORDS: Record<string, Rsvp> = { yes: 'yes', y: 'yes', no: 'no', n: 'no', maybe: 'maybe', pending: 'pending', true: 'yes', false: 'no', '1': 'yes', '0': 'no' }

const rsvpOf = (raw: string): Rsvp | undefined => {
  const v = raw.trim().toLowerCase()
  if (RSVP_WORDS[v]) return RSVP_WORDS[v]
  if (/\bnot (attend|com|going)|declin|regret|can.?t|cannot|unable/.test(v)) return 'no'
  if (/no (response|reply|answer)|not (replied|responded)|await|invited|\bsent\b/.test(v)) return 'pending'
  if (/maybe|tentative|unsure/.test(v)) return 'maybe'
  if (/attend|accept|coming|confirmed|going/.test(v)) return 'yes'
  return undefined
}

const DIET = /vegan|vegetarian|gluten|dairy|halal|kosher|pescat|coeliac|celiac|allerg|\bnuts?\b|shellfish|intoleran/i
const MEAL = /beef|steak|chicken|fish|salmon|lamb|pork|duck|risotto|pasta/i
const NEEDS = /wheel ?chair|high ?chair|booster|hearing|step.?free|service (dog|animal)/i

/** What a column holds, judged by its values, for lists with no headings. */
const guessByValues = (values: string[], i: number): Field => {
  const v = values.filter(Boolean)
  const most = (f: (s: string) => boolean) => v.length > 0 && v.filter(f).length * 2 > v.length
  if (i === 0) return 'name'
  if (most((s) => s.includes('@'))) return 'email'
  if (most((s) => /^[+\d][\d\s()-]{6,}$/.test(s))) return 'phone'
  if (most((s) => !!RSVP_WORDS[s.toLowerCase()] || /^(attending|accepted|declined)$/i.test(s))) return 'rsvp'
  if (most((s) => NEEDS.test(s))) return 'needs'
  if (most((s) => DIET.test(s))) return 'dietary'
  if (most((s) => MEAL.test(s))) return 'meal'
  return i === 1 ? 'group' : 'notes'
}

export interface Sheet {
  rows: string[][]
  /** Which row holds the headings, or -1. */
  head: number
}

export const readSheet = (text: string): Sheet => sheetOf(readTable(text))

export const sheetOf = (rows: string[][]): Sheet => {
  // A title line or two above the headings is common in exported lists.
  const head = rows.slice(0, 5).findIndex((r) => r.some((c) => NAME.test(c.trim()) || FIRST.test(c.trim())))
  return { rows, head: head > 0 && rows.slice(0, head).some((r) => r.filter(Boolean).length > 1) ? -1 : head }
}

export interface Column {
  heading: string
  values: string[]
}

export const columnsOf = ({ rows, head }: Sheet): Column[] => {
  const body = rows.slice(head + 1)
  const n = Math.max(0, ...rows.slice(Math.max(0, head)).map((r) => r.length))
  return Array.from({ length: n }, (_, i) => ({ heading: head >= 0 ? (rows[head][i] ?? '') : '', values: body.map((r) => r[i] ?? '') }))
}

/** Our best match for each column. Anything unrecognised goes to notes rather than being lost. */
export const matchColumns = (cols: Column[], headed: boolean): Field[] => {
  const used = new Set<Field>()
  return cols.map((c, i) => {
    let f: Field = headed ? (fieldFor(c.heading) ?? 'notes') : guessByValues(c.values, i)
    if (!JOINS.has(f) && used.has(f)) f = 'notes'
    used.add(f)
    return f
  })
}

const NOTHING = /^(none|no|n|nil|n\/?a|not applicable|false|0|-+|—|no (allergies|allergy|restrictions?|requirements?|dietary( needs| requirements)?))\.?$/i
const TICK = /^(yes|y|x|true|✓|✔|\d+)$/i

/** A cell's meaning once "None" is blanked and a tick in a "High chair" column becomes "High chair". */
const read = (raw: string, field: Field, heading: string): string => {
  const v = raw.trim()
  if (!v || NOTHING.test(v)) return ''
  if (!TICK.test(v)) {
    if (field !== 'allergies') return v
    return /allerg|intoleran|coeliac|celiac/i.test(v) ? v : `Allergy: ${v}`
  }
  if (field === 'meal') return v
  const h = heading.trim().replace(/\s*\(.*\)$|\?$/g, '')
  if (field === 'allergies' && /^(food )?allerg(y|ies)|^intolerances?$/i.test(h)) return 'Allergy (ask what)'
  if (field === 'dietary' && /diet|requir|restrict/i.test(h)) return 'Dietary need (ask what)'
  if (field === 'needs' && !/wheel|high|booster/i.test(h)) return 'Needs help (ask what)'
  const name = h.replace(/\b(required|needed)\b/gi, '').trim()
  const many = parseInt(v)
  return many > 1 ? `${name} ×${many}` : name
}

export interface Imported {
  guest: Guest
  table: string
  /** Set when the list had an RSVP we understood, so an update doesn't reset someone to pending. */
  rsvpKnown: boolean
}

/** Turn rows into guests. `nameless` counts rows with details but nobody's name. */
export const buildGuests = (cols: Column[], map: Field[]): { list: Imported[]; nameless: number } => {
  const list: Imported[] = []
  let nameless = 0
  const n = cols[0]?.values.length ?? 0
  for (let r = 0; r < n; r++) {
    const got = new Map<Field, string[]>()
    const push = (f: Field, v: string) => v && got.set(f, [...(got.get(f) ?? []), v])
    cols.forEach((c, i) => {
      const f = map[i]
      const raw = (c.values[r] ?? '').trim()
      if (!raw || f === 'skip') return
      if (f === 'notes') {
        const plain = !c.heading.trim() || /notes?|comments?|message/i.test(c.heading)
        return push('notes', plain ? raw : `${c.heading.trim()}: ${raw}`)
      }
      if (f === 'rsvp') return rsvpOf(raw) ? push('rsvp', rsvpOf(raw)!) : push('notes', `RSVP: ${raw}`)
      if (f === 'dietary' || f === 'allergies' || f === 'needs' || f === 'meal') return push(f, read(raw, f, c.heading))
      // A yes/no "Bridal party" column: the heading is the group.
      if ((f === 'group' || f === 'side') && c.heading && /^(yes|y|x|true|✓|✔|no|n|false)$/i.test(raw)) return push(f, read(raw, f, c.heading))
      push(f, raw)
    })
    const one = (f: Field) => got.get(f)?.join(', ') ?? ''
    const name = one('name') || [one('first'), one('last')].filter(Boolean).join(' ')
    if (!name) {
      if (got.size) nameless++
      continue
    }
    // "Vegan" and "Nuts" from separate columns are both kept; the same thing said twice is kept once.
    const diet = [...new Set([...(got.get('dietary') ?? []), ...(got.get('allergies') ?? [])])].join(', ')
    const opt = (k: 'side' | 'meal' | 'needs') => (one(k) ? { [k]: one(k) } : {})
    list.push({
      guest: newGuest({ name, group: one('group'), email: one('email'), phone: one('phone'), rsvp: (one('rsvp') as Rsvp) || 'pending', dietary: diet, notes: got.get('notes')?.join('\n') ?? '', ...opt('side'), ...opt('meal'), ...opt('needs') }),
      table: one('table'),
      rsvpKnown: got.has('rsvp'),
    })
  }
  return { list, nameless }
}

/** Just names, or names and groups: nothing to ask about, so it can go straight in. */
export const isPlainList = (s: Sheet, map: Field[]) => s.head < 0 && map.length <= 2 && map[0] === 'name' && (map.length < 2 || map[1] === 'group')

export const sameName = (a: string, b: string) => a.trim().toLowerCase().replace(/\s+/g, ' ') === b.trim().toLowerCase().replace(/\s+/g, ' ')

/** Excel often saves CSV in the Windows alphabet, which turns "José" to rubble if read as UTF-8. */
export const decodeFile = async (f: File) => {
  const bytes = await f.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

/** The sheet most likely to be the guest list: one with a name heading, else the fullest. */
export const pickSheet = (sheets: { name: string; rows: string[][] }[]) => {
  const full = sheets.filter((s) => s.rows.length)
  return full.find((s) => sheetOf(s.rows).head >= 0) ?? full.sort((a, b) => b.rows.length - a.rows.length)[0]
}
