-- Una sola riga: le squadre come JSON. `version` evita che due admin si sovrascrivano.
CREATE TABLE teams_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  version INTEGER NOT NULL,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL
);
INSERT INTO teams_state VALUES (1, 0, '{"teams":[],"removedIds":[]}', '', '');

-- I file stanno in R2 sotto images/<id>; in attesa finché un altro admin non approva.
CREATE TABLE images (
  id TEXT PRIMARY KEY,
  mime TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved')),
  uploaded_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  reviewed_by TEXT,
  reviewed_at TEXT
);

-- Chi ha fatto cosa. Niente nomi dei giocatori: resta anche quando una foto si cancella.
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL
);
