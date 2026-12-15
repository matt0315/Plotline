import { type AppEnv, json, randomToken, requireUser } from './lib'

/** Eight lowercase letters and digits. */
export const REF_RE = /^[a-z0-9]{8}$/

/** Pro time each side earns: the referrer, and the new planner who signed in through their link. */
export const DAYS_PER_REFERRAL = 30
/** Rewarded referrals per referrer. Further sign-ups still count but earn nothing. */
export const MAX_REWARDED = 12

const newCode = () => randomToken(12).replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 8)

/** The user's referral code, made on first use. */
export const ensureRefCode = async (env: AppEnv, userId: string): Promise<string | null> => {
  const get = () => env.DB.prepare('SELECT ref_code FROM users WHERE id = ?').bind(userId).first<{ ref_code: string | null }>()
  const cur = await get()
  if (cur?.ref_code) return cur.ref_code
  for (let i = 0; i < 5; i++) {
    const code = newCode()
    if (!REF_RE.test(code)) continue
    try {
      await env.DB.prepare('UPDATE users SET ref_code = ? WHERE id = ? AND ref_code IS NULL').bind(code, userId).run()
      return (await get())?.ref_code ?? null
    } catch {
      /* the unique index rejected a clash: try another code */
    }
  }
  return null
}

/** Called once, when a brand-new account is created from a sign-in link that carried a code. */
export const creditReferral = async (env: AppEnv, refereeId: string, code: string): Promise<boolean> => {
  if (!REF_RE.test(code)) return false
  const referrer = await env.DB.prepare('SELECT id FROM users WHERE ref_code = ?').bind(code).first<{ id: string }>()
  if (!referrer || referrer.id === refereeId) return false
  const done = await env.DB.prepare('SELECT COUNT(*) AS n FROM referrals WHERE referrer = ? AND days_granted > 0').bind(referrer.id).first<{ n: number }>()
  const days = (done?.n ?? 0) < MAX_REWARDED ? DAYS_PER_REFERRAL : 0
  const ins = await env.DB.prepare('INSERT INTO referrals (referee, referrer, days_granted) VALUES (?, ?, ?) ON CONFLICT (referee) DO NOTHING').bind(refereeId, referrer.id, days).run()
  if (!ins.meta.changes) return false
  await env.DB.prepare('UPDATE users SET referred_by = ? WHERE id = ?').bind(referrer.id, refereeId).run()
  // The new planner always gets their 30 days, even if the referrer has reached the cap.
  // Adds to whatever is left, or starts from now if the credit has run out.
  const extend = (id: string, d: number) => env.DB.prepare(`UPDATE users SET comp_until = datetime(MAX(COALESCE(comp_until, ''), datetime('now')), '+${d} days') WHERE id = ?`).bind(id).run()
  await extend(refereeId, DAYS_PER_REFERRAL)
  if (days) await extend(referrer.id, days)
  return days > 0
}

/** GET — the signed-in user's code and how their referrals are going. */
export const getReferral = async (req: Request, env: AppEnv) => {
  const u = await requireUser(req, env)
  const code = await ensureRefCode(env, u.id)
  const s = await env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(days_granted), 0) AS days FROM referrals WHERE referrer = ?').bind(u.id).first<{ n: number; days: number }>()
  return json({ code, signups: s?.n ?? 0, daysEarned: s?.days ?? 0, compUntil: u.comp_until, paid: !!u.paid, daysPerReferral: DAYS_PER_REFERRAL, cap: MAX_REWARDED })
}
