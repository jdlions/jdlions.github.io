CREATE TABLE operation_checks (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 60),
  checked_at TEXT NOT NULL
);
