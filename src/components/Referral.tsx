import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { track } from '../lib/track'
import { Button, Modal, toast } from './ui'

interface Referral {
  code: string | null
  signups: number
  daysEarned: number
  compUntil: string | null
  paid: boolean
  daysPerReferral: number
  cap: number
}

/** "Refer a planner": the user's link, and what it has earned. */
export default function ReferralDialog({ onClose }: { onClose: () => void }) {
  const [r, setR] = useState<Referral | null>(null)
  useEffect(() => {
    track('referral_open')
    api<Referral>('/api/referral').then(setR, () => toast('Could not load your referral link'))
  }, [])
  const link = r?.code ? `${location.origin}/?ref=${r.code}` : ''
  const until = r?.compUntil && new Date(r.compUntil.replace(' ', 'T') + 'Z') > new Date() ? new Date(r.compUntil.replace(' ', 'T') + 'Z').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : null
  return (
    <Modal open onClose={onClose} title="Refer a planner" width="max-w-md">
      <p className="text-sm text-slate-600">
        Send your link to another planner. When they sign in to Plotline for the first time through it, you both get {r?.daysPerReferral ?? 30} days of Pro. You can earn this for up to {r?.cap ?? 12} planners.
      </p>
      {link && (
        <div className="mt-3 flex gap-2">
          <input className="input text-xs" readOnly value={link} onFocus={(e) => e.target.select()} />
          <Button
            onClick={() => {
              navigator.clipboard.writeText(link)
              track('referral_copy')
              toast('Link copied')
            }}
          >
            Copy
          </Button>
        </div>
      )}
      {r && (
        <p className="mt-3 text-xs text-slate-500">
          {r.signups} signed up · {Math.round(r.daysEarned / r.daysPerReferral)} free months earned
          {until ? ` · Pro credit runs to ${until}` : ''}
          {r.paid && r.daysEarned ? '. You already pay for Pro, so the credit is held for when you need it.' : ''}
        </p>
      )}
    </Modal>
  )
}
