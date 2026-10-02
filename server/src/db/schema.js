/** 建表 DDL：幂等（IF NOT EXISTS），通过 meta.schema_version 记录版本 */
function buildSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS children (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      gender TEXT NOT NULL DEFAULT 'male' CHECK (gender IN ('male','female')),
      birthday TEXT NOT NULL,
      blood_type TEXT DEFAULT '',
      height_baseline REAL,
      weight_baseline REAL,
      avatar_thumb TEXT DEFAULT '',
      note TEXT DEFAULT '',
      sort_order INTEGER DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      child_id INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      content TEXT DEFAULT '',
      event_date TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'other'
        CHECK (category IN ('growth','health','first_time','travel','funny','other')),
      tags TEXT DEFAULT '[]',
      milestone_key TEXT DEFAULT '',
      template_key TEXT DEFAULT '',
      created_by TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE INDEX IF NOT EXISTS idx_events_child_date ON events(child_id, event_date DESC);
    CREATE INDEX IF NOT EXISTS idx_events_child_id ON events(child_id, id DESC);

    CREATE TABLE IF NOT EXISTS albums (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      child_id INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      cover_photo_id INTEGER,
      sort_order INTEGER DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE INDEX IF NOT EXISTS idx_albums_child ON albums(child_id);

    CREATE TABLE IF NOT EXISTS photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      child_id INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
      album_id INTEGER REFERENCES albums(id) ON DELETE SET NULL,
      event_id INTEGER REFERENCES events(id) ON DELETE SET NULL,
      filename TEXT NOT NULL,
      thumb_filename TEXT NOT NULL,
      shot_at TEXT DEFAULT '',
      width INTEGER DEFAULT 0,
      height INTEGER DEFAULT 0,
      size INTEGER DEFAULT 0,
      mime TEXT DEFAULT 'image/jpeg',
      tags TEXT DEFAULT '[]',
      note TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE INDEX IF NOT EXISTS idx_photos_child_shot ON photos(child_id, shot_at DESC);
    CREATE INDEX IF NOT EXISTS idx_photos_event ON photos(event_id);
    CREATE INDEX IF NOT EXISTS idx_photos_album ON photos(album_id);

    CREATE TABLE IF NOT EXISTS growth_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      child_id INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
      measure_date TEXT NOT NULL,
      height_cm REAL,
      weight_kg REAL,
      head_cm REAL,
      note TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS uq_growth_child_date ON growth_records(child_id, measure_date);

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      kind TEXT NOT NULL DEFAULT 'audio' CHECK (kind IN ('audio')),
      filename TEXT NOT NULL,
      mime TEXT DEFAULT 'audio/webm',
      size INTEGER DEFAULT 0,
      duration REAL,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE INDEX IF NOT EXISTS idx_att_event ON attachments(event_id);

    CREATE TABLE IF NOT EXISTS share_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token TEXT NOT NULL UNIQUE,
      child_id INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
      created_by TEXT DEFAULT '',
      note TEXT DEFAULT '',
      expires_at TEXT,
      revoked INTEGER NOT NULL DEFAULT 0,
      view_count INTEGER NOT NULL DEFAULT 0,
      last_viewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE INDEX IF NOT EXISTS idx_share_child ON share_tokens(child_id);

    CREATE TABLE IF NOT EXISTS milestone_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      child_id INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
      milestone_key TEXT NOT NULL,
      done_date TEXT,
      note TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS uq_ms_child_key ON milestone_records(child_id, milestone_key);

    CREATE TABLE IF NOT EXISTS qa_custom (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      age_range TEXT NOT NULL,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE INDEX IF NOT EXISTS idx_qa_range ON qa_custom(age_range);
  `);

  // schema 版本记录
  const row = db.exec("SELECT value FROM meta WHERE key='schema_version'");
  if (!row.length) {
    db.run("INSERT INTO meta(key, value) VALUES ('schema_version', '1')");
  }
}

module.exports = { buildSchema };
