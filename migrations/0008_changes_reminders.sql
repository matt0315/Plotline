-- Changes made through links, in order: the client's edits, tasks ticked off by suppliers, and RSVP replies.
-- The organiser's app merges them into the event document, which remembers the last one it has (events.inbox_seq).
CREATE TABLE changes (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id TEXT NOT NULL,
  -- Who made it: the client's name, a supplier, or the guest who replied.
  by_name TEXT NOT NULL DEFAULT '',
  -- JSON, see src/lib/changes.ts
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX changes_event_idx ON changes (event_id, seq);

ALTER TABLE events ADD COLUMN inbox_seq INTEGER NOT NULL DEFAULT 0;

-- Set when checklist reminders are switched on: the organiser's time zone, and the last local day we sent for.
ALTER TABLE events ADD COLUMN remind_tz TEXT;
ALTER TABLE events ADD COLUMN remind_day TEXT;
CREATE INDEX events_remind_idx ON events (remind_tz) WHERE remind_tz IS NOT NULL;

-- Which nudges have gone out, so nobody gets the same one twice. key = task:due date:stage
CREATE TABLE reminders_sent (
  event_id TEXT NOT NULL,
  key TEXT NOT NULL,
  sent_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (event_id, key)
);

-- Everyone we've reminded, with the token in their "stop these emails" link.
CREATE TABLE reminder_people (
  token TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  email TEXT NOT NULL,
  stopped INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (event_id, email)
);
CREATE INDEX reminder_people_email_idx ON reminder_people (email, stopped);
