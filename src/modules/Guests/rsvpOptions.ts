import type { Rsvp } from '../../types/event'

export const RSVP_TEXT: Record<Rsvp, string> = { yes: 'text-emerald-700 font-medium', no: 'text-red-600', maybe: 'text-amber-700', pending: 'text-slate-500' }
export const RSVPS: { value: Rsvp; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'yes', label: 'Attending' },
  { value: 'maybe', label: 'Maybe' },
  { value: 'no', label: 'Declined' },
]
