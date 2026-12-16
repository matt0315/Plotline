import { useUI } from '../store/ui'
import { madeWithUrl } from '../lib/referral'
import { track } from '../lib/track'
import { BRAND } from '../lib/brand'

/** "Made with Plotline — plan yours free": shown to people who open someone else's shared plan. */
export default function MadeWith({ source, className = '' }: { source: 'share' | 'pack' | 'rsvp'; className?: string }) {
  const ref = useUI((s) => s.shareRef)
  return (
    <a
      href={madeWithUrl(source, ref)}
      target="_blank"
      rel="noopener"
      onClick={() => track('made_with_click')}
      className={`no-print font-medium underline underline-offset-2 hover:no-underline ${className}`}
    >
      Made with {BRAND} — plan yours free
    </a>
  )
}
