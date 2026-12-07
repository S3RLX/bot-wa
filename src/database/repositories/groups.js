const FLAGS = new Set(['welcome', 'antilink', 'muted']);
const TEXTS = new Set(['welcome_text', 'goodbye_text']);

export function createGroupsRepo(db) {
  const q = {
    ensure: db.prepare('INSERT OR IGNORE INTO groups (jid, created_at) VALUES (?, ?)'),
    get: db.prepare('SELECT * FROM groups WHERE jid = ?'),
    warn: db.prepare(`INSERT INTO warnings (chat, jid, count) VALUES (?, ?, 1)
      ON CONFLICT(chat, jid) DO UPDATE SET count = count + 1`),
    getWarn: db.prepare('SELECT count FROM warnings WHERE chat = ? AND jid = ?'),
    warnCount: (chat, jid) => q.getWarn.get(chat, jid)?.count ?? 0,
    resetWarn: db.prepare('DELETE FROM warnings WHERE chat = ? AND jid = ?'),
  };
  const list = db.prepare('SELECT * FROM groups ORDER BY created_at DESC');
  const count = db.prepare('SELECT COUNT(*) AS n FROM groups');
  return {
    list: () => list.all(),
    count: () => count.get().n,
    ensure(jid, now = Date.now()) {
      q.ensure.run(jid, now);
      return q.get.get(jid);
    },
    get: (jid) => q.get.get(jid),
    setFlag(jid, field, value) {
      if (!FLAGS.has(field)) throw new Error('Field tidak valid');
      db.prepare(`UPDATE groups SET ${field} = ? WHERE jid = ?`).run(value ? 1 : 0, jid);
    },
    setText(jid, field, text) {
      if (!TEXTS.has(field)) throw new Error('Field tidak valid');
      db.prepare(`UPDATE groups SET ${field} = ? WHERE jid = ?`).run(text, jid);
    },
    warn(chat, jid) {
      q.warn.run(chat, jid);
      return q.getWarn.get(chat, jid).count;
    },
    warnCount: (chat, jid) => q.getWarn.get(chat, jid)?.count ?? 0,
    resetWarn: (chat, jid) => q.resetWarn.run(chat, jid),
  };
}
