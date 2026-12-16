import type { EventDoc, RsvpPage, SubEvent } from '../types/event'
import { api } from './api'
import { addDays, today } from './tasks'
import { mealCounts } from './derived'
import type { ReplyPerson } from './changes'

/* ---------- The organiser's side ---------- */

const url = (eventId: string) => `/api/events/${encodeURIComponent(eventId)}/rsvp`
export const rsvpLink = async (eventId: string) => (await api<{ token: string | null }>(url(eventId)).catch(() => ({ token: null }))).token
export const createRsvpLink = async (eventId: string) => (await api<{ token: string }>(url(eventId), { method: 'POST' })).token
export const deleteRsvpLink = (eventId: string) => api(url(eventId), { method: 'DELETE' })
export const rsvpUrl = (token: string) => `${location.origin}/?r=${token}`

export const defaultRsvp = (d: EventDoc): RsvpPage => ({
  message: '',
  // Four weeks ahead suits most caterers. Closer in than that, leave it for the organiser to set.
  closes: d.date && addDays(d.date, -28) > today() ? addDays(d.date, -28) : '',
  // Whatever's already been chosen is a good start for the list.
  meals: mealCounts(d.guests).list.map(([m]) => m).slice(0, 8),
  askDietary: true,
  askNeeds: true,
})

/* ---------- The guest's side ---------- */

export interface RsvpInfo {
  name: string
  type: string
  date: string
  time: string
  venue: { name: string; room: string; address: string; lat: number; lng: number }
  message: string
  closes: string
  closed: boolean
  meals: string[]
  askDietary: boolean
  askNeeds: boolean
  open: boolean
  parts: SubEvent[]
  ref: string | null
}

export interface PartyMember {
  id: string
  name: string
  /** "Guest of Sam", when nobody's told us who they're bringing. */
  placeholder: string
  replied: boolean
  parts: SubEvent[]
}

const page = (token: string) => `/api/rsvp/${encodeURIComponent(token)}`
export const loadRsvp = (token: string) => api<RsvpInfo>(page(token))
export const findParty = async (token: string, name: string) => (await api<{ parties: PartyMember[][] }>(`${page(token)}/find`, { method: 'POST', json: { name } })).parties
export const sendReply = (token: string, people: (Omit<ReplyPerson, 'id'> & { id?: string })[], message: string) => api(`${page(token)}/reply`, { method: 'POST', json: { people, message } })
