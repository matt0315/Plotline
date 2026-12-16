/**
 * Just enough of an Excel reader for a guest list: cell text from each sheet of an .xlsx file.
 * The file never leaves the browser. Formatting, formulas (their saved results are used) and charts are ignored.
 */
const u16 = (d: DataView, o: number) => d.getUint16(o, true)
const u32 = (d: DataView, o: number) => d.getUint32(o, true)

const inflate = async (bytes: Uint8Array<ArrayBuffer>) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())

/** Files inside a zip, by name, unpacked only when asked for. */
const unzip = (buf: ArrayBuffer) => {
  const d = new DataView(buf)
  let end = buf.byteLength - 22
  while (end >= 0 && u32(d, end) !== 0x06054b50) end--
  if (end < 0) throw new Error('Not a zip')
  const files = new Map<string, () => Promise<string>>()
  let p = u32(d, end + 16)
  for (let i = 0, n = u16(d, end + 10); i < n; i++) {
    if (u32(d, p) !== 0x02014b50) break
    const method = u16(d, p + 10)
    const size = u32(d, p + 20)
    const nameLen = u16(d, p + 28)
    const at = u32(d, p + 42)
    const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nameLen))
    files.set(name, async () => {
      const start = at + 30 + u16(d, at + 26) + u16(d, at + 28)
      const raw = new Uint8Array(buf, start, size)
      return new TextDecoder().decode(method === 0 ? raw : await inflate(raw))
    })
    p += 46 + nameLen + u16(d, p + 30) + u16(d, p + 32)
  }
  return files
}

const xml = (s: string) => new DOMParser().parseFromString(s, 'application/xml')
/** By local name, because some exporters put a prefix on every tag. */
const all = (n: Document | Element, tag: string) => [...n.getElementsByTagNameNS('*', tag)]

/** The text of a string, without the phonetic guides Japanese files carry. */
const textOf = (n: Element) =>
  all(n, 't')
    .filter((t) => t.parentElement?.localName !== 'rPh')
    .map((t) => t.textContent ?? '')
    .join('')

const colOf = (ref: string) => {
  let n = 0
  for (const ch of ref) {
    if (ch < 'A' || ch > 'Z') break
    n = n * 26 + ch.charCodeAt(0) - 64
  }
  return n - 1
}

export interface XlsxSheet {
  name: string
  rows: string[][]
}

export const readXlsx = async (buf: ArrayBuffer): Promise<XlsxSheet[]> => {
  const files = unzip(buf)
  const get = async (name: string) => (files.has(name) ? xml(await files.get(name)!()) : null)
  const book = await get('xl/workbook.xml')
  if (!book) throw new Error('Not a spreadsheet')
  const rels = new Map(all((await get('xl/_rels/workbook.xml.rels')) ?? book, 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target') ?? '']))
  const strings = all((await get('xl/sharedStrings.xml')) ?? xml('<x/>'), 'si').map(textOf)
  const out: XlsxSheet[] = []
  for (const s of all(book, 'sheet')) {
    if (s.getAttribute('state')?.toLowerCase().includes('hidden')) continue
    const id = [...s.attributes].find((a) => a.localName === 'id' && a.name !== 'sheetId')?.value ?? null
    const target = rels.get(id) ?? ''
    const doc = await get(target.startsWith('/') ? target.slice(1) : `xl/${target}`)
    if (!doc) continue
    const rows: string[][] = []
    for (const r of all(doc, 'row')) {
      if (r.getAttribute('hidden') === '1') continue
      const row: string[] = []
      for (const c of all(r, 'c')) {
        const ref = c.getAttribute('r')
        const type = c.getAttribute('t')
        const v = all(c, 'v')[0]?.textContent ?? ''
        const text = type === 's' ? (strings[parseInt(v)] ?? '') : type === 'inlineStr' ? textOf(c) : type === 'b' ? (v === '1' ? 'Yes' : 'No') : type === 'e' ? '' : type === 'str' ? v : v && Number.isFinite(Number(v)) ? String(Number(v)) : v
        const col = ref ? colOf(ref) : row.length
        if (col < 0 || col > 200) continue
        while (row.length < col) row.push('')
        row[col] = text.trim()
      }
      if (row.some(Boolean)) rows.push(row)
    }
    out.push({ name: s.getAttribute('name') ?? `Sheet ${out.length + 1}`, rows })
  }
  return out
}
