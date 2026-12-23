-- One class is a list of events. Names are whatever the visitor typed; classes are deleted after a day.
CREATE TABLE IF NOT EXISTS classes (code TEXT PRIMARY KEY, teacher_hash TEXT NOT NULL, sample_at INTEGER, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS students (class TEXT NOT NULL, id TEXT NOT NULL, token_hash TEXT NOT NULL, PRIMARY KEY (class, id));
CREATE TABLE IF NOT EXISTS events (seq INTEGER PRIMARY KEY AUTOINCREMENT, class TEXT NOT NULL, at INTEGER NOT NULL, student TEXT NOT NULL, data TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS events_by_class ON events (class, seq);
CREATE TABLE IF NOT EXISTS hits (key TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (key, day));
CREATE TABLE IF NOT EXISTS spend (day TEXT PRIMARY KEY, usd REAL NOT NULL);
