export function createCallsRepo(db) {
  const q = {
    add: db.prepare('INSERT INTO calls (call_id, jid, is_video, is_group, action, ts) VALUES (?, ?, ?, ?, ?, ?)'),
    since: db.prepare('SELECT COUNT(*) AS n FROM calls WHERE jid = ? AND ts >= ?'),
    total: db.prepare('SELECT COUNT(*) AS n FROM calls'),
    totalSince: db.prepare('SELECT COUNT(*) AS n FROM calls WHERE ts >= ?'),
    recent: db.prepare('SELECT * FROM calls ORDER BY id DESC LIMIT ?'),
  };
  return {
    add: (c) => q.add.run(c.callId ?? null, c.jid, c.isVideo ? 1 : 0, c.isGroup ? 1 : 0, c.action, c.ts ?? Date.now()),
    countSince: (jid, ts) => q.since.get(jid, ts).n,
    total: () => q.total.get().n,
    totalSince: (ts) => q.totalSince.get(ts).n,
    recent: (limit = 50) => q.recent.all(limit),
  };
}
