CREATE TABLE notices (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 80),
  body TEXT NOT NULL CHECK (length(body) <= 4000),
  kind TEXT NOT NULL CHECK (kind IN ('notice','deadline','photo')),
  pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0,1)),
  due_at TEXT,
  created_by_member_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  deleted_by_member_id TEXT
);
CREATE TABLE notice_reads (
  notice_id TEXT NOT NULL,
  member_id TEXT NOT NULL,
  read_at TEXT NOT NULL,
  PRIMARY KEY (notice_id, member_id)
);
