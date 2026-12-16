import { lazy, Suspense, useEffect } from 'react'
import { Loader2 } from 'lucide-react'
import { useEvent } from './store/event'
import { useUI } from './store/ui'
import { useAccount } from './store/account'
import { openEvent } from './store/actions'
import { seedPlan } from './store/plans'
import { loadCloudShare, readShareHash } from './lib/share'
import { linkEdits } from './lib/packs'
import { startLinkSync } from './store/linkSync'
import { Shell } from './components/Shell'
import { Onboarding } from './components/Onboarding'
import { Home } from './components/Home'
import { UpgradeDialog, SignInDialog } from './components/Account'
import { FeedbackDialog } from './components/Feedback'
import { toast } from './components/ui'
import { track } from './lib/track'
import { captureRef } from './lib/referral'

const RsvpPage = lazy(() => import('./modules/Rsvp/RsvpPage'))

let booted = false
const boot = async () => {
  if (booted) return
  booted = true
  await useAccount.getState().refresh()
  const params = new URLSearchParams(location.search)
  captureRef()

  const signin = params.get('signin')
  if (signin) {
    toast(signin === 'ok' ? `Signed in as ${useAccount.getState().user?.email ?? 'you'}` : 'That sign-in link has expired — request a new one')
    history.replaceState(null, '', location.pathname)
  }
  // Your kit prices the load list and budget, so load it before anything reads them.
  import('./store/kit').then(({ useKit }) => useKit.getState().load())
  import('./store/templates').then(({ useTemplates }) => useTemplates.getState().load())
  // Pro and signed in: upload anything made on this device before signing in.
  import('./store/persistence')
    .then(({ syncUp }) => syncUp())
    .then((n) => {
      if (n) useEvent.getState().refreshEvents()
    })

  if (params.get('checkout') === 'success') {
    toast('Welcome aboard — everything is unlocked')
    history.replaceState(null, '', location.pathname)
    // The webhook can land a moment after the redirect.
    setTimeout(() => useAccount.getState().refresh(), 2500)
  }

  // A guest replying to an invitation: just that page, none of the planner.
  const rsvp = params.get('r')
  if (rsvp) {
    document.head.append(Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex' }))
    track('rsvp_view')
    useUI.getState().set({ shareToken: rsvp })
    return useUI.getState().setScreen('rsvp')
  }

  // Shared links open read-only and never touch local storage.
  const token = params.get('s')
  if (!token) track('app_open')
  if (token) {
    // Shared events are private to whoever has the link: keep them out of search results.
    document.head.append(Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex' }))
    const shared = await loadCloudShare(token)
    if (shared) {
      track(shared.pack?.audience.kind === 'public' ? 'visitor_view' : shared.pack?.audience.kind === 'client' ? 'client_view' : shared.pack ? 'pack_view' : 'shared_view', shared.pack?.audience.kind === 'public' || shared.pack?.audience.kind === 'client' ? undefined : shared.pack?.audience.kind)
      if (shared.plan) seedPlan(shared.plan)
      if (shared.aerial) seedPlan(shared.aerial)
      const edits = shared.pack && linkEdits(shared.pack)
      useEvent.getState().open(shared.doc, { readOnly: true, edits })
      const form = params.get('form')
      // An embedded visitor map opens straight on the map.
      const map = params.get('view') === 'map' && (shared.pack?.opts.site ?? true)
      useUI.getState().set({ tab: form ? 'docs' : map ? 'site' : shared.pack ? 'pack' : 'overview', focusId: form, shareToken: token, shareRef: shared.ref, pack: shared.pack })
      if (edits) startLinkSync(token, shared.doc)
      return useUI.getState().setScreen('workspace')
    }
    toast('That share link has expired or been turned off')
  }
  const fromHash = readShareHash(location.hash)
  if (fromHash) {
    useEvent.getState().open(fromHash, { readOnly: true })
    useUI.getState().set({ tab: 'overview' })
    return useUI.getState().setScreen('workspace')
  }

  await useEvent.getState().refreshEvents()
  const events = useEvent.getState().events
  // A reminder email opens its own event.
  const wanted = params.get('e')
  if (wanted) {
    history.replaceState(null, '', location.pathname)
    if (events.some((e) => e.id === wanted) && (await openEvent(wanted))) return useUI.getState().go('tasks')
  }
  if (events.length && (await openEvent(events[0].id))) return
  useUI.getState().setScreen('onboarding')
}

export default function App() {
  const screen = useUI((s) => s.screen)
  const hasDoc = useEvent((s) => !!s.doc)

  useEffect(() => {
    boot()
  }, [])

  return (
    <>
      {screen === 'boot' && (
        <div className="flex h-full items-center justify-center text-slate-400">
          <Loader2 className="animate-spin" />
        </div>
      )}
      {screen === 'onboarding' && <Onboarding />}
      {screen === 'home' && <Home />}
      {screen === 'rsvp' && (
        <Suspense>
          <RsvpPage />
        </Suspense>
      )}
      {screen === 'workspace' && hasDoc && <Shell />}
      <UpgradeDialog />
      <SignInDialog />
      <FeedbackDialog />
    </>
  )
}
