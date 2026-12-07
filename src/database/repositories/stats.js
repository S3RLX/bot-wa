export function createStatsRepo(db) {
  const record = db.prepare(`INSERT INTO command_stats (command, uses, errors, last_used) VALUES (?, 1, ?, ?)
    ON CONFLICT(command) DO UPDATE SET uses = uses + 1, errors = errors + excluded.errors, last_used = excluded.last_used`);
  const top = db.prepare('SELECT command, uses, errors FROM command_stats ORDER BY uses DESC LIMIT ?');
  const all = db.prepare('SELECT command, uses, errors, last_used FROM command_stats');
  return {
    all: () => all.all(),
    record: (command, ok = true, now = Date.now()) => record.run(command, ok ? 0 : 1, now),
    top: (limit = 5) => top.all(limit),
  };
}
