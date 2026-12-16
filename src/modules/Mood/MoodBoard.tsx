import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Images, Loader2, Palette, Plus, Trash2, X } from 'lucide-react'
import type { MoodBoard as Board, MoodPin } from '../../types/event'
import { doc, update, useCanEdit, useEvent } from '../../store/event'
import { MAX_PINS } from '../../lib/changes'
import { track } from '../../lib/track'
import { uid } from '../../lib/id'
import { Button, Empty, IconButton, PageHeader, toast } from '../../components/ui'
import { colorsIn, shrink } from './image'

const EMPTY: Board = { notes: '', colors: [], pins: [] }
const MAX_COLORS = 10

const change = (fn: (m: Board) => void, key?: string) =>
  update((d) => {
    d.mood ??= { ...EMPTY, colors: [], pins: [] }
    fn(d.mood)
  }, key)

const addColors = (list: string[]) =>
  change((m) => {
    for (const c of list) if (!m.colors.includes(c) && m.colors.length < MAX_COLORS) m.colors.push(c)
  })

/** Photos and colours for how the day should look. The client can add photos from their own link. */
export default function MoodBoard() {
  const m = useEvent((s) => s.doc!.mood) ?? EMPTY
  const owner = !useEvent((s) => s.readOnly)
  const may = useCanEdit('mood')
  const file = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)

  const add = async (files: Iterable<File>) => {
    const list = [...files].filter((f) => f.type.startsWith('image/'))
    const room = MAX_PINS - (doc().mood?.pins.length ?? 0)
    if (!list.length) return
    if (room <= 0) return toast(`The board holds ${MAX_PINS} photos. Remove one first`)
    setBusy(true)
    let failed = 0
    for (const f of list.slice(0, room)) {
      try {
        const pin: MoodPin = { id: uid('m'), ...(await shrink(f)), ...(owner ? {} : { from: 'client' as const }) }
        change((x) => void x.pins.push(pin))
        track('mood_photo')
      } catch {
        failed++
      }
    }
    setBusy(false)
    if (failed) toast(`${failed} ${failed === 1 ? 'photo' : 'photos'} couldn’t be read. Try saving as JPEG`)
    else if (list.length > room) toast(`Added ${room}. The board holds ${MAX_PINS} photos`)
  }
  const addRef = useRef(add)
  addRef.current = add

  // Paste a screenshot or copied photo straight on.
  useEffect(() => {
    if (!may) return
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])]
      if (files.length) (e.preventDefault(), addRef.current(files))
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [may])

  const caption = (id: string, v: string) =>
    change((x) => {
      const p = x.pins.find((y) => y.id === id)
      if (p) v ? (p.caption = v) : delete p.caption
    }, `mood-cap-${id}`)

  const button = (
    <Button variant="primary" disabled={busy} onClick={() => file.current?.click()}>
      {busy ? <Loader2 size={16} className="animate-spin" /> : <ImagePlus size={16} />} Add photos
    </Button>
  )

  return (
    <div
      onDragOver={(e) => may && e.dataTransfer.types.includes('Files') && (e.preventDefault(), setOver(true))}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(false)}
      onDrop={(e) => {
        if (!may) return
        e.preventDefault()
        setOver(false)
        add(e.dataTransfer.files)
      }}
      className={over ? 'rounded-2xl ring-2 ring-brand-500 ring-offset-8' : ''}
    >
      <PageHeader title="Mood board" sub="Photos and colours for how it should look and feel" actions={may && m.pins.length > 0 && button} />
      <input
        ref={file}
        type="file"
        hidden
        multiple
        accept="image/*"
        onChange={(e) => {
          if (e.target.files) add(e.target.files)
          e.target.value = ''
        }}
      />

      {(owner || m.colors.length > 0 || m.notes) && (
        <div className="card mb-5 grid gap-4 p-4 md:grid-cols-2">
          <div>
            <h2 className="mb-2 text-sm font-semibold">Colours</h2>
            <div className="flex flex-wrap gap-2">
              {m.colors.map((c, i) => (
                <div key={i} className="group relative w-16">
                  <label className={`block h-12 w-16 rounded-lg ring-1 ring-black/10 ${owner ? 'cursor-pointer' : ''}`} style={{ background: c }} title={owner ? 'Change this colour' : c}>
                    {owner && <input type="color" className="sr-only" aria-label={`Colour ${i + 1}`} value={c} onChange={(e) => change((x) => void (x.colors[i] = e.target.value), `mood-color-${i}`)} />}
                  </label>
                  <span className="mt-1 block text-center text-[11px] text-slate-500 uppercase">{c}</span>
                  {owner && (
                    <button className="absolute -top-1.5 -right-1.5 hidden h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-white group-hover:flex max-sm:flex" aria-label={`Remove ${c}`} onClick={() => change((x) => void x.colors.splice(i, 1))}>
                      <X size={12} />
                    </button>
                  )}
                </div>
              ))}
              {owner && m.colors.length < MAX_COLORS && (
                <button className="flex h-12 w-16 items-center justify-center rounded-lg border-2 border-dashed border-slate-200 text-slate-400 hover:border-brand-300 hover:text-brand-600" aria-label="Add a colour" onClick={() => change((x) => void x.colors.push('#c7a27c'))}>
                  <Plus size={16} />
                </button>
              )}
            </div>
            {owner && m.pins.length > 0 && <p className="mt-2 text-xs text-slate-500">Use the palette button on a photo to pull its colours in here.</p>}
          </div>
          <div>
            <h2 className="mb-2 text-sm font-semibold">Style notes</h2>
            {owner ? (
              <textarea className="input h-20" aria-label="Style notes" placeholder="Relaxed garden party, lots of greenery, warm candlelight, nothing too formal…" value={m.notes} maxLength={4000} onChange={(e) => change((x) => void (x.notes = e.target.value), 'mood-notes')} />
            ) : (
              <p className="text-sm whitespace-pre-wrap text-slate-600">{m.notes || 'None yet.'}</p>
            )}
          </div>
        </div>
      )}

      {m.pins.length ? (
        <>
          <div className="gap-4 sm:columns-2 lg:columns-3">
            {m.pins.map((p) => {
              const removable = owner || (may && p.from === 'client')
              return (
                <figure key={p.id} className="card group relative mb-4 break-inside-avoid overflow-hidden">
                  <img src={p.image} width={p.w} height={p.h} alt={p.caption || 'Mood board photo'} className="h-auto w-full" />
                  <div className="absolute top-2 right-2 flex gap-1 opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100 max-sm:opacity-100">
                    {owner && (
                      <IconButton title="Use this photo’s colours" className="bg-white/95 shadow" onClick={async () => addColors(await colorsIn(p.image))}>
                        <Palette size={15} />
                      </IconButton>
                    )}
                    {removable && (
                      <IconButton title="Remove" className="bg-white/95 shadow hover:text-red-600" onClick={() => change((x) => void (x.pins = x.pins.filter((y) => y.id !== p.id)))}>
                        <Trash2 size={15} />
                      </IconButton>
                    )}
                  </div>
                  {(owner || p.caption || p.from === 'client') && (
                    <figcaption className="flex items-center gap-2 px-2 py-1 text-sm text-slate-600">
                      {owner ? <input className="cell" aria-label="Caption" placeholder="Add a caption" maxLength={120} value={p.caption ?? ''} onChange={(e) => caption(p.id, e.target.value)} /> : <span className="flex-1 px-2 py-1.5">{p.caption}</span>}
                      {p.from === 'client' && owner && <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-700">From client</span>}
                    </figcaption>
                  )}
                </figure>
              )
            })}
          </div>
          {may && (
            <p className="text-xs text-slate-500">
              {m.pins.length} of {MAX_PINS} photos. Drop or paste more anywhere on this page.
            </p>
          )}
        </>
      ) : (
        <div className="card">
          <Empty icon={<Images />} title={may ? 'Add the first photo' : 'No photos yet'} body={may ? 'Choose photos, drop them here, or paste a screenshot. They’re shrunk to fit and saved with the event.' : undefined} action={may && button} />
        </div>
      )}
    </div>
  )
}
