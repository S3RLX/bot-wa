import os from 'node:os';
import { DEFAULTS, ENUMS } from '../config/settings.js';
import { nodeCatalog, NODE_TYPES } from '../services/workflow/nodes.js';
import { validateGraph } from '../services/workflow/engine.js';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const PROTECTED = new Set(['cmd', 'set', 'heal', 'help', 'health', 'reload']);
const uniqueCommands = (app) => [...new Set(app.commands.values())];
const int = (v, def, min, max) => Math.min(max, Math.max(min, Number.parseInt(v, 10) || def));

/** Definisi rute REST dashboard. Setiap handler murni: ({params, query, body}) => data. */
export function createApi(app) {
  const cfg = () => app.settings.get();
  const wfRepo = () => app.repos.workflows;
  const route = (method, pattern, handler) => ({ method, pattern, handler });

  const summarize = (w) => ({ id: w.id, name: w.name, enabled: w.enabled, runs: w.runs, lastRun: w.last_run, nodes: w.graph.nodes.length, triggers: w.graph.nodes.filter((n) => NODE_TYPES[n.type]?.category === 'trigger').length, updatedAt: w.updated_at });
  const checkGraph = (graph, enabled) => {
    const errors = validateGraph(graph);
    if (!errors.length && enabled && !graph.nodes.some((n) => NODE_TYPES[n.type]?.category === 'trigger')) errors.push('Workflow aktif butuh minimal satu node pemicu (trigger)');
    if (errors.length) throw new ApiError(400, errors.slice(0, 3).join('; '));
  };

  return [
    route('GET', '/api/overview', () => {
      const m = app.metrics;
      const mem = process.memoryUsage();
      const wfs = wfRepo().list();
      const day = Date.now() - 86_400_000;
      return {
        bot: { name: cfg().botName, connected: app.connected, user: app.sock?.user?.id ?? null, uptime: process.uptime(), mode: cfg().mode, pairing: { qr: Boolean(app.pairing?.qr), code: app.pairing?.code ?? null } },
        system: { rssMb: Math.round(mem.rss / 1048576), heapMb: Math.round(mem.heapUsed / 1048576), node: process.version, platform: `${os.platform()} ${os.arch()}`, cpus: os.cpus().length, load: Number(os.loadavg()[0].toFixed(2)), maxRssMb: cfg().maintenance.maxRssMb },
        counts: { users: app.repos.users.count(), groups: app.repos.groups.count(), messages: app.repos.messages.count(), messages24h: app.repos.messages.countSince(day), commands: uniqueCommands(app).length, workflows: wfs.length, workflowsActive: wfs.filter((w) => w.enabled).length, calls: app.repos.calls.total(), calls24h: app.repos.calls.totalSince(day) },
        series: { messages: m.series('messages'), commands: m.series('commands'), errors: m.series('errors'), calls: m.series('calls'), workflows: m.series('workflows') },
        cache: app.cache.stats(),
        health: app.health.summary(),
        topCommands: app.repos.stats.top(8),
      };
    }),

    route('GET', '/api/logs', ({ query }) => ({ logs: app.logs.last(int(query.limit, 200, 1, 500)) })),

    route('GET', '/api/settings', () => ({ values: cfg(), defaults: DEFAULTS, enums: ENUMS })),
    route('PUT', '/api/settings', ({ body }) => {
      if (typeof body?.path !== 'string') throw new ApiError(400, 'path wajib diisi');
      try {
        const value = typeof body.value === 'string' ? body.value : JSON.stringify(body.value);
        app.settings.set(body.path, value);
      } catch (err) {
        throw new ApiError(400, err.message);
      }
      return { values: cfg() };
    }),

    route('GET', '/api/commands', () => {
      const stats = new Map(app.repos.stats.all().map((s) => [s.command, s]));
      return {
        commands: uniqueCommands(app).map((c) => ({
          name: c.name, aliases: c.aliases ?? [], category: c.category, description: c.description ?? '', usage: c.usage ?? c.name, examples: c.examples ?? [],
          ownerOnly: Boolean(c.ownerOnly), adminOnly: Boolean(c.adminOnly), groupOnly: Boolean(c.groupOnly), cooldown: c.cooldown ?? cfg().defaultCooldown,
          disabled: cfg().disabledCommands.includes(c.name), protected: PROTECTED.has(c.name),
          uses: stats.get(c.name)?.uses ?? 0, errors: stats.get(c.name)?.errors ?? 0, lastUsed: stats.get(c.name)?.last_used ?? null,
          breaker: app.health.isOpen(c.name),
        })).sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name)),
      };
    }),
    route('POST', '/api/commands/toggle', ({ body }) => {
      const cmd = app.commands.get(String(body?.name ?? '').toLowerCase());
      if (!cmd) throw new ApiError(404, 'Command tidak ditemukan');
      if (body.disabled && PROTECTED.has(cmd.name)) throw new ApiError(400, `"${cmd.name}" dilindungi`);
      const set = new Set(cfg().disabledCommands);
      body.disabled ? set.add(cmd.name) : set.delete(cmd.name);
      app.settings.set('disabledCommands', JSON.stringify([...set]));
      return { name: cmd.name, disabled: Boolean(body.disabled) };
    }),

    route('GET', '/api/users', ({ query }) => ({ users: app.repos.users.list({ by: ['xp', 'coins', 'messages'].includes(query.sort) ? query.sort : 'xp', limit: int(query.limit, 50, 1, 200), search: String(query.q ?? '').slice(0, 50) }) })),
    route('POST', '/api/users/ban', ({ body }) => {
      if (typeof body?.jid !== 'string') throw new ApiError(400, 'jid wajib diisi');
      if (!app.repos.users.setBanned(body.jid, Boolean(body.banned))) throw new ApiError(404, 'User tidak ditemukan');
      return { jid: body.jid, banned: Boolean(body.banned) };
    }),
    route('GET', '/api/groups', () => ({ groups: app.repos.groups.list() })),
    route('GET', '/api/messages', ({ query }) => ({ messages: app.repos.messages.recent(int(query.limit, 50, 1, 200), query.chat || null) })),
    route('GET', '/api/calls', () => ({ calls: app.repos.calls.recent(100), total: app.repos.calls.total(), last24h: app.repos.calls.totalSince(Date.now() - 86_400_000), settings: cfg().call })),

    route('GET', '/api/health', () => ({ ...app.health.summary(), maintenance: app.maintenance.last(), cache: app.cache.stats() })),
    route('POST', '/api/heal', async () => ({ report: await app.health.heal() })),
    route('POST', '/api/health/reset', ({ body }) => { app.health.reset(body?.command); return { ok: true }; }),
    route('POST', '/api/cache/clear', ({ body }) => ({ cleared: app.cache.clear(String(body?.prefix ?? '')) })),
    route('POST', '/api/maintenance/run', async () => app.maintenance.run({ reason: 'dashboard' })),

    route('POST', '/api/send', async ({ body }) => {
      if (!app.connected) throw new ApiError(409, 'Bot belum terhubung ke WhatsApp');
      const jid = String(body?.jid ?? '');
      const text = String(body?.text ?? '').trim();
      if (!/^[\w.+-]+@(s\.whatsapp\.net|g\.us|lid)$/.test(jid)) throw new ApiError(400, 'Format JID tidak valid');
      if (!text || text.length > 1000) throw new ApiError(400, 'Teks 1–1000 karakter');
      await app.sock.sendMessage(jid, { text });
      return { sent: true };
    }),

    // ───────── Workflow
    route('GET', '/api/workflows/meta', () => ({ nodes: nodeCatalog(), limits: { maxSteps: cfg().workflows.maxSteps } })),
    route('GET', '/api/workflows/history', () => ({ runs: app.workflows.history() })),
    route('GET', '/api/workflows', () => ({ workflows: wfRepo().list().map(summarize) })),
    route('GET', '/api/workflows/:id', ({ params }) => {
      const w = wfRepo().get(Number(params.id));
      if (!w) throw new ApiError(404, 'Workflow tidak ditemukan');
      return { workflow: w };
    }),
    route('POST', '/api/workflows', ({ body }) => {
      const graph = body?.graph ?? { nodes: [], edges: [] };
      checkGraph(graph, false);
      const name = String(body?.name ?? 'Workflow baru').trim().slice(0, 60) || 'Workflow baru';
      const id = wfRepo().create(name, graph);
      app.workflows.invalidate();
      return { id };
    }),
    route('PUT', '/api/workflows/:id', ({ params, body }) => {
      const id = Number(params.id);
      const cur = wfRepo().get(id);
      if (!cur) throw new ApiError(404, 'Workflow tidak ditemukan');
      const graph = body?.graph ?? cur.graph;
      const enabled = body?.enabled ?? cur.enabled;
      checkGraph(graph, enabled);
      wfRepo().update(id, { name: body?.name === undefined ? undefined : String(body.name).trim().slice(0, 60) || cur.name, enabled, graph });
      app.workflows.invalidate();
      return { workflow: wfRepo().get(id) };
    }),
    route('DELETE', '/api/workflows/:id', ({ params }) => {
      if (!wfRepo().remove(Number(params.id))) throw new ApiError(404, 'Workflow tidak ditemukan');
      app.workflows.invalidate();
      return { deleted: true };
    }),
    route('POST', '/api/workflows/test', async ({ body }) => {
      try {
        return await app.workflows.test(body?.graph, body?.sample ?? {});
      } catch (err) {
        throw new ApiError(400, err.userMessage ?? err.message);
      }
    }),
  ];
}

/** Cocokkan rute berpola /a/:id → { route, params } */
export function matchRoute(routes, method, pathname) {
  for (const r of routes) {
    if (r.method !== method) continue;
    const names = [];
    const re = new RegExp(`^${r.pattern.replace(/:(\w+)/g, (_, n) => { names.push(n); return '([^/]+)'; })}$`);
    const m = pathname.match(re);
    if (m) return { route: r, params: Object.fromEntries(names.map((n, i) => [n, decodeURIComponent(m[i + 1])])) };
  }
  return null;
}
