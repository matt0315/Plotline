import { track } from './track'

const KEY = 'plotline:ref'
const REF_RE = /^[a-z0-9]{8}$/
const TAGS = ['ref', 'utm_source', 'utm_medium', 'utm_campaign']

/**
 * A visitor arriving through ?ref=CODE keeps the code in this browser, so signing in later credits whoever shared it.
 * Then the tracking parameters come off the address bar so they aren't copied into new share links.
 */
export const captureRef = () => {
  try {
    const p = new URLSearchParams(location.search)
    const ref = (p.get('ref') ?? '').toLowerCase()
    if (REF_RE.test(ref)) {
      localStorage.setItem(KEY, ref)
      track('ref_landing')
    }
    if (TAGS.some((k) => p.has(k))) {
      TAGS.forEach((k) => p.delete(k))
      const q = p.toString()
      history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash)
    }
  } catch {
    /* storage blocked: the referral just isn't credited */
  }
}

export const storedRef = (): string | null => {
  try {
    const r = localStorage.getItem(KEY)
    return r && REF_RE.test(r) ? r : null
  } catch {
    return null
  }
}

/** Where the "Made with Plotline" links go. Carries the sharer's code when there is one. */
export const madeWithUrl = (source: 'pdf' | 'share' | 'pack' | '3d' | 'rsvp', ref?: string | null) =>
  `https://www.plotlineapp.online/?utm_source=${source}&utm_medium=made-with${ref ? `&ref=${ref}` : ''}`
