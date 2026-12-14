-- Referrals: each account gets a short code; a new account that signs in through someone's link earns them Pro time.
-- comp_until is Pro time we grant ourselves (UTC, "YYYY-MM-DD HH:MM:SS"). It is separate from is_pro, which only Stripe sets.
ALTER TABLE users ADD COLUMN ref_code TEXT;
ALTER TABLE users ADD COLUMN referred_by TEXT;
ALTER TABLE users ADD COLUMN comp_until TEXT;
CREATE UNIQUE INDEX users_ref_code_idx ON users (ref_code) WHERE ref_code IS NOT NULL;

-- The code a visitor arrived with, carried through the emailed sign-in link.
ALTER TABLE login_tokens ADD COLUMN ref TEXT;

CREATE TABLE referrals (
  referee TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  referrer TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  days_granted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX referrals_referrer_idx ON referrals (referrer);
