import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string'
import type { DocResponse, EventDoc, Pack, PackAudience, PackOptions, VenuePlan } from '../types/event'
import { migrate } from '../store/migrate'
import { planFromRow, storage, type PlanRow } from '../store/persistence'
import { api } from './api'
import { uid } from './id'
import { track } from './track'
import { sharedDoc } from './packs'

export const download = (blob: Blob, filename: string) => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'event'

/** Photos, mood boards and signatures are too heavy for a URL — they stay with the owner. */
const lighten = (d: EventDoc): EventDoc => ({
  ...sharedDoc(d),
  mood: d.mood && { ...d.mood, pins: [] },
  docs: d.docs.map((f) => ({ ...f, responses: [] })),
})

/* ---------- Link-encoded share (no backend) ---------- */

export const shareHash = (d: EventDoc) => `#share=${compressToEncodedURIComponent(JSON.stringify(lighten(d)))}`

export const readShareHash = (hash: string): EventDoc | null => {
  const m = /#share=(.+)$/.exec(hash)
  if (!m) return null
  try {
    return migrate(JSON.parse(decompressFromEncodedURIComponent(m[1]) ?? 'null'))
  } catch {
    return null
  }
}

/* ---------- Cloud share (live, read-only) ---------- */

export const createCloudShare = async (d: EventDoc): Promise<string> => {
  track('share_created')
  return (await api<{ token: string }>(`/api/events/${encodeURIComponent(d.id)}/share`, { method: 'POST' })).token
}

export const revokeCloudShare = async (id: string) => {
  await api(`/api/events/${encodeURIComponent(id)}/share`, { method: 'DELETE' })
}

export const currentShareToken = async (id: string): Promise<string | null> =>
  (await api<{ token: string | null }>(`/api/events/${encodeURIComponent(id)}/share`).catch(() => ({ token: null }))).token

export const loadCloudShare = async (token: string, again = false): Promise<{ doc: EventDoc; plan: VenuePlan | null; aerial: VenuePlan | null; pack: Omit<Pack, 'token'> | null; ref: string | null } | null> => {
  const data = await api<{ doc: EventDoc; plan: PlanRow | null; aerial?: PlanRow | null; pack?: Omit<Pack, 'token'> | null; ref?: string | null }>(`/api/shared/${encodeURIComponent(token)}${again ? '?again' : ''}`).catch(() => null)
  if (!data) return null
  const base = `/api/shared/${encodeURIComponent(token)}/plan-image`
  const plan = data.plan ? await planFromRow(data.plan, base) : null
  const aerial = data.aerial ? await planFromRow(data.aerial, `${base}?id=${encodeURIComponent(data.aerial.id)}`) : null
  return { doc: migrate(data.doc), plan, aerial, pack: data.pack ?? null, ref: data.ref ?? null }
}

/* ---------- Packs: one live link per supplier, team or person ---------- */

const packsUrl = (eventId: string) => `/api/events/${encodeURIComponent(eventId)}/packs`

export const listPacks = (eventId: string) => api<Pack[]>(packsUrl(eventId)).catch(() => [] as Pack[])

export const savePack = (eventId: string, audience: PackAudience, opts: PackOptions) => {
  track('pack_saved', audience.kind)
  return api<Pack>(packsUrl(eventId), { method: 'POST', json: { audience, opts } })
}

export const deletePack = (eventId: string, token: string) => api(`${packsUrl(eventId)}/${encodeURIComponent(token)}`, { method: 'DELETE' })

export const packUrl = (token: string) => `${location.origin}/?s=${token}`

/* ---------- Comments and link opens ---------- */

export interface Comment {
  id: string
  author: string
  body: string
  /** The tab they were on when they wrote it. */
  tab: string
  parent: string | null
  fromOwner: boolean
  resolved: boolean
  /** UTC, "YYYY-MM-DD HH:MM:SS". */
  at: string
  /** Organiser's view only: which link it came through, and whether they've seen it. */
  link?: string
  seen?: boolean
}

const commentsUrl = (eventId: string) => `/api/events/${encodeURIComponent(eventId)}/comments`
const sharedCommentsUrl = (token: string) => `/api/shared/${encodeURIComponent(token)}/comments`

export const listComments = (eventId: string) => api<Comment[]>(commentsUrl(eventId))
export const replyToComment = (eventId: string, parent: string, body: string) => api(commentsUrl(eventId), { method: 'POST', json: { parent, body } })
export const resolveComment = (eventId: string, id: string, resolved: boolean) => api(commentsUrl(eventId), { method: 'POST', json: { resolve: id, resolved } })
export const markCommentsSeen = (eventId: string) => api(commentsUrl(eventId), { method: 'POST', json: { seen: true } })
export const deleteComment = (eventId: string, id: string) => api(`${commentsUrl(eventId)}/${encodeURIComponent(id)}`, { method: 'DELETE' })

export const listSharedComments = (token: string) => api<Comment[]>(sharedCommentsUrl(token))
export const postSharedComment = (token: string, c: { author: string; body: string; tab: string; parent?: string }) => {
  track('comment')
  return api(sharedCommentsUrl(token), { method: 'POST', json: c })
}

export interface LinkViews {
  token: string
  views: number
  /** UTC, "YYYY-MM-DD HH:MM:SS". */
  last: string | null
}

export const listViews = (eventId: string) => api<LinkViews[]>(`/api/events/${encodeURIComponent(eventId)}/views`).catch(() => [] as LinkViews[])

const utc = (at: string) => new Date(at.replace(' ', 'T') + 'Z')

/** "just now", "3 hours ago", "12 Jun" */
export const ago = (at: string) => {
  const mins = Math.round((Date.now() - utc(at).getTime()) / 60000)
  if (mins < 2) return 'just now'
  if (mins < 60) return `${mins} minutes ago`
  if (mins < 60 * 36) return `${Math.round(mins / 60)} hour${Math.round(mins / 60) === 1 ? '' : 's'} ago`
  if (mins < 60 * 24 * 14) return `${Math.round(mins / 1440)} days ago`
  return utc(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

/** "Opened 4 times, most recently 2 hours ago", or "Not opened yet". */
export const viewsLabel = (v?: LinkViews) => (v?.views ? `Opened ${v.views === 1 ? 'once' : `${v.views} times`}${v.last ? `, ${v.views === 1 ? '' : 'most recently '}${ago(v.last)}` : ''}` : 'Not opened yet')

/** Crew filling a form from a share link — no account. */
export const submitSharedResponse = (token: string, formId: string, response: DocResponse) =>
  api(`/api/shared/${encodeURIComponent(token)}/responses`, { method: 'POST', json: { formId, response } })

/* ---------- File export / import ---------- */

interface ExportFile {
  plotline: 1
  doc: EventDoc
  plan?: VenuePlan
}

export const exportJson = async (d: EventDoc) => {
  const plan = d.layout.basePlan ? await storage().loadPlan(d.layout.basePlan.planId) : null
  const file: ExportFile = { plotline: 1, doc: d, ...(plan ? { plan } : {}) }
  download(new Blob([JSON.stringify(file)], { type: 'application/json' }), `${slug(d.name)}.plotline.json`)
}

export const importJson = async (f: File): Promise<EventDoc> => {
  const json = JSON.parse(await f.text()) as ExportFile | EventDoc
  const raw = 'plotline' in json ? json.doc : json
  if (!raw || typeof raw !== 'object' || !('layout' in raw)) throw new Error('Not a plan file')
  if ('plotline' in json && json.plan) await storage().savePlan(json.plan)
  const now = new Date().toISOString()
  return migrate({ ...raw, inbox: undefined, reminders: undefined, id: uid('e'), meta: { ...raw.meta, created: now, updated: now } })
}
