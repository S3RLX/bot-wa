import { h, s, clear, icon, api, toast, ago, switchEl, pill, card, empty, on } from './lib.js';

const W = 224; const HEAD = 40; const SUM = 28; const ROW = 24;
const uid = () => `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const TEMPLATES = [
  { name: 'Auto-reply sapaan', desc: 'Balas "halo" dengan sapaan sesuai jam.', graph: () => {
    const [a, b, c, d] = [uid(), uid(), uid(), uid()];
    return { nodes: [
      { id: a, type: 'trigger.message', x: 40, y: 60, data: { mode: 'contains', pattern: 'halo', scope: 'any', cooldownSec: 10 } },
      { id: b, type: 'cond.time', x: 330, y: 60, data: { from: 5, to: 12 } },
      { id: c, type: 'act.reply', x: 640, y: 20, data: { text: 'Selamat pagi {{msg.pushName}}! ☀️', quote: true } },
      { id: d, type: 'act.reply', x: 640, y: 180, data: { text: 'Halo {{msg.pushName}}! 👋', quote: true } },
    ], edges: [{ id: uid(), from: a, fromPort: 'out', to: b }, { id: uid(), from: b, fromPort: 'true', to: c }, { id: uid(), from: b, fromPort: 'false', to: d }] };
  } },
  { name: 'Sambut anggota baru', desc: 'Kirim ucapan saat ada yang masuk grup.', graph: () => {
    const [a, b] = [uid(), uid()];
    return { nodes: [{ id: a, type: 'trigger.groupJoin', x: 40, y: 60, data: { action: 'add' } }, { id: b, type: 'act.sendTo', x: 340, y: 60, data: { jid: '', text: 'Selamat datang di grup! 🎉 Baca aturan ya.' } }], edges: [{ id: uid(), from: a, fromPort: 'out', to: b }] };
  } },
  { name: 'Perintah !quote (HTTP)', desc: 'Ambil data dari API publik lalu balas.', graph: () => {
    const [a, b, c] = [uid(), uid(), uid()];
    return { nodes: [
      { id: a, type: 'trigger.command', x: 40, y: 60, data: { name: 'fakta', scope: 'any', cooldownSec: 10 } },
      { id: b, type: 'act.http', x: 330, y: 60, data: { url: 'https://uselessfacts.jsph.pl/api/v2/facts/random', saveAs: 'fakta' } },
      { id: c, type: 'act.reply', x: 640, y: 60, data: { text: '💡 {{fakta.text}}', quote: true } },
    ], edges: [{ id: uid(), from: a, fromPort: 'out', to: b }, { id: uid(), from: b, fromPort: 'out', to: c }] };
  } },
];

export async function workflowPage(content, ctx) {
  const id = ctx.params[0];
  return id ? editor(content, ctx, Number(id)) : list(content, ctx);
}

async function list(content, ctx) {
  ctx.setTitle('Workflow', 'Otomasi visual berbasis node');
  ctx.setFlush(false);
  const create = async (name, graph) => { try { const r = await api('/api/workflows', { method: 'POST', body: { name, graph } }); location.hash = `#/workflow/${r.id}`; } catch (e) { toast(e.message, 'err'); } };
  const area = h('div');
  const draw = async () => {
    const { workflows } = await api('/api/workflows');
    clear(area).append(workflows.length
      ? h('div', { class: 'grid g3' }, workflows.map((w) => h('div', { class: 'card tpl', onclick: () => { location.hash = `#/workflow/${w.id}`; } },
        h('div', { class: 'row' }, h('strong', { class: 'grow' }, w.name), switchEl(w.enabled, async (v, el) => { try { await api(`/api/workflows/${w.id}`, { method: 'PUT', body: { enabled: v } }); toast(v ? 'Workflow aktif' : 'Workflow nonaktif', 'ok'); } catch (e) { el.checked = !v; toast(e.message, 'err'); } })),
        h('div', { class: 'row wrap', style: { marginTop: '10px' } }, pill(`${w.nodes} node`), pill(`${w.triggers} pemicu`, 'acc'), pill(`${w.runs}× jalan`, w.runs ? 'ok' : ''), w.lastRun ? pill(ago(w.lastRun)) : null),
        h('div', { class: 'row', style: { marginTop: '12px' } }, h('span', { class: 'grow' }), h('button', { class: 'btn sm danger', onclick: async (e) => { e.stopPropagation(); if (!confirm(`Hapus workflow "${w.name}"?`)) return; await api(`/api/workflows/${w.id}`, { method: 'DELETE' }); draw(); } }, icon('trash', 14), 'Hapus')))))
      : empty('Belum ada workflow. Mulai dari template di bawah.'));
  };
  content.append(h('div', { class: 'row', style: { marginBottom: '14px' } }, h('span', { class: 'muted grow' }, 'Rangkai pemicu → kondisi → aksi. Dijalankan realtime oleh bot.'), h('button', { class: 'btn primary', onclick: () => create('Workflow baru', { nodes: [], edges: [] }) }, icon('plus', 15), 'Workflow baru')),
    area, h('h3', { style: { margin: '26px 0 12px' } }, 'Template'),
    h('div', { class: 'grid g3' }, TEMPLATES.map((t) => h('div', { class: 'card tpl', onclick: () => create(t.name, t.graph()) }, h('strong', null, t.name), h('p', { class: 'muted', style: { margin: '6px 0 0' } }, t.desc)))));
  await draw();
}

async function editor(content, ctx, wfId) {
  ctx.setFlush(true);
  const [{ workflow }, meta] = await Promise.all([api(`/api/workflows/${wfId}`), api('/api/workflows/meta')]);
  ctx.setTitle(workflow.name, 'Editor workflow');
  const catalog = Object.fromEntries(meta.nodes.map((n) => [n.type, n]));
  const graph = structuredClone(workflow.graph);
  let name = workflow.name; let enabled = workflow.enabled; let dirty = false;
  const view = { x: 60, y: 40, k: 1 };
  let sel = null; // {kind:'node'|'edge', id}
  const status = new Map(); // nodeId -> 'ok' | 'err'

  // ── DOM
  const canvas = h('div', { class: 'wf-canvas', tabindex: 0, 'aria-label': 'Kanvas workflow' });
  const world = h('div', { class: 'wf-world' });
  const edgesSvg = s('svg', { class: 'wf-edges' });
  const nodesLayer = h('div');
  world.append(edgesSvg, nodesLayer);
  canvas.append(world, h('div', { class: 'hint' }, 'Seret kanvas untuk geser • scroll untuk zoom • tarik dari titik keluaran ke masukan untuk menyambung • Delete untuk hapus'));
  const zoomBox = h('div', { class: 'zoom' }, [['+', 1.15], ['−', 1 / 1.15], ['⌂', 0]].map(([t, f]) => h('button', { class: 'btn sm', 'aria-label': t === '+' ? 'Perbesar' : t === '−' ? 'Perkecil' : 'Reset tampilan', onclick: () => { if (!f) fitView(); else { view.k = Math.min(1.6, Math.max(0.4, view.k * f)); applyView(); } } }, t)));
  canvas.append(zoomBox);
  const palette = h('div', { class: 'wf-pal' });
  const inspector = h('div', { class: 'wf-ins' });
  const testBox = h('div', { class: 'wf-test' });
  const nameInput = h('input', { class: 'input name', value: name, 'aria-label': 'Nama workflow', oninput: (e) => { name = e.target.value; markDirty(); } });
  const dirtyPill = h('span', { class: 'pill warn', style: { display: 'none' } }, 'Belum disimpan');
  const saveBtn = h('button', { class: 'btn primary', onclick: save }, icon('save', 15), 'Simpan');
  const bar = h('div', { class: 'wf-bar' },
    h('button', { class: 'btn ghost', onclick: () => { location.hash = '#/workflow'; } }, '← Daftar'), nameInput, dirtyPill, h('span', { class: 'grow' }),
    h('label', { class: 'row', style: { gap: '8px' } }, h('span', { class: 'muted' }, 'Aktif'), switchEl(enabled, (v) => { enabled = v; markDirty(); }, 'Aktifkan workflow')),
    h('button', { class: 'btn', onclick: autoLayout }, icon('layout', 15), 'Rapikan'), saveBtn);
  content.append(h('div', { class: 'wf' }, bar, palette, canvas, inspector, testBox));

  const markDirty = () => { dirty = true; dirtyPill.style.display = 'inline-flex'; };
  const nodeById = (i) => graph.nodes.find((n) => n.id === i);
  function fitView() {
    const r = canvas.getBoundingClientRect();
    if (!graph.nodes.length || !r.width) { view.x = 60; view.y = 40; view.k = 1; return applyView(); }
    const minX = Math.min(...graph.nodes.map((n) => n.x)); const maxX = Math.max(...graph.nodes.map((n) => n.x + W));
    const minY = Math.min(...graph.nodes.map((n) => n.y)); const maxY = Math.max(...graph.nodes.map((n) => n.y + 130));
    const k = Math.min(1, (r.width - 80) / (maxX - minX), (r.height - 80) / (maxY - minY));
    view.k = Math.max(0.4, k);
    view.x = (r.width - (maxX - minX) * view.k) / 2 - minX * view.k;
    view.y = (r.height - (maxY - minY) * view.k) / 2 - minY * view.k;
    applyView();
  }
  const applyView = () => { world.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.k})`; };

  // ── geometri port
  const inPos = (n) => [n.x, n.y + 20];
  const outPos = (n, port) => { const outs = catalog[n.type]?.outputs ?? ['out']; return [n.x + W, n.y + HEAD + SUM + 12 + Math.max(0, outs.indexOf(port)) * ROW]; };
  const pathD = ([x1, y1], [x2, y2]) => { const dx = Math.max(50, Math.abs(x2 - x1) / 2); return `M${x1} ${y1}C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`; };

  const summary = (n) => {
    const def = catalog[n.type]; if (!def) return '';
    const parts = def.fields.map((f) => n.data?.[f.key]).filter((v) => v !== undefined && v !== '' && v !== false && v !== true).map(String);
    return parts.slice(0, 2).join(' · ').slice(0, 40) || def.description.slice(0, 40);
  };

  function drawEdges() {
    clear(edgesSvg);
    for (const e of graph.edges) {
      const a = nodeById(e.from); const b = nodeById(e.to); if (!a || !b) continue;
      const d = pathD(outPos(a, e.fromPort ?? 'out'), inPos(b));
      const cls = `wf-edge ${e.fromPort === 'true' ? 't' : e.fromPort === 'false' ? 'f' : ''} ${sel?.kind === 'edge' && sel.id === e.id ? 'sel' : ''}`;
      edgesSvg.append(s('path', { class: cls, d }), s('path', { class: 'wf-edge-hit', d, dataset: { edge: e.id } }));
    }
  }

  function drawNodes() {
    clear(nodesLayer);
    for (const n of graph.nodes) {
      const def = catalog[n.type] ?? { title: n.type, icon: '❓', color: '#888', outputs: [], inputs: 1, fields: [], description: '' };
      const el = h('div', { class: `wf-node ${sel?.kind === 'node' && sel.id === n.id ? 'sel' : ''} ${status.get(n.id) ?? ''}`, dataset: { id: n.id }, style: { transform: `translate(${n.x}px, ${n.y}px)`, left: '0', top: '0', '--c': def.color } },
        h('div', { class: 'wf-head', style: { '--c': def.color } }, h('span', null, def.icon), def.title),
        h('div', { class: 'wf-sum' }, summary(n)),
        def.outputs.map((p) => h('div', { class: `wf-out ${p === 'true' ? 't' : p === 'false' ? 'f' : ''}` }, p === 'out' ? null : h('span', null, p === 'true' ? 'ya' : 'tidak'), h('div', { class: 'wf-port out', dataset: { port: p, node: n.id }, 'aria-label': `Keluaran ${p}` }))),
        def.inputs ? h('div', { class: 'wf-port in', dataset: { node: n.id }, 'aria-label': 'Masukan' }) : null);
      el.style.setProperty('--c', def.color);
      nodesLayer.append(el);
    }
  }
  const redraw = () => { drawNodes(); drawEdges(); };

  // ── palette
  const cats = [['trigger', 'Pemicu'], ['condition', 'Kondisi'], ['action', 'Aksi']];
  cats.forEach(([c, label]) => {
    palette.append(h('h4', null, label));
    meta.nodes.filter((n) => n.category === c).forEach((n) => palette.append(h('button', { class: 'pal-item', title: n.description, style: { '--c': n.color }, onclick: () => addNode(n.type) }, h('i', null, n.icon), n.title)));
  });

  function addNode(type) {
    const rect = canvas.getBoundingClientRect();
    const x = (rect.width / 2 - view.x) / view.k - W / 2 + (Math.random() * 60 - 30);
    const y = (rect.height / 2 - view.y) / view.k - 40 + (Math.random() * 60 - 30);
    const data = Object.fromEntries(catalog[type].fields.filter((f) => f.default !== undefined).map((f) => [f.key, f.default]));
    const n = { id: uid(), type, x: Math.round(x), y: Math.round(y), data };
    graph.nodes.push(n); sel = { kind: 'node', id: n.id }; markDirty(); redraw(); drawInspector();
  }

  // ── inspector
  function drawInspector() {
    clear(inspector);
    if (!sel) {
      inspector.append(h('h4', null, 'Properti'), h('p', { class: 'muted' }, 'Pilih node atau koneksi. Tambah node dari panel kiri.'), h('h4', null, 'Statistik'), h('p', { class: 'sub2' }, `${graph.nodes.length} node · ${graph.edges.length} koneksi`), h('h4', null, 'Variabel template'), h('div', { class: 'sub2', style: { fontSize: '12.5px' } }, ...['{{msg.text}}', '{{msg.pushName}}', '{{user.coins}}', '{{user.level}}', '{{time}}', '{{nama.field}}'].map((t) => h('div', null, h('code', null, t)))));
      return;
    }
    if (sel.kind === 'edge') {
      inspector.append(h('h4', null, 'Koneksi'), h('button', { class: 'btn danger', onclick: deleteSel }, icon('trash', 15), 'Hapus koneksi'));
      return;
    }
    const n = nodeById(sel.id); const def = catalog[n.type];
    inspector.append(h('div', { class: 'row' }, h('span', { style: { fontSize: '20px' } }, def.icon), h('strong', null, def.title)), h('p', { class: 'muted', style: { marginTop: '4px' } }, def.description));
    for (const f of def.fields) {
      const val = n.data?.[f.key] ?? f.default ?? '';
      const set = (v) => { n.data = { ...n.data, [f.key]: v }; markDirty(); status.clear(); const el = nodesLayer.querySelector(`[data-id="${n.id}"] .wf-sum`); if (el) el.textContent = summary(n); };
      let ctl;
      if (f.type === 'select') ctl = h('select', { class: 'input', onchange: (e) => set(e.target.value) }, f.options.map((o) => h('option', { value: o, selected: o === val }, o)));
      else if (f.type === 'checkbox') ctl = switchEl(Boolean(n.data?.[f.key] ?? f.default), (v) => set(v), f.label);
      else if (f.type === 'textarea') ctl = h('textarea', { class: 'input', rows: 4, placeholder: f.placeholder ?? '', oninput: (e) => set(e.target.value) }, val);
      else if (f.type === 'number') ctl = h('input', { class: 'input', type: 'number', value: val, oninput: (e) => set(e.target.value === '' ? '' : Number(e.target.value)) });
      else ctl = h('input', { class: 'input', value: val, placeholder: f.placeholder ?? '', oninput: (e) => set(e.target.value) });
      inspector.append(h('label', { style: { display: 'block', marginTop: '12px' } }, h('div', { class: 'muted', style: { fontSize: '12px', marginBottom: '4px' } }, f.label), ctl));
    }
    inspector.append(h('button', { class: 'btn danger', style: { marginTop: '18px' }, onclick: deleteSel }, icon('trash', 15), 'Hapus node'));
  }

  function deleteSel() {
    if (!sel) return;
    if (sel.kind === 'node') { graph.nodes = graph.nodes.filter((n) => n.id !== sel.id); graph.edges = graph.edges.filter((e) => e.from !== sel.id && e.to !== sel.id); }
    else graph.edges = graph.edges.filter((e) => e.id !== sel.id);
    sel = null; markDirty(); redraw(); drawInspector();
  }

  // ── interaksi
  const toWorld = (ev) => { const r = canvas.getBoundingClientRect(); return [(ev.clientX - r.left - view.x) / view.k, (ev.clientY - r.top - view.y) / view.k]; };
  let drag = null;
  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.target.closest('.zoom')) return;
    const port = ev.target.closest('.wf-port.out');
    const head = ev.target.closest('.wf-head');
    const nodeEl = ev.target.closest('.wf-node');
    const edgeHit = ev.target.closest('.wf-edge-hit');
    canvas.setPointerCapture(ev.pointerId);
    if (port) {
      const n = nodeById(port.dataset.node);
      drag = { type: 'connect', from: n, port: port.dataset.port, temp: s('path', { class: 'wf-edge temp' }) };
      edgesSvg.append(drag.temp);
    } else if (head && nodeEl) {
      const n = nodeById(nodeEl.dataset.id);
      const [wx, wy] = toWorld(ev);
      drag = { type: 'node', n, dx: wx - n.x, dy: wy - n.y, el: nodeEl, moved: false };
      sel = { kind: 'node', id: n.id }; nodesLayer.querySelectorAll('.wf-node').forEach((e) => e.classList.toggle('sel', e === nodeEl)); drawEdges(); drawInspector();
    } else if (nodeEl) {
      sel = { kind: 'node', id: nodeEl.dataset.id }; nodesLayer.querySelectorAll('.wf-node').forEach((e) => e.classList.toggle('sel', e === nodeEl)); drawEdges(); drawInspector();
    } else if (edgeHit) {
      sel = { kind: 'edge', id: edgeHit.dataset.edge }; redraw(); drawInspector();
    } else {
      sel = null; redraw(); drawInspector();
      drag = { type: 'pan', sx: ev.clientX, sy: ev.clientY, vx: view.x, vy: view.y };
      canvas.classList.add('panning');
    }
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    if (drag.type === 'pan') { view.x = drag.vx + ev.clientX - drag.sx; view.y = drag.vy + ev.clientY - drag.sy; applyView(); }
    else if (drag.type === 'node') {
      const [wx, wy] = toWorld(ev);
      drag.n.x = Math.round(wx - drag.dx); drag.n.y = Math.round(wy - drag.dy); drag.moved = true;
      drag.el.style.transform = `translate(${drag.n.x}px, ${drag.n.y}px)`; drawEdges();
    } else if (drag.type === 'connect') {
      const [wx, wy] = toWorld(ev);
      drag.temp.setAttribute('d', pathD(outPos(drag.from, drag.port), [wx, wy]));
    }
  });
  const endDrag = (ev) => {
    if (!drag) return;
    if (drag.type === 'connect') {
      drag.temp.remove();
      const inPort = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('.wf-port.in');
      if (inPort) {
        const to = inPort.dataset.node;
        const dup = graph.edges.some((e) => e.from === drag.from.id && (e.fromPort ?? 'out') === drag.port && e.to === to);
        if (to === drag.from.id) toast('Node tidak bisa terhubung ke dirinya sendiri', 'err');
        else if (!dup) { graph.edges.push({ id: uid(), from: drag.from.id, fromPort: drag.port, to }); markDirty(); status.clear(); redraw(); }
      }
    }
    if (drag.type === 'node' && drag.moved) markDirty();
    canvas.classList.remove('panning');
    drag = null;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const r = canvas.getBoundingClientRect();
    const k2 = Math.min(1.6, Math.max(0.4, view.k * (1 - ev.deltaY * 0.0012)));
    const mx = ev.clientX - r.left; const my = ev.clientY - r.top;
    view.x = mx - ((mx - view.x) / view.k) * k2; view.y = my - ((my - view.y) / view.k) * k2; view.k = k2; applyView();
  }, { passive: false });
  const onKey = (ev) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') { ev.preventDefault(); save(); }
    else if (!typing && (ev.key === 'Delete' || ev.key === 'Backspace')) { ev.preventDefault(); deleteSel(); }
  };
  document.addEventListener('keydown', onKey);

  function autoLayout() {
    const depth = new Map(); const q = graph.nodes.filter((n) => catalog[n.type]?.category === 'trigger').map((n) => { depth.set(n.id, 0); return n.id; });
    for (let i = 0; i < q.length; i++) for (const e of graph.edges.filter((x) => x.from === q[i])) if (!depth.has(e.to)) { depth.set(e.to, depth.get(q[i]) + 1); q.push(e.to); }
    const cols = new Map();
    graph.nodes.forEach((n) => { const d = depth.get(n.id) ?? 0; cols.set(d, [...(cols.get(d) ?? []), n]); });
    for (const [d, ns] of cols) ns.forEach((n, i) => { n.x = 40 + d * 310; n.y = 40 + i * 150; });
    markDirty(); redraw(); fitView();
  }

  async function save() {
    try {
      const r = await api(`/api/workflows/${wfId}`, { method: 'PUT', body: { name, enabled, graph } });
      dirty = false; dirtyPill.style.display = 'none'; ctx.setTitle(r.workflow.name, 'Editor workflow'); toast('Workflow tersimpan', 'ok');
    } catch (e) { toast(e.message, 'err'); }
  }

  // ── panel uji
  function drawTest() {
    const type = h('select', { class: 'input', style: { width: 'auto' }, 'aria-label': 'Jenis event' }, [['message', 'Pesan'], ['command', 'Perintah'], ['groupJoin', 'Anggota masuk'], ['call', 'Panggilan'], ['schedule', 'Jadwal']].map(([v, l]) => h('option', { value: v }, l)));
    const text = h('input', { class: 'input', style: { flex: '1 1 220px', width: 'auto' }, placeholder: 'Isi pesan / argumen perintah, mis. "halo" atau "fakta"', 'aria-label': 'Teks uji' });
    const cmd = h('input', { class: 'input', style: { width: '130px' }, placeholder: 'nama perintah', 'aria-label': 'Nama perintah uji' });
    const grp = h('label', { class: 'row', style: { gap: '6px' } }, h('input', { type: 'checkbox' }), 'grup');
    const result = h('div', { style: { marginTop: '10px' } });
    const run = h('button', { class: 'btn primary', onclick: async () => {
      status.clear(); redraw();
      try {
        const r = await api('/api/workflows/test', { method: 'POST', body: { graph, sample: { type: type.value, text: text.value, command: cmd.value, isGroup: grp.querySelector('input').checked } } });
        clear(result);
        if (!r.matched) { result.append(h('p', { class: 'muted' }, 'Tidak ada pemicu yang cocok dengan event ini.')); return; }
        for (const run of r.runs) {
          run.trace.forEach((t) => status.set(t.node, t.ok ? 'ok' : 'err'));
          result.append(h('div', { class: 'row', style: { marginTop: '6px' } }, pill(run.ok ? 'Berhasil' : 'Gagal', run.ok ? 'ok' : 'err'), h('span', { class: 'muted' }, `${run.steps} langkah · ${run.ms} ms`), run.error ? h('span', { class: 'sub2' }, run.error) : null));
          run.trace.forEach((t) => result.append(h('div', { class: 'trace' }, h('span', null, t.ok ? '✅' : '❌'), h('span', null, catalog[t.type]?.title ?? t.type, t.port && t.port !== 'out' ? h('span', { class: 'muted' }, ` → ${t.port}`) : null), h('span', { class: 'muted' }, `${t.ms} ms`), t.output !== undefined || t.error ? h('div', { class: 'o' }, t.error ?? (typeof t.output === 'string' ? t.output : JSON.stringify(t.output))) : null)));
          if (run.effects.length) result.append(h('h4', { class: 'muted', style: { margin: '10px 0 4px' } }, 'Yang akan dikirim bot (simulasi)'), ...run.effects.map((e) => h('div', { class: 'trace' }, h('span', null, { reply: '↩️', react: '😀', image: '🖼️', sendTo: '📤', coins: '💰', log: '🧾' }[e.kind] ?? '•'), h('span', { class: 'sub2' }, e.args.filter((a) => typeof a !== 'object').join(' · ')))));
        }
        redraw();
      } catch (e) { toast(e.message, 'err'); }
    } }, icon('play', 14), 'Uji workflow');
    clear(testBox).append(h('div', { class: 'row wrap' }, h('strong', null, 'Uji coba'), h('span', { class: 'muted' }, 'simulasi: pesan tidak benar-benar dikirim'), h('span', { class: 'grow' }), type, cmd, text, grp, run), result);
  }

  redraw(); drawInspector(); drawTest();
  requestAnimationFrame(fitView);
  const offWf = on('workflow', (w) => { if (w.id === wfId) toast(`Workflow berjalan: ${w.ok ? 'sukses' : w.error}`, w.ok ? 'ok' : 'err'); });
  return () => { document.removeEventListener('keydown', onKey); offWf(); };
}
