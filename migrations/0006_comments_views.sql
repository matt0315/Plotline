-- Comments left through a share link or a pack, and the organiser's replies.
CREATE TABLE comments (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  -- The link it came through. Viewers of one link never see another link's comments.
  token TEXT NOT NULL,
  -- Who the link is for: "Whole plan" or the pack's audience ("Caterer").
  link TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  -- Which tab they were on when they wrote it (layout, site, run…).
  tab TEXT NOT NULL DEFAULT '',
  -- A reply sits under the comment it answers.
  parent TEXT,
  from_owner INTEGER NOT NULL DEFAULT 0,
  resolved INTEGER NOT NULL DEFAULT 0,
  seen INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX comments_event_idx ON comments (event_id, created_at);
CREATE INDEX comments_token_idx ON comments (token, created_at);

-- How often each link has been opened, so you can tell whether the caterer has looked.
CREATE TABLE link_views (
  token TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  last_at TEXT
);
CREATE INDEX link_views_event_idx ON link_views (event_id);
