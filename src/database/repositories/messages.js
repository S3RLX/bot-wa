export function createMessagesRepo(db) {
  const q = {
    insert: db.prepare(`INSERT INTO messages (msg_id, chat, sender, push_name, type, text, is_group, is_command, ts)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    purge: db.prepare('DELETE FROM messages WHERE ts < ?'),
    count: db.prepare('SELECT COUNT(*) AS n FROM messages'),
    since: db.prepare('SELECT COUNT(*) AS n FROM messages WHERE ts >= ?'),
  };
  return {
    log(m) {
      q.insert.run(m.msgId ?? null, m.chat, m.sender, m.pushName ?? '', m.type ?? '', m.text ?? null,
        m.isGroup ? 1 : 0, m.isCommand ? 1 : 0, m.ts ?? Date.now());
    },
    recent(limit = 10, chat = null) {
      return chat
        ? db.prepare('SELECT * FROM messages WHERE chat = ? ORDER BY id DESC LIMIT ?').all(chat, limit)
        : db.prepare('SELECT * FROM messages ORDER BY id DESC LIMIT ?').all(limit);
    },
    purgeOlderThan: (ts) => q.purge.run(ts).changes,
    count: () => q.count.get().n,
    countSince: (ts) => q.since.get(ts).n,
  };
}
