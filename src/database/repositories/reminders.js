const MAX_ATTEMPTS = 5;

export function createRemindersRepo(db) {
  const q = {
    add: db.prepare('INSERT INTO reminders (chat, jid, text, due_at, created_at) VALUES (?, ?, ?, ?, ?)'),
    due: db.prepare('SELECT * FROM reminders WHERE done = 0 AND due_at <= ? ORDER BY due_at LIMIT 50'),
    done: db.prepare('UPDATE reminders SET done = 1 WHERE id = ?'),
    fail: db.prepare('UPDATE reminders SET attempts = attempts + 1, done = (attempts + 1 >= ?) WHERE id = ?'),
    list: db.prepare('SELECT * FROM reminders WHERE jid = ? AND done = 0 ORDER BY due_at'),
    del: db.prepare('DELETE FROM reminders WHERE id = ? AND jid = ? AND done = 0'),
    countPending: db.prepare('SELECT COUNT(*) AS n FROM reminders WHERE jid = ? AND done = 0'),
  };
  return {
    add: (chat, jid, text, dueAt, now = Date.now()) => Number(q.add.run(chat, jid, text, dueAt, now).lastInsertRowid),
    due: (now = Date.now()) => q.due.all(now),
    markDone: (id) => q.done.run(id),
    markFailed: (id) => q.fail.run(MAX_ATTEMPTS, id),
    list: (jid) => q.list.all(jid),
    remove: (id, jid) => q.del.run(id, jid).changes > 0,
    pendingCount: (jid) => q.countPending.get(jid).n,
  };
}
