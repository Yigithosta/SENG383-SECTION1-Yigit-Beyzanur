
-- Core tables for the walking skeleton. Module tables (events, tasks,
-- entries, documents) are added with their own modules (M3-M6).

CREATE TABLE IF NOT EXISTS users (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  name            TEXT    NOT NULL,
  email           TEXT    NOT NULL UNIQUE,
  password_hash   TEXT    NOT NULL,
  role            TEXT    NOT NULL CHECK (role IN ('parent', 'specialist', 'child')),
  specialist_type TEXT    CHECK (specialist_type IN ('teacher', 'psychologist', 'doctor', 'special_education', 'coach')),
  created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
  CHECK ((role = 'specialist') = (specialist_type IS NOT NULL))
);

-- A child profile is owned by a parent and may have its own login (user_id).
CREATE TABLE IF NOT EXISTS children (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  parent_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_id    INTEGER UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  name       TEXT    NOT NULL,
  birth_date TEXT    NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- M2: which specialists the parent has linked to which child.
CREATE TABLE IF NOT EXISTS child_specialists (
  child_id      INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  specialist_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  linked_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (child_id, specialist_id)
);

-- M3: weekly schedule events for a child. Dates are local time, YYYY-MM-DDTHH:MM.
CREATE TABLE IF NOT EXISTS events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  child_id   INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  created_by INTEGER NOT NULL REFERENCES users(id),
  title      TEXT    NOT NULL,
  starts_at  TEXT    NOT NULL,
  ends_at    TEXT    NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- M4: tasks assigned to a child by a parent or linked specialist.
CREATE TABLE IF NOT EXISTS tasks (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  child_id     INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  assigned_by  INTEGER NOT NULL REFERENCES users(id),
  title        TEXT NOT NULL,
  description  TEXT NOT NULL,
  area         TEXT NOT NULL CHECK (
    area IN ('language', 'motor', 'cognitive', 'social_emotional', 'self_care')
  ),
  due_date     TEXT NOT NULL,
  completed_at TEXT DEFAULT NULL,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- M5: dated observation entries written by a linked specialist.
-- updated_at stays NULL until the first edit, so "edited" (FR-M5-04) is
-- updated_at IS NOT NULL. Comparing it with created_at would miss an edit
-- made in the same second, because datetime('now') has one-second precision.
CREATE TABLE IF NOT EXISTS entries (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  child_id      INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  specialist_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entry_date    TEXT    NOT NULL,
  body          TEXT    NOT NULL,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT    DEFAULT NULL
);

-- M6: Documents
CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  child_id INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  uploaded_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (
    mime_type IN ('application/pdf', 'image/png', 'image/jpeg')
  ),
  size_bytes INTEGER NOT NULL CHECK (
    size_bytes > 0 AND size_bytes <= 10485760
  ),
  storage_path TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_documents_child_id
ON documents(child_id);

-- M8 (Appendix A.2): the parent's or a linked specialist's "helpful" or
-- "incorrect" rating of an AI summary. Summaries are generated on request
-- and not stored, so the rated text is kept with the rating.
CREATE TABLE IF NOT EXISTS summary_feedback (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  child_id     INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week_start   TEXT    NOT NULL,
  rating       TEXT    NOT NULL CHECK (rating IN ('helpful', 'incorrect')),
  note         TEXT    DEFAULT NULL,
  summary_text TEXT    NOT NULL,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_summary_feedback_child_id
ON summary_feedback(child_id);
