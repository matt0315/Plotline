import { create } from 'zustand'
import type { SavedTemplate } from '../lib/templates'
import { toast } from '../components/ui'
import { track } from '../lib/track'
import { loadTemplates, saveTemplates } from './persistence'

interface TemplatesState {
  entries: SavedTemplate[]
  loaded: boolean
  load: () => Promise<void>
  add: (t: SavedTemplate) => void
  rename: (id: string, name: string) => void
  remove: (id: string) => void
}

let timer: ReturnType<typeof setTimeout> | undefined

/** Your own checklists, run sheets, budgets and floor plans. Shared across all your events, like your kit. */
export const useTemplates = create<TemplatesState>((set, get) => {
  const put = (entries: SavedTemplate[]) => {
    set({ entries })
    clearTimeout(timer)
    timer = setTimeout(() => {
      saveTemplates({ entries, updated: new Date().toISOString() }).catch(() => toast('Couldn’t sync your templates. They’re saved in this browser'))
    }, 400)
  }
  return {
    entries: [],
    loaded: false,
    load: async () => set({ entries: (await loadTemplates()).entries, loaded: true }),
    add: (t) => {
      track('template_saved', t.kind)
      put([t, ...get().entries])
    },
    rename: (id, name) => put(get().entries.map((t) => (t.id === id ? { ...t, name } : t))),
    remove: (id) => put(get().entries.filter((t) => t.id !== id)),
  }
})
