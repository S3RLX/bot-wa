import { createRing } from '../../core/bus.js';
import { Cooldowns } from '../../lib/rateLimiter.js';
import { UserError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import { sleep } from '../../lib/utils.js';
import { NODE_TYPES } from './nodes.js';
import { safeFetchJson } from './net.js';

const LIMITS = { nodes: 100, edges: 300, dataBytes: 10_000, visitsPerNode: 5, depth: 30 };

/** Validasi struktur graph dari editor. Mengembalikan daftar error (kosong = valid). */
export function validateGraph(graph, types = NODE_TYPES) {
  const errors = [];
  if (!graph || !Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) return ['Graph harus berisi nodes[] dan edges[]'];
  if (graph.nodes.length > LIMITS.nodes) errors.push(`Maksimal ${LIMITS.nodes} node`);
  if (graph.edges.length > LIMITS.edges) errors.push(`Maksimal ${LIMITS.edges} koneksi`);
  const ids = new Map();
  for (const n of graph.nodes) {
    if (typeof n.id !== 'string' || !/^[\w-]{1,40}$/.test(n.id)) { errors.push(`ID node tidak valid: ${String(n.id).slice(0, 20)}`); continue; }
    if (ids.has(n.id)) errors.push(`ID node ganda: ${n.id}`);
    ids.set(n.id, n);
    if (!types[n.type]) errors.push(`Tipe node tidak dikenal: ${n.type}`);
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) errors.push(`Posisi node ${n.id} tidak valid`);
    if (n.data !== undefined && (typeof n.data !== 'object' || n.data === null || Array.isArray(n.data))) errors.push(`Data node ${n.id} harus object`);
    else if (JSON.stringify(n.data ?? {}).length > LIMITS.dataBytes) errors.push(`Data node ${n.id} terlalu besar`);
  }
  for (const e of graph.edges) {
    const from = ids.get(e.from);
    const to = ids.get(e.to);
    if (!from || !to) { errors.push('Koneksi merujuk node yang tidak ada'); continue; }
    if (e.from === e.to) errors.push(`Node ${e.from} tidak boleh terhubung ke dirinya sendiri`);
    if (types[to.type] && types[to.type].inputs === 0) errors.push(`Node "${types[to.type].title}" tidak punya input`);
    const outs = types[from.type]?.outputs ?? [];
    if (!outs.includes(e.fromPort ?? 'out')) errors.push(`Node "${types[from.type]?.title}" tidak punya keluaran "${e.fromPort}"`);
  }
  return errors;
}

const dayParts = (tz, date = new Date()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(date).map((x) => [x.type, x.value]));
  return { hour: Number(p.hour), time: `${p.hour}:${p.minute}`, date: `${p.year}-${p.month}-${p.day}` };
};

/**
 * Mesin workflow: event → trigger yang cocok → telusuri graph (DFS) → jejak langkah.
 * Aman: batas langkah, batas kunjungan per node (anti-loop), cooldown per trigger, HTTP dengan guard SSRF.
 */
export function createWorkflowEngine({ app, types = NODE_TYPES, now = Date.now, sleepFn = sleep, random = Math.random, fetchJson }) {
  const cfg = () => app.settings.get();
  const cooldowns = new Cooldowns();
  const lastSchedule = new Map();
  const pending = new Set();
  const history = createRing(50);
  let cache = null;

  const list = () => (cache ??= app.repos.workflows.list());

  function makeIo(event, ctx) {
    const send = (jid, text) => {
      const to = jid || event.chat;
      if (!to) throw new UserError('Tidak ada chat tujuan.');
      return app.sock.sendMessage(to, { text });
    };
    return {
      reply: (text, { quote = true } = {}) => (ctx ? ctx.reply(text, { quoted: quote }) : send(event.chat, text)),
      react: (emoji) => { if (!ctx) throw new UserError('Node reaksi butuh pesan pemicu.'); return ctx.react(emoji); },
      sendImage: (url, caption) => {
        if (ctx) return ctx.sendImage(url, caption);
        return app.sock.sendMessage(event.chat, { image: { url }, caption });
      },
      sendTo: send,
      addCoins: async (n) => { if (!event.userId) throw new UserError('Tidak ada pengguna pemicu.'); app.repos.users.addCoins(event.userId, n); },
      fetchJson: (url) => (fetchJson ?? safeFetchJson)(url, { timeoutMs: cfg().workflows.httpTimeoutMs, fetchImpl: app.fetchImpl }),
      sleep: sleepFn,
      log: (text) => logger.info(`[workflow] ${String(text).slice(0, 200)}`),
    };
  }

  /** IO simulasi: efek dicatat, tidak dikirim (kecuali GET HTTP yang bersifat baca-saja). */
  function makeDryIo(event, effects) {
    const rec = (kind) => async (...a) => { effects.push({ kind, args: a.map((x) => (typeof x === 'string' ? x.slice(0, 200) : x)) }); };
    return {
      reply: rec('reply'), react: rec('react'), sendImage: rec('image'), sendTo: rec('sendTo'), addCoins: rec('coins'), log: (t) => effects.push({ kind: 'log', args: [String(t)] }),
      fetchJson: (url) => (cfg().workflows.allowHttp ? (fetchJson ?? safeFetchJson)(url, { timeoutMs: cfg().workflows.httpTimeoutMs, fetchImpl: app.fetchImpl }) : Promise.resolve({ dryRun: true })),
      sleep: async () => {},
    };
  }

  function makeState(event, io) {
    const tz = cfg().timezone;
    const st = {
      event, vars: {},
      random,
      hour: () => dayParts(tz).hour,
      scope() {
        const user = event.userId ? app.repos.users.get(event.userId) : null;
        const t = dayParts(tz);
        return {
          ...st.vars,
          msg: { text: event.text ?? '', pushName: event.pushName ?? '', from: event.chat ?? '', isGroup: Boolean(event.isGroup) },
          event: { type: event.type, command: event.command ?? '', args: event.args ?? '', action: event.action ?? '' },
          user: user ? { name: user.name, coins: user.coins, xp: user.xp, level: user.level } : (event.dryUser ?? {}),
          time: t.time, date: t.date,
        };
      },
    };
    return st;
  }

  /** Jalankan satu trigger: telusuri graph mulai dari node trigger. */
  async function execute(wf, trigger, event, { ctx = null, dryRun = false } = {}) {
    const effects = [];
    const io = dryRun ? makeDryIo(event, effects) : makeIo(event, ctx);
    const st = makeState(event, io);
    const { nodes, edges } = wf.graph;
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const next = new Map();
    for (const e of edges) {
      const k = `${e.from}:${e.fromPort ?? 'out'}`;
      (next.get(k) ?? next.set(k, []).get(k)).push(e.to);
    }
    const trace = [{ node: trigger.id, type: trigger.type, ok: true, port: 'out', ms: 0 }];
    const visits = new Map();
    let steps = 0;
    const maxSteps = cfg().workflows.maxSteps;
    const started = now();

    async function visit(id, depth) {
      if (depth > LIMITS.depth) throw new Error('Kedalaman graph melebihi batas');
      if (++steps > maxSteps) throw new Error(`Batas ${maxSteps} langkah tercapai (kemungkinan loop)`);
      const n = (visits.get(id) ?? 0) + 1;
      visits.set(id, n);
      if (n > LIMITS.visitsPerNode) throw new Error(`Node ${id} dikunjungi terlalu sering (loop?)`);
      const node = byId.get(id);
      const def = types[node.type];
      const t0 = now();
      let res;
      try {
        res = await def.run(node.data ?? {}, st, io);
      } catch (err) {
        trace.push({ node: id, type: node.type, ok: false, error: err.userMessage ?? err.message, ms: now() - t0 });
        throw err;
      }
      trace.push({ node: id, type: node.type, ok: true, port: res.port, output: res.output === undefined ? undefined : typeof res.output === 'string' ? res.output.slice(0, 200) : res.output, ms: now() - t0 });
      if (res.stop) return;
      for (const to of next.get(`${id}:${res.port}`) ?? []) await visit(to, depth + 1);
    }

    let error = null;
    try {
      for (const to of next.get(`${trigger.id}:out`) ?? []) await visit(to, 1);
    } catch (err) {
      error = err.userMessage ?? err.message;
      if (!(err instanceof UserError)) logger.warn({ err }, `Workflow "${wf.name}" error`);
    }
    return { workflow: wf.id, name: wf.name, trigger: trigger.id, ok: !error, error, ms: now() - started, trace, effects, steps };
  }

  async function runMatched(wf, trigger, event, ctx) {
    const result = await execute(wf, trigger, event, { ctx });
    app.repos.workflows.touchRun(wf.id, now());
    const entry = { ts: now(), ...result, effects: undefined };
    history.push(entry);
    app.bus?.emit('workflow', { id: wf.id, name: wf.name, ok: result.ok, error: result.error, ms: result.ms, ts: now() });
    app.metrics?.inc('workflows');
    return result;
  }

  const engine = {
    invalidate() { cache = null; },
    history: () => history.toArray().reverse(),

    /** Kirim event ke semua workflow aktif yang triggernya cocok. */
    dispatch(event, ctx = null) {
      if (!cfg().workflows.enabled) return Promise.resolve([]);
      const jobs = [];
      for (const wf of list()) {
        if (!wf.enabled) continue;
        for (const node of wf.graph.nodes) {
          const def = types[node.type];
          if (def?.category !== 'trigger' || !def.match(node.data ?? {}, event, node)) continue;
          const cd = Number(node.data?.cooldownSec ?? 0);
          if (cd > 0 && cooldowns.use(`${wf.id}:${node.id}:${event.chat ?? ''}`, cd * 1000, now())) continue;
          jobs.push(runMatched(wf, node, event, ctx).catch((err) => { logger.error({ err }, 'Workflow gagal'); return { ok: false, error: err.message }; }));
        }
      }
      const all = Promise.all(jobs);
      pending.add(all);
      all.finally(() => pending.delete(all)).catch(() => {});
      return all;
    },

    /** Tunggu semua workflow yang sedang berjalan (untuk tes / shutdown). */
    async idle() { while (pending.size) await Promise.allSettled([...pending]); },

    /** Picu trigger jadwal yang sudah jatuh tempo. Dipanggil berkala oleh scheduler. */
    async tickSchedules() {
      if (!app.connected || !cfg().workflows.enabled) return;
      for (const wf of list()) {
        if (!wf.enabled) continue;
        for (const node of wf.graph.nodes) {
          if (node.type !== 'trigger.schedule') continue;
          const key = `${wf.id}:${node.id}`;
          const every = Math.max(1, Number(node.data?.everyMin) || 60) * 60_000;
          const last = lastSchedule.get(key);
          if (last === undefined) { lastSchedule.set(key, now()); continue; }
          if (now() - last < every) continue;
          lastSchedule.set(key, now());
          await engine.dispatch({ type: 'schedule', nodeId: node.id, chat: node.data?.chat || null });
        }
      }
    },

    /** Uji graph (belum tentu tersimpan) dengan IO simulasi. */
    async test(graph, sample = {}) {
      const errors = validateGraph(graph, types);
      if (errors.length) throw new UserError(`Graph tidak valid: ${errors[0]}`);
      const event = {
        type: sample.type ?? 'message', text: sample.text ?? '', pushName: sample.pushName ?? 'Tester',
        chat: sample.chat ?? 'test@s.whatsapp.net', isGroup: Boolean(sample.isGroup), isOwner: Boolean(sample.isOwner),
        userId: null, dryUser: { name: sample.pushName ?? 'Tester', coins: 100, xp: 0, level: 1 },
        command: sample.type === 'command' ? String(sample.command ?? sample.text ?? '').split(/\s+/)[0].toLowerCase() : undefined,
        args: sample.type === 'command' ? String(sample.text ?? '').split(/\s+/).slice(1).join(' ') : undefined,
        action: sample.action ?? 'add',
      };
      const wf = { id: 0, name: 'tes', graph };
      const runs = [];
      for (const node of graph.nodes) {
        const def = types[node.type];
        if (def?.category !== 'trigger') continue;
        const ev = { ...event, nodeId: node.id };
        if (!def.match(node.data ?? {}, ev, node)) continue;
        runs.push(await execute(wf, node, ev, { dryRun: true }));
      }
      return { matched: runs.length, runs };
    },
  };
  return engine;
}
