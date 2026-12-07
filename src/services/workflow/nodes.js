import { render } from '../../lib/template.js';
import { pick } from '../../lib/utils.js';
import { UserError } from '../../lib/errors.js';

const MAX_DELAY_MS = 10_000;

const f = {
  text: (key, label, extra = {}) => ({ key, label, type: 'text', ...extra }),
  area: (key, label, extra = {}) => ({ key, label, type: 'textarea', ...extra }),
  num: (key, label, extra = {}) => ({ key, label, type: 'number', ...extra }),
  sel: (key, label, options, def) => ({ key, label, type: 'select', options, default: def ?? options[0] }),
  chk: (key, label, def = false) => ({ key, label, type: 'checkbox', default: def }),
};

const scopeOk = (scope, ev) => scope === 'any' || !scope || (scope === 'group' ? ev.isGroup : !ev.isGroup);

function matchText(mode, pattern, text) {
  const t = String(text ?? '').slice(0, 500).toLowerCase();
  const p = String(pattern ?? '').toLowerCase();
  switch (mode) {
    case 'any': return true;
    case 'contains': return p ? t.includes(p) : true;
    case 'startsWith': return t.startsWith(p);
    case 'exact': return t === p;
    case 'regex': {
      if (!pattern || pattern.length > 100) return false;
      try { return new RegExp(pattern, 'i').test(String(text ?? '').slice(0, 500)); } catch { return false; }
    }
    default: return false;
  }
}

/** Registry node. `run`/`match` dipakai engine; sisanya (title, fields, ...) dikirim ke editor dashboard. */
export const NODE_TYPES = {
  // ───────── Trigger
  'trigger.message': {
    category: 'trigger', title: 'Pesan masuk', icon: '💬', color: '#8b7cff', inputs: 0, outputs: ['out'],
    description: 'Dijalankan saat ada pesan yang cocok (bukan perintah).',
    fields: [f.sel('mode', 'Cocokkan', ['any', 'contains', 'startsWith', 'exact', 'regex'], 'contains'), f.text('pattern', 'Teks / regex', { placeholder: 'mis. halo' }), f.sel('scope', 'Lingkup', ['any', 'group', 'private']), f.chk('includeCommands', 'Termasuk pesan perintah'), f.num('cooldownSec', 'Cooldown per chat (detik)', { default: 5 })],
    match: (d, ev) => (ev.type === 'message' || (ev.type === 'command' && d.includeCommands)) && scopeOk(d.scope, ev) && matchText(d.mode ?? 'contains', d.pattern, ev.text),
  },
  'trigger.command': {
    category: 'trigger', title: 'Perintah kustom', icon: '⌨️', color: '#8b7cff', inputs: 0, outputs: ['out'],
    description: 'Perintah buatanmu, mis. !promo (tanpa prefix di kolom nama).',
    fields: [f.text('name', 'Nama perintah', { placeholder: 'promo' }), f.sel('scope', 'Lingkup', ['any', 'group', 'private']), f.num('cooldownSec', 'Cooldown per chat (detik)', { default: 5 })],
    match: (d, ev) => ev.type === 'command' && Boolean(d.name) && ev.command === String(d.name).toLowerCase().replace(/^[^\w]+/, '') && scopeOk(d.scope, ev),
  },
  'trigger.groupJoin': {
    category: 'trigger', title: 'Anggota grup', icon: '👋', color: '#8b7cff', inputs: 0, outputs: ['out'],
    description: 'Saat anggota masuk / keluar grup.',
    fields: [f.sel('action', 'Peristiwa', ['add', 'remove'])],
    match: (d, ev) => ev.type === 'groupJoin' && ev.action === (d.action ?? 'add'),
  },
  'trigger.call': {
    category: 'trigger', title: 'Panggilan masuk', icon: '📞', color: '#8b7cff', inputs: 0, outputs: ['out'],
    description: 'Saat ada yang menelepon bot (setelah ditolak).',
    fields: [],
    match: (_d, ev) => ev.type === 'call',
  },
  'trigger.schedule': {
    category: 'trigger', title: 'Jadwal', icon: '⏰', color: '#8b7cff', inputs: 0, outputs: ['out'],
    description: 'Berjalan tiap N menit. Gunakan node "Kirim ke" untuk mengirim pesan.',
    fields: [f.num('everyMin', 'Setiap (menit)', { default: 60 }), f.text('chat', 'JID tujuan (opsional)', { placeholder: '6281...@s.whatsapp.net atau ...@g.us' })],
    match: (_d, ev, node) => ev.type === 'schedule' && ev.nodeId === node.id,
  },

  // ───────── Kondisi (dua keluaran: true / false)
  'cond.text': {
    category: 'condition', title: 'Cek teks', icon: '🔎', color: '#f5a524', inputs: 1, outputs: ['true', 'false'],
    description: 'Bandingkan teks pesan / nama / argumen.',
    fields: [f.sel('source', 'Sumber', ['text', 'name', 'command', 'args']), f.sel('op', 'Operator', ['contains', 'notContains', 'equals', 'startsWith', 'endsWith', 'regex']), f.text('value', 'Nilai')],
    run: async (d, st) => {
      const src = { text: st.event.text, name: st.event.pushName, command: st.event.command, args: st.event.args }[d.source ?? 'text'] ?? '';
      const val = render(d.value, st.scope());
      const a = String(src).slice(0, 500).toLowerCase();
      const b = val.toLowerCase();
      const ok = { contains: a.includes(b), notContains: !a.includes(b), equals: a === b, startsWith: a.startsWith(b), endsWith: a.endsWith(b), regex: matchText('regex', val, src) }[d.op ?? 'contains'];
      return { port: ok ? 'true' : 'false', output: ok };
    },
  },
  'cond.is': {
    category: 'condition', title: 'Cek pengirim / chat', icon: '🧭', color: '#f5a524', inputs: 1, outputs: ['true', 'false'],
    description: 'Apakah chat grup / pribadi / pengirim owner?',
    fields: [f.sel('check', 'Periksa', ['group', 'private', 'owner'])],
    run: async (d, st) => {
      const ok = { group: st.event.isGroup, private: !st.event.isGroup, owner: st.event.isOwner }[d.check ?? 'group'];
      return { port: ok ? 'true' : 'false', output: Boolean(ok) };
    },
  },
  'cond.time': {
    category: 'condition', title: 'Rentang jam', icon: '🕒', color: '#f5a524', inputs: 1, outputs: ['true', 'false'],
    description: 'True bila jam sekarang (zona waktu bot) ada di rentang [dari, sampai).',
    fields: [f.num('from', 'Dari jam (0-23)', { default: 8 }), f.num('to', 'Sampai jam (0-23)', { default: 17 })],
    run: async (d, st) => {
      const h = st.hour();
      const from = Number(d.from ?? 0);
      const to = Number(d.to ?? 24);
      const ok = from <= to ? h >= from && h < to : h >= from || h < to;
      return { port: ok ? 'true' : 'false', output: h };
    },
  },
  'cond.random': {
    category: 'condition', title: 'Acak (peluang)', icon: '🎲', color: '#f5a524', inputs: 1, outputs: ['true', 'false'],
    description: 'True dengan peluang N persen.',
    fields: [f.num('percent', 'Peluang (%)', { default: 50 })],
    run: async (d, st) => {
      const ok = st.random() * 100 < Number(d.percent ?? 50);
      return { port: ok ? 'true' : 'false', output: ok };
    },
  },
  'cond.var': {
    category: 'condition', title: 'Bandingkan nilai', icon: '⚖️', color: '#f5a524', inputs: 1, outputs: ['true', 'false'],
    description: 'Bandingkan dua nilai (mendukung {{template}}).',
    fields: [f.text('left', 'Kiri', { placeholder: '{{user.coins}}' }), f.sel('op', 'Operator', ['equals', 'notEquals', 'gt', 'lt', 'contains', 'empty', 'notEmpty']), f.text('right', 'Kanan')],
    run: async (d, st) => {
      const l = render(d.left, st.scope());
      const r = render(d.right, st.scope());
      const ok = { equals: l === r, notEquals: l !== r, gt: Number(l) > Number(r), lt: Number(l) < Number(r), contains: l.includes(r), empty: l === '', notEmpty: l !== '' }[d.op ?? 'equals'];
      return { port: ok ? 'true' : 'false', output: { l, r, ok } };
    },
  },

  // ───────── Aksi
  'act.reply': {
    category: 'action', title: 'Balas pesan', icon: '↩️', color: '#2dd4a0', inputs: 1, outputs: ['out'],
    description: 'Balas ke chat. Mendukung {{msg.text}}, {{msg.pushName}}, {{user.coins}}, {{vars}}.',
    fields: [f.area('text', 'Isi balasan', { placeholder: 'Halo {{msg.pushName}}!' }), f.chk('pickRandom', 'Pilih satu baris secara acak'), f.chk('quote', 'Kutip pesan asli', true)],
    run: async (d, st, io) => {
      let text = render(d.text, st.scope());
      if (d.pickRandom) text = pick(String(d.text).split('\n').filter(Boolean).map((l) => render(l, st.scope())));
      if (!text.trim()) throw new UserError('Isi balasan kosong.');
      await io.reply(text, { quote: d.quote !== false });
      return { port: 'out', output: text.slice(0, 80) };
    },
  },
  'act.react': {
    category: 'action', title: 'Beri reaksi', icon: '😀', color: '#2dd4a0', inputs: 1, outputs: ['out'],
    description: 'Reaksi emoji pada pesan.',
    fields: [f.text('emoji', 'Emoji', { default: '👍' })],
    run: async (d, st, io) => { await io.react(d.emoji || '👍'); return { port: 'out', output: d.emoji }; },
  },
  'act.image': {
    category: 'action', title: 'Kirim gambar', icon: '🖼️', color: '#2dd4a0', inputs: 1, outputs: ['out'],
    description: 'Kirim gambar dari URL (https).',
    fields: [f.text('url', 'URL gambar'), f.area('caption', 'Caption')],
    run: async (d, st, io) => {
      const url = render(d.url, st.scope());
      if (!/^https:\/\//i.test(url)) throw new UserError('URL gambar harus https://');
      await io.sendImage(url, render(d.caption, st.scope()));
      return { port: 'out', output: url };
    },
  },
  'act.sendTo': {
    category: 'action', title: 'Kirim ke chat', icon: '📤', color: '#2dd4a0', inputs: 1, outputs: ['out'],
    description: 'Kirim pesan ke JID tertentu (kosong = chat saat ini).',
    fields: [f.text('jid', 'JID tujuan'), f.area('text', 'Isi pesan')],
    run: async (d, st, io) => {
      const jid = render(d.jid, st.scope()).trim();
      if (jid && !/^[\w.+-]+@(s\.whatsapp\.net|g\.us|lid)$/.test(jid)) throw new UserError('Format JID tidak valid.');
      await io.sendTo(jid, render(d.text, st.scope()));
      return { port: 'out', output: jid || 'chat ini' };
    },
  },
  'act.http': {
    category: 'action', title: 'Ambil data (HTTP GET)', icon: '🌐', color: '#38bdf8', inputs: 1, outputs: ['out'],
    description: 'GET JSON dari URL publik. Hasil dipakai lewat {{nama.field}}. Jaringan privat diblokir.',
    fields: [f.text('url', 'URL', { placeholder: 'https://api.example.com/x?q={{msg.text}}' }), f.text('saveAs', 'Simpan sebagai', { default: 'http' })],
    run: async (d, st, io) => {
      const data = await io.fetchJson(render(d.url, st.scope()));
      st.vars[String(d.saveAs || 'http').replace(/\W/g, '') || 'http'] = data;
      return { port: 'out', output: JSON.stringify(data).slice(0, 120) };
    },
  },
  'act.setVar': {
    category: 'action', title: 'Atur variabel', icon: '📌', color: '#38bdf8', inputs: 1, outputs: ['out'],
    description: 'Simpan nilai ke variabel, dipakai di node berikutnya.',
    fields: [f.text('name', 'Nama variabel'), f.text('value', 'Nilai')],
    run: async (d, st) => {
      const name = String(d.name ?? '').replace(/\W/g, '');
      if (!name) throw new UserError('Nama variabel kosong.');
      st.vars[name] = render(d.value, st.scope());
      return { port: 'out', output: `${name} = ${st.vars[name]}` };
    },
  },
  'act.delay': {
    category: 'action', title: 'Tunda', icon: '⏳', color: '#38bdf8', inputs: 1, outputs: ['out'],
    description: `Tunggu (maks ${MAX_DELAY_MS / 1000} detik).`,
    fields: [f.num('ms', 'Milidetik', { default: 1000 })],
    run: async (d, st, io) => {
      const ms = Math.min(MAX_DELAY_MS, Math.max(0, Number(d.ms) || 0));
      await io.sleep(ms);
      return { port: 'out', output: `${ms} ms` };
    },
  },
  'act.coins': {
    category: 'action', title: 'Beri coins', icon: '💰', color: '#2dd4a0', inputs: 1, outputs: ['out'],
    description: 'Tambah coins ke pengirim (maks ±10.000).',
    fields: [f.num('amount', 'Jumlah', { default: 10 })],
    run: async (d, st, io) => {
      const n = Math.trunc(Number(d.amount));
      if (!Number.isFinite(n) || Math.abs(n) > 10_000 || n === 0) throw new UserError('Jumlah coins harus 1–10.000 (boleh negatif).');
      await io.addCoins(n);
      return { port: 'out', output: n };
    },
  },
  'act.log': {
    category: 'action', title: 'Catat log', icon: '🧾', color: '#94a3b8', inputs: 1, outputs: ['out'],
    description: 'Tulis ke log bot (terlihat di dashboard).',
    fields: [f.text('text', 'Teks log')],
    run: async (d, st, io) => { const t = render(d.text, st.scope()); io.log(t); return { port: 'out', output: t }; },
  },
  'act.stop': {
    category: 'action', title: 'Berhenti', icon: '⏹️', color: '#f87171', inputs: 1, outputs: [],
    description: 'Hentikan workflow di sini.',
    fields: [],
    run: async () => ({ port: 'out', stop: true }),
  },
};

/** Metadata untuk editor (tanpa fungsi). */
export const nodeCatalog = (types = NODE_TYPES) =>
  Object.entries(types).map(([type, d]) => ({ type, category: d.category, title: d.title, icon: d.icon, color: d.color, description: d.description, inputs: d.inputs, outputs: d.outputs, fields: d.fields }));
