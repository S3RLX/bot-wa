const parse = (row) => (row ? { ...row, enabled: Boolean(row.enabled), graph: JSON.parse(row.graph) } : null);

export function createWorkflowsRepo(db) {
  const q = {
    list: db.prepare('SELECT * FROM workflows ORDER BY id'),
    get: db.prepare('SELECT * FROM workflows WHERE id = ?'),
    insert: db.prepare('INSERT INTO workflows (name, enabled, graph, created_at, updated_at) VALUES (?, 0, ?, ?, ?)'),
    update: db.prepare('UPDATE workflows SET name = ?, enabled = ?, graph = ?, updated_at = ? WHERE id = ?'),
    del: db.prepare('DELETE FROM workflows WHERE id = ?'),
    run: db.prepare('UPDATE workflows SET runs = runs + 1, last_run = ? WHERE id = ?'),
  };
  return {
    list: () => q.list.all().map(parse),
    get: (id) => parse(q.get.get(id)),
    create(name, graph, now = Date.now()) {
      return Number(q.insert.run(name, JSON.stringify(graph), now, now).lastInsertRowid);
    },
    update(id, { name, enabled, graph }, now = Date.now()) {
      const cur = parse(q.get.get(id));
      if (!cur) return false;
      q.update.run(name ?? cur.name, (enabled ?? cur.enabled) ? 1 : 0, JSON.stringify(graph ?? cur.graph), now, id);
      return true;
    },
    remove: (id) => q.del.run(id).changes > 0,
    touchRun: (id, now = Date.now()) => q.run.run(now, id),
  };
}
