import { useCallback, useEffect, useState } from 'react'
import { create } from 'zustand'
import { Check, Loader2, MessageSquare, RotateCcw, Send, Trash2 } from 'lucide-react'
import { useEvent } from '../store/event'
import { useUI } from '../store/ui'
import { useAccount } from '../store/account'
import { ago, deleteComment, listComments, listSharedComments, markCommentsSeen, postSharedComment, replyToComment, resolveComment, type Comment } from '../lib/share'
import type { Tab } from '../lib/derived'
import { Button, IconButton, Modal, toast } from './ui'

const TAB_NAME: Record<string, string> = {
  pack: 'Their pack',
  overview: 'Overview',
  layout: 'Floor plan',
  site: 'Site map',
  guests: 'Guests',
  run: 'Run sheet',
  suppliers: 'Suppliers',
  budget: 'Budget',
  docs: 'Docs',
  crew: 'Crew',
  tasks: 'Checklist',
  mood: 'Mood board',
}

const NAME_KEY = 'plotline:commenter'

/** The organiser's comments for the open event, kept so the top bar can show how many are new. */
export const useComments = create<{ eventId: string | null; list: Comment[]; load: (eventId: string) => Promise<void> }>((set) => ({
  eventId: null,
  list: [],
  load: async (eventId) => {
    const list = await listComments(eventId).catch(() => null)
    if (list) set({ eventId, list })
  },
}))

/** The organiser is signed in on Pro with their own event open — the only time there's an inbox to show. */
const useOwnerEvent = () => {
  const id = useEvent((s) => s.doc?.id)
  const readOnly = useEvent((s) => s.readOnly)
  const cloud = useAccount((a) => a.cloud && !!a.user && a.isPro)
  return cloud && !readOnly ? id : undefined
}

/** Top bar button. For the organiser it carries a count of new comments; for someone with a link it opens the box to write one. */
export const CommentsButton = () => {
  const ownerEvent = useOwnerEvent()
  const token = useUI((s) => s.shareToken)
  const pack = useUI((s) => s.pack)
  const { list, eventId, load } = useComments()

  useEffect(() => {
    if (!ownerEvent) return
    load(ownerEvent)
    const again = () => document.visibilityState === 'visible' && load(ownerEvent)
    const timer = setInterval(again, 120_000)
    document.addEventListener('visibilitychange', again)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', again)
    }
  }, [ownerEvent, load])

  // The public page is for looking, not for writing to the organiser.
  if (!ownerEvent && (!token || pack?.audience.kind === 'public')) return null
  const fresh = ownerEvent && eventId === ownerEvent ? list.filter((c) => !c.fromOwner && !c.seen).length : 0
  return (
    <button
      onClick={() => useUI.getState().set({ commentsOpen: true })}
      title="Comments"
      className={`relative flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium ${ownerEvent ? 'text-slate-600 hover:bg-slate-100' : 'border border-slate-200 text-slate-700 hover:bg-slate-50'}`}
    >
      <MessageSquare size={ownerEvent ? 18 : 15} />
      {!ownerEvent && <span className="max-sm:hidden">Comment</span>}
      {fresh > 0 && <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">{fresh}</span>}
    </button>
  )
}

const Bubble = ({ c, mine }: { c: Comment; mine: boolean }) => (
  <div className={`rounded-xl px-3 py-2 text-sm ${mine ? 'ml-6 bg-brand-50' : 'bg-slate-100'}`}>
    <p className="text-xs text-slate-500">
      <span className="font-semibold text-slate-700">{c.author}</span> · {ago(c.at)}
    </p>
    <p className="mt-0.5 whitespace-pre-wrap">{c.body}</p>
  </div>
)

const ReplyBox = ({ placeholder, onSend }: { placeholder: string; onSend: (body: string) => Promise<void> }) => {
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const send = async () => {
    if (!body.trim() || busy) return
    setBusy(true)
    try {
      await onSend(body.trim())
      setBody('')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not send')
    }
    setBusy(false)
  }
  return (
    <div className="flex items-end gap-1.5">
      <textarea
        className="input min-h-[38px] flex-1 text-sm"
        rows={1}
        placeholder={placeholder}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send()
        }}
      />
      <Button size="sm" variant="primary" disabled={!body.trim() || busy} onClick={send} title="Send">
        {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
      </Button>
    </div>
  )
}

/** Comments grouped into threads: each first comment with its replies under it. */
const threads = (list: Comment[]) => list.filter((c) => !c.parent).map((root) => ({ root, replies: list.filter((c) => c.parent === root.id) }))

/* ---------- The organiser's inbox ---------- */

const OwnerComments = ({ eventId }: { eventId: string }) => {
  const { list, load } = useComments()
  const [showDone, setShowDone] = useState(false)
  const go = useUI((s) => s.go)
  const refresh = useCallback(() => load(eventId), [eventId, load])

  useEffect(() => {
    // Opening the inbox counts as reading it.
    refresh().then(() => markCommentsSeen(eventId).catch(() => {}))
    return () => void refresh()
  }, [eventId, refresh])

  const all = threads(list)
  const open = all.filter((t) => !t.root.resolved)
  const done = all.filter((t) => t.root.resolved)
  const shown = showDone ? done : open

  if (!all.length)
    return (
      <div className="py-6 text-center text-sm text-slate-600">
        <MessageSquare className="mx-auto mb-2 text-slate-300" size={28} />
        <p className="font-medium text-slate-800">No comments yet</p>
        <p className="mt-1">Anyone you send a share link or a pack to can leave a comment or ask a question. They land here, and you can reply.</p>
        <Button size="sm" className="mt-3" onClick={() => useUI.getState().set({ commentsOpen: false, shareOpen: true })}>
          Share this plan
        </Button>
      </div>
    )

  return (
    <div>
      <div className="mb-3 flex rounded-lg bg-slate-100 p-0.5 text-sm font-medium">
        {(
          [
            [false, `To answer (${open.length})`],
            [true, `Done (${done.length})`],
          ] as const
        ).map(([v, label]) => (
          <button key={label} onClick={() => setShowDone(v)} className={`flex-1 rounded-md px-3 py-1.5 ${showDone === v ? 'bg-white shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
            {label}
          </button>
        ))}
      </div>
      {!shown.length && <p className="py-6 text-center text-sm text-slate-500">{showDone ? 'Nothing marked done yet.' : 'All caught up.'}</p>}
      <ul className="space-y-4">
        {shown.map(({ root, replies }) => (
          <li key={root.id} className="rounded-xl border border-slate-200 p-3">
            <div className="mb-2 flex items-center gap-2 text-xs text-slate-500">
              <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700">{root.link}</span>
              {root.tab && TAB_NAME[root.tab] && root.tab !== 'pack' && (
                <button
                  className="text-brand-600 hover:underline"
                  onClick={() => {
                    useUI.getState().set({ commentsOpen: false })
                    go(root.tab as Tab)
                  }}
                >
                  on the {TAB_NAME[root.tab].toLowerCase()}
                </button>
              )}
              <div className="flex-1" />
              <IconButton title={root.resolved ? 'Open again' : 'Mark as done'} onClick={() => resolveComment(eventId, root.id, !root.resolved).then(refresh)}>
                {root.resolved ? <RotateCcw size={15} /> : <Check size={15} />}
              </IconButton>
              <IconButton
                title="Delete"
                onClick={() => {
                  if (confirm('Delete this comment and its replies?')) deleteComment(eventId, root.id).then(refresh)
                }}
              >
                <Trash2 size={15} />
              </IconButton>
            </div>
            <div className="space-y-1.5">
              <Bubble c={root} mine={false} />
              {replies.map((r) => (
                <Bubble key={r.id} c={r} mine={r.fromOwner} />
              ))}
            </div>
            {!root.resolved && (
              <div className="mt-2">
                <ReplyBox placeholder={`Reply to ${root.author}…`} onSend={(body) => replyToComment(eventId, root.id, body).then(refresh)} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ---------- Someone with a link ---------- */

const ViewerComments = ({ token }: { token: string }) => {
  const tab = useUI((s) => s.tab)
  const [list, setList] = useState<Comment[] | null>(null)
  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem(NAME_KEY) ?? ''
    } catch {
      return ''
    }
  })
  const refresh = useCallback(() => listSharedComments(token).then(setList, () => setList([])), [token])
  useEffect(() => void refresh(), [refresh])

  const send = async (body: string, parent?: string) => {
    if (!name.trim()) throw new Error('Add your name first')
    try {
      localStorage.setItem(NAME_KEY, name.trim())
    } catch {
      /* private mode */
    }
    await postSharedComment(token, { author: name.trim(), body, tab, parent })
    await refresh()
  }

  return (
    <div>
      <p className="mb-3 text-sm text-slate-600">Ask a question or leave a note for the organiser. They’ll see it in their plan and can reply here. Everyone with this link can read these comments.</p>
      <input className="input mb-2 text-sm" placeholder="Your name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      <ReplyBox placeholder={TAB_NAME[tab] && tab !== 'pack' ? `A comment about the ${TAB_NAME[tab].toLowerCase()}…` : 'Your comment…'} onSend={(body) => send(body)} />
      {!list ? (
        <div className="flex justify-center py-6 text-slate-400">
          <Loader2 className="animate-spin" />
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {threads(list)
            .reverse()
            .map(({ root, replies }) => (
              <li key={root.id} className="space-y-1.5">
                <Bubble c={root} mine={false} />
                {replies.map((r) => (
                  <Bubble key={r.id} c={r} mine={r.fromOwner} />
                ))}
                {root.resolved ? (
                  <p className="flex items-center gap-1 pl-1 text-xs text-emerald-700">
                    <Check size={12} /> Marked as done by the organiser
                  </p>
                ) : (
                  replies.length > 0 && (
                    <div className="pl-6">
                      <ReplyBox placeholder="Reply…" onSend={(body) => send(body, root.id)} />
                    </div>
                  )
                )}
              </li>
            ))}
        </ul>
      )}
    </div>
  )
}

export default function CommentsDialog() {
  const ownerEvent = useOwnerEvent()
  const token = useUI((s) => s.shareToken)
  const close = () => useUI.getState().set({ commentsOpen: false })
  if (!ownerEvent && !token) return null
  return (
    <Modal open onClose={close} title="Comments" width="max-w-lg">
      {ownerEvent ? <OwnerComments eventId={ownerEvent} /> : <ViewerComments token={token!} />}
    </Modal>
  )
}
