/** Urutan migrasi. Versi disimpan di PRAGMA user_version. Jangan ubah migrasi lama, tambahkan yang baru. */
export const migrations = [
  /* 1 */ `
  CREATE TABLE users (
    jid         TEXT PRIMARY KEY,
    name        TEXT NOT NULL DEFAULT '',
    xp          INTEGER NOT NULL DEFAULT 0,
    level       INTEGER NOT NULL DEFAULT 1,
    coins       INTEGER NOT NULL DEFAULT 0,
    messages    INTEGER NOT NULL DEFAULT 0,
    commands    INTEGER NOT NULL DEFAULT 0,
    banned      INTEGER NOT NULL DEFAULT 0,
    last_daily  INTEGER NOT NULL DEFAULT 0,
    last_xp     INTEGER NOT NULL DEFAULT 0,
    afk_since   INTEGER,
    afk_reason  TEXT,
    created_at  INTEGER NOT NULL,
    updated_at  INTEGER NOT NULL
  );
  CREATE INDEX idx_users_xp ON users(xp DESC);
  CREATE INDEX idx_users_coins ON users(coins DESC);

  CREATE TABLE groups (
    jid          TEXT PRIMARY KEY,
    welcome      INTEGER NOT NULL DEFAULT 0,
    antilink     INTEGER NOT NULL DEFAULT 0,
    muted        INTEGER NOT NULL DEFAULT 0,
    welcome_text TEXT,
    goodbye_text TEXT,
    created_at   INTEGER NOT NULL
  );

  CREATE TABLE warnings (
    chat  TEXT NOT NULL,
    jid   TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (chat, jid)
  );

  CREATE TABLE messages (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    msg_id     TEXT,
    chat       TEXT NOT NULL,
    sender     TEXT NOT NULL,
    push_name  TEXT,
    type       TEXT,
    text       TEXT,
    is_group   INTEGER NOT NULL DEFAULT 0,
    is_command INTEGER NOT NULL DEFAULT 0,
    ts         INTEGER NOT NULL
  );
  CREATE INDEX idx_messages_chat_ts ON messages(chat, ts);
  CREATE INDEX idx_messages_ts ON messages(ts);

  CREATE TABLE command_stats (
    command   TEXT PRIMARY KEY,
    uses      INTEGER NOT NULL DEFAULT 0,
    errors    INTEGER NOT NULL DEFAULT 0,
    last_used INTEGER
  );

  CREATE TABLE reminders (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    chat       TEXT NOT NULL,
    jid        TEXT NOT NULL,
    text       TEXT NOT NULL,
    due_at     INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    attempts   INTEGER NOT NULL DEFAULT 0,
    done       INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX idx_reminders_due ON reminders(done, due_at);
  `,

  /* 2 */ `
  CREATE TABLE cache (
    key         TEXT PRIMARY KEY,
    value       TEXT NOT NULL,
    expires_at  INTEGER NOT NULL,
    stale_until INTEGER NOT NULL
  );
  CREATE INDEX idx_cache_stale ON cache(stale_until);
  `,

  /* 3 */ `
  ALTER TABLE users ADD COLUMN streak INTEGER NOT NULL DEFAULT 0;

  CREATE TABLE calls (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    call_id  TEXT,
    jid      TEXT NOT NULL,
    is_video INTEGER NOT NULL DEFAULT 0,
    is_group INTEGER NOT NULL DEFAULT 0,
    action   TEXT NOT NULL,
    ts       INTEGER NOT NULL
  );
  CREATE INDEX idx_calls_jid_ts ON calls(jid, ts);

  CREATE TABLE workflows (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL,
    enabled    INTEGER NOT NULL DEFAULT 0,
    graph      TEXT NOT NULL,
    runs       INTEGER NOT NULL DEFAULT 0,
    last_run   INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  `,
];
