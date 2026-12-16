import { type AppEnv, readJson, sha256 } from './lib'

/** The only events counted. Anything else is ignored, so the table can't fill with junk. */
const EVENTS = new Set([
  'app_open',
  'shared_view',
  'event_created',
  'export',
  'export_tableplan',
  'export_3d',
  'view_3d',
  'seat_view',
  'fill',
  'auto_seat',
  'guests_import',
  'import_drawing',
  'kit_item',
  'share_created',
  'pack_saved',
  'pack_view',
  'visitor_view',
  'comment',
  'export_csv',
  'signin_start',
  'upgrade_click',
  'ref_landing',
  'made_with_click',
  'referral_open',
  'referral_copy',
  'rsvp_page',
  'rsvp_view',
  'rsvp_reply',
  'client_view',
  'checklist',
  'reminders_on',
  'template_saved',
  'template_used',
  'mood_photo',
  'meal_colors',
])

const ok = () => new Response(null, { status: 204 })

/** POST { e, v?, d? } — an event name, an optional variant (e.g. the event type) and a random browser id. */
export const track = async (req: Request, env: AppEnv) => {
  const body = await readJson<{ e?: string; v?: string; d?: string }>(req, 500).catch(() => null)
  const name = body?.e ?? ''
  if (!EVENTS.has(name)) return ok()
  const variant = /^[a-z0-9_-]{1,24}$/.test(body?.v ?? '') ? body!.v : ''
  const day = new Date().toISOString().slice(0, 10)
  const stmts = [env.DB.prepare('INSERT INTO usage_daily (day, event, n) VALUES (?, ?, 1) ON CONFLICT (day, event) DO UPDATE SET n = n + 1').bind(day, variant ? `${name}:${variant}` : name)]
  if (/^[a-z0-9-]{8,64}$/.test(body?.d ?? '')) stmts.push(env.DB.prepare('INSERT OR IGNORE INTO usage_devices (day, device) VALUES (?, ?)').bind(day, await sha256(`${day}:${body!.d}`)))
  // Keep 12 months, as the privacy policy says. Pruned now and then rather than on a schedule.
  if (Math.random() < 0.01) {
    const cutoff = new Date(Date.now() - 365 * 86400e3).toISOString().slice(0, 10)
    stmts.push(env.DB.prepare('DELETE FROM usage_daily WHERE day < ?').bind(cutoff), env.DB.prepare('DELETE FROM usage_devices WHERE day < ?').bind(cutoff))
  }
  await env.DB.batch(stmts)
  return ok()
}
