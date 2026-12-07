import { h, s, clear, icon, api, on, startStream, stopStream, setUnauthHandler, live, toast, fmtNum, fmtTime, ago, fmtDur, shortJid, sparkline, lineChart, switchEl, pill, card, empty, debounce } from './lib.js';
import { workflowPage } from './workflow.js';

const root = document.getElementById('app');
let cleanup = null;

// ───────── Tema
const savedTheme = localStorage.getItem('wb-theme');
document.documentElement.dataset.theme = savedTheme ?? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
const toggleTheme = () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('wb-theme', next);
};

// ───────── Halaman
const stat = ({ label, ic, value, sub, spark, color }) =>
  h('div', { class: 'card stat' }, h('div', { class: 'lbl' }, icon(ic, 15), label), h('div', { class: 'val' }, value), h('div', { class: 'sub' }, sub ?? '\u00a0'), spark ? sparkline(spark, color) : null);

const feedIcon = { message: ['message', 'info'], command: ['zap', 'acc'], call: ['phone', 'err'], workflow: ['workflow', 'acc'], health: ['heart', 'warn'] };

function overview(content, ctx) {
  ctx.setTitle('Ringkasan', 'Kondisi bot secara realtime');
  const feed = h('div', { class: 'feed' }, h('div', { class: 'empty' }, 'Menunggu aktivitas…'));
  const body = h('div');
  content.append(body);
  let first = true;

  const addFeed = (kind, text, extra) => {
    if (first) { clear(feed); first = false; }
    const [ic, tone] = feedIcon[kind] ?? ['activity', ''];
    feed.prepend(h('div', { class: 'it' }, h('span', { class: `pill ${tone}` }, icon(ic, 13)), h('div', { class: 'grow' }, text, h('div', { class: 'muted', style: { fontSize: '11.5px' } }, `${fmtTime(Date.now())}${extra ? ` · ${extra}` : ''}`))));
    while (feed.children.length > 40) feed.lastChild.remove();
  };
  const offs = [
    on('message', (m) => addFeed('message', `${m.name}: ${m.text}`, m.isGroup ? 'grup' : 'pribadi')),
    on('command', (c) => addFeed('command', `${c.name} ${c.ok ? '✓' : '✗'} (${c.ms} ms)`, c.user)),
    on('call', (c) => addFeed('call', `Panggilan ditolak dari ${shortJid(c.jid)}${c.blocked ? ' (diblokir)' : ''}`)),
    on('workflow', (w) => addFeed('workflow', `Workflow “${w.name}” ${w.ok ? 'selesai' : `gagal: ${w.error}`}`, `${w.ms} ms`)),
    on('health', (e) => addFeed('health', `Kesehatan: ${e.type}${e.command ? ` (${e.command})` : ''}`)),
  ];

  async function draw() {
    const d = await api('/api/overview');
    const ramPct = Math.min(100, Math.round((d.system.rssMb / d.system.maxRssMb) * 100));
    const topMax = Math.max(...d.topCommands.map((c) => c.uses), 1);
    clear(body).append(
      h('div', { class: 'grid g4' },
        stat({ label: 'Status', ic: 'activity', value: d.bot.connected ? 'Online' : 'Offline', sub: d.bot.connected ? `uptime ${fmtDur(d.bot.uptime)}` : (d.bot.pairing.code ? `kode: ${d.bot.pairing.code}` : d.bot.pairing.qr ? 'scan QR di terminal' : 'menyambung…'), color: d.bot.connected ? 'var(--ok)' : 'var(--err)', spark: d.series.messages }),
        stat({ label: 'Pesan 24 jam', ic: 'message', value: fmtNum(d.counts.messages24h), sub: `${fmtNum(d.counts.messages)} total`, spark: d.series.messages }),
        stat({ label: 'Perintah', ic: 'zap', value: fmtNum(d.topCommands.reduce((a, c) => a + c.uses, 0)), sub: `${d.counts.commands} tersedia`, spark: d.series.commands, color: 'var(--info)' }),
        stat({ label: 'Panggilan ditolak', ic: 'phone', value: fmtNum(d.counts.calls24h), sub: `${fmtNum(d.counts.calls)} total`, spark: d.series.calls, color: 'var(--warn)' })),
      h('div', { class: 'grid g-main mt' },
        card('Aktivitas 60 menit', [
          h('div', { class: 'legend', style: { marginBottom: '8px' } }, h('span', null, h('i', { style: { background: 'var(--accent)' } }), 'Pesan'), h('span', null, h('i', { style: { background: 'var(--info)' } }), 'Perintah'), h('span', null, h('i', { style: { background: 'var(--err)' } }), 'Error')),
          lineChart([{ values: d.series.messages, color: 'var(--accent)' }, { values: d.series.commands, color: 'var(--info)' }, { values: d.series.errors, color: 'var(--err)' }], { labels: ['60 mnt lalu', 'sekarang'] }),
        ]),
        card('Aktivitas langsung', feed, { right: h('span', { class: 'dot ok' }) })),
      h('div', { class: 'grid g3 mt' },
        card('Perintah terpopuler', d.topCommands.length ? h('div', { class: 'hbars' }, d.topCommands.map((c) => h('div', { class: 'r' }, h('code', null, c.command), h('div', { class: 'bar' }, h('i', { style: { width: `${(c.uses / topMax) * 100}%` } })), h('span', null, c.uses)))) : empty('Belum ada data')),
        card('Sumber daya', h('div', { class: 'hbars' },
          h('div', null, h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('span', null, 'Memori'), h('span', { class: 'muted' }, `${d.system.rssMb} / ${d.system.maxRssMb} MB`)), h('div', { class: `bar ${ramPct > 85 ? 'err' : ramPct > 65 ? 'warn' : ''}` }, h('i', { style: { width: `${ramPct}%` } }))),
          h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('span', null, 'Beban CPU'), h('span', { class: 'muted' }, `${d.system.load} (${d.system.cpus} core)`)),
          h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('span', null, 'Cache'), h('span', { class: 'muted' }, `${Math.round(d.cache.hitRate * 100)}% hit · ${d.cache.size} entri`)),
          h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('span', null, 'Runtime'), h('span', { class: 'muted' }, `${d.system.node} · ${d.system.platform}`)))),
        card('Kesehatan', h('div', { class: 'hbars' },
          h('div', { class: 'row' }, pill(d.health.connected ? 'WhatsApp OK' : 'WhatsApp terputus', d.health.connected ? 'ok' : 'err'), pill(`${d.health.breakers.filter((b) => b.open).length} breaker terbuka`, d.health.breakers.some((b) => b.open) ? 'warn' : 'ok')),
          d.health.errors.length ? d.health.errors.slice(0, 3).map((e) => h('div', { class: 'sub2' }, h('code', null, e.source), ` ${e.message.slice(0, 70)}`)) : h('span', { class: 'muted' }, 'Tidak ada error tercatat 🎉'),
          h('div', { class: 'row' }, pill(`${d.counts.workflowsActive}/${d.counts.workflows} workflow aktif`, 'acc'), pill(`${fmtNum(d.counts.users)} pengguna`), pill(`${d.counts.groups} grup`))))),
    );
  }
  draw().catch((e) => toast(e.message, 'err'));
  const timer = setInterval(() => draw().catch(() => {}), 5000);
  return () => { clearInterval(timer); offs.forEach((f) => f()); };
}

function logsPage(content, ctx) {
  ctx.setTitle('Log Live', 'Log bot secara realtime');
  let level = 'all'; let paused = false; let q = '';
  const rank = { trace: 0, debug: 1, info: 2, warn: 3, error: 4, fatal: 5 };
  const box = h('div', { class: 'logbox', role: 'log', 'aria-live': 'off' });
  const line = (e) => h('div', { class: 'ln', dataset: { level: e.level } }, h('span', { class: 't' }, fmtTime(e.time)), h('span', { class: `lv ${e.level}` }, e.level.toUpperCase()), e.msg);
  const visible = (e) => (level === 'all' || rank[e.level] >= rank[level]) && (!q || e.msg.toLowerCase().includes(q));
  let all = [];
  const redraw = () => { clear(box); all.filter(visible).slice(-400).forEach((e) => box.append(line(e))); box.scrollTop = box.scrollHeight; };
  const chips = h('div', { class: 'chips' }, ['all', 'info', 'warn', 'error'].map((l) => h('button', { class: `chip ${l === level ? 'on' : ''}`, onclick: (ev) => { level = l; chips.querySelectorAll('.chip').forEach((c) => c.classList.remove('on')); ev.target.classList.add('on'); redraw(); } }, l)));
  const pause = h('button', { class: 'btn sm', onclick: () => { paused = !paused; pause.textContent = paused ? '▶ Lanjut' : '⏸ Jeda'; if (!paused) redraw(); } }, '⏸ Jeda');
  content.append(h('div', { class: 'row wrap', style: { marginBottom: '12px' } }, chips, h('input', { class: 'input', style: { maxWidth: '260px' }, placeholder: 'Cari log…', 'aria-label': 'Cari log', oninput: debounce((e) => { q = e.target.value.toLowerCase(); redraw(); }, 200) }), h('span', { class: 'grow' }), pause), box);
  api('/api/logs?limit=300').then((d) => { all = d.logs; redraw(); });
  const off = on('log', (e) => {
    all.push(e); if (all.length > 800) all.shift();
    if (paused || !visible(e)) return;
    const stick = box.scrollTop + box.clientHeight >= box.scrollHeight - 40;
    box.append(line(e)); while (box.children.length > 600) box.firstChild.remove();
    if (stick) box.scrollTop = box.scrollHeight;
  });
  return off;
}

async function commandsPage(content, ctx) {
  ctx.setTitle('Perintah', 'Aktifkan, nonaktifkan, dan pantau tiap perintah');
  const { commands } = await api('/api/commands');
  let cat = 'all'; let q = '';
  const cats = ['all', ...new Set(commands.map((c) => c.category))];
  const tbody = h('tbody');
  const draw = () => {
    clear(tbody);
    for (const c of commands.filter((x) => (cat === 'all' || x.category === cat) && (!q || `${x.name} ${x.aliases.join(' ')} ${x.description}`.toLowerCase().includes(q)))) {
      tbody.append(h('tr', null,
        h('td', null, h('code', null, c.name), c.aliases.length ? h('div', { class: 'muted', style: { fontSize: '11.5px' } }, c.aliases.join(', ')) : null),
        h('td', null, pill(c.category), ' ', c.ownerOnly ? pill('owner', 'warn') : null, c.adminOnly ? pill('admin', 'info') : null),
        h('td', { class: 'sub2' }, c.description),
        h('td', { class: 'num' }, c.uses), h('td', { class: 'num' }, c.errors ? h('span', { class: 'pill err' }, c.errors) : '0'),
        h('td', null, c.breaker.open ? pill(`breaker ${c.breaker.retryIn}s`, 'warn') : null),
        h('td', null, switchEl(!c.disabled, async (on, el) => { try { await api('/api/commands/toggle', { method: 'POST', body: { name: c.name, disabled: !on } }); c.disabled = !on; toast(`${c.name} ${on ? 'diaktifkan' : 'dinonaktifkan'}`, 'ok'); } catch (e) { el.checked = !on; toast(e.message, 'err'); } }, `Aktifkan ${c.name}`))));
    }
    if (!tbody.children.length) tbody.append(h('tr', null, h('td', { colspan: 7 }, empty('Tidak ada perintah yang cocok'))));
  };
  const chips = h('div', { class: 'chips' }, cats.map((c) => h('button', { class: `chip ${c === cat ? 'on' : ''}`, onclick: (ev) => { cat = c; chips.querySelectorAll('.chip').forEach((x) => x.classList.remove('on')); ev.target.classList.add('on'); draw(); } }, c)));
  content.append(h('div', { class: 'row wrap', style: { marginBottom: '12px' } }, chips, h('span', { class: 'grow' }), h('input', { class: 'input', style: { maxWidth: '260px' }, placeholder: 'Cari perintah…', 'aria-label': 'Cari perintah', oninput: debounce((e) => { q = e.target.value.toLowerCase(); draw(); }, 150) })),
    h('div', { class: 'card scroll' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['Perintah', 'Kategori', 'Deskripsi', 'Dipakai', 'Error', '', 'Aktif'].map((t, i) => h('th', { class: i === 3 || i === 4 ? 'num' : '' }, t)))), tbody)));
  draw();
}

async function usersPage(content, ctx) {
  ctx.setTitle('Pengguna & Grup', 'Data dari database SQLite');
  let tab = 'users'; let sort = 'xp'; let q = '';
  const area = h('div');
  const tabs = h('div', { class: 'chips' }, [['users', 'Pengguna'], ['groups', 'Grup']].map(([id, label]) => h('button', { class: `chip ${id === tab ? 'on' : ''}`, onclick: (ev) => { tab = id; tabs.querySelectorAll('.chip').forEach((x) => x.classList.remove('on')); ev.target.classList.add('on'); draw(); } }, label)));
  const sortSel = h('select', { class: 'input', style: { maxWidth: '150px' }, 'aria-label': 'Urutkan', onchange: (e) => { sort = e.target.value; draw(); } }, ['xp', 'coins', 'messages'].map((v) => h('option', { value: v }, `Urut: ${v}`)));
  async function draw() {
    clear(area);
    if (tab === 'groups') {
      const { groups } = await api('/api/groups');
      return area.append(h('div', { class: 'card scroll' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['Grup', 'Anti-link', 'Welcome', 'Mute', 'Bergabung'].map((t) => h('th', null, t)))), h('tbody', null, groups.length ? groups.map((g) => h('tr', null, h('td', null, h('code', null, shortJid(g.jid))), h('td', null, pill(g.antilink ? 'ON' : 'OFF', g.antilink ? 'ok' : '')), h('td', null, pill(g.welcome ? 'ON' : 'OFF', g.welcome ? 'ok' : '')), h('td', null, pill(g.muted ? 'ON' : 'OFF', g.muted ? 'warn' : '')), h('td', { class: 'muted' }, ago(g.created_at)))) : h('tr', null, h('td', { colspan: 5 }, empty('Belum ada grup')))))));
    }
    const { users } = await api(`/api/users?sort=${sort}&q=${encodeURIComponent(q)}`);
    area.append(h('div', { class: 'card scroll' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['Pengguna', 'Level', 'XP', 'Coins', 'Pesan', 'Perintah', 'Status', ''].map((t, i) => h('th', { class: i >= 1 && i <= 5 ? 'num' : '' }, t)))),
      h('tbody', null, users.length ? users.map((u) => h('tr', null,
        h('td', null, h('strong', null, u.name || '—'), h('div', { class: 'muted mono' }, shortJid(u.jid))),
        h('td', { class: 'num' }, u.level), h('td', { class: 'num' }, fmtNum(u.xp)), h('td', { class: 'num' }, fmtNum(u.coins)), h('td', { class: 'num' }, fmtNum(u.messages)), h('td', { class: 'num' }, fmtNum(u.commands)),
        h('td', null, u.banned ? pill('diblokir', 'err') : u.afk_since ? pill('AFK', 'warn') : u.streak > 1 ? pill(`🔥 ${u.streak}`, 'acc') : null),
        h('td', null, h('button', { class: `btn sm ${u.banned ? '' : 'danger'}`, onclick: async () => { try { await api('/api/users/ban', { method: 'POST', body: { jid: u.jid, banned: !u.banned } }); toast(u.banned ? 'Blokir dibuka' : 'Pengguna diblokir', 'ok'); draw(); } catch (e) { toast(e.message, 'err'); } } }, u.banned ? 'Buka blokir' : 'Blokir')))) : h('tr', null, h('td', { colspan: 8 }, empty('Belum ada pengguna')))))));
  }
  content.append(h('div', { class: 'row wrap', style: { marginBottom: '12px' } }, tabs, h('span', { class: 'grow' }), sortSel, h('input', { class: 'input', style: { maxWidth: '230px' }, placeholder: 'Cari nama / nomor…', 'aria-label': 'Cari pengguna', oninput: debounce((e) => { q = e.target.value; draw(); }, 250) })), area);
  draw();
}

async function messagesPage(content, ctx) {
  ctx.setTitle('Pesan', 'Log pesan masuk dari database');
  const tbody = h('tbody');
  const row = (m) => h('tr', null, h('td', { class: 'muted mono' }, fmtTime(m.ts)), h('td', null, pill(m.is_group ? 'grup' : 'pribadi', m.is_group ? 'info' : ''), m.is_command ? ' ' : '', m.is_command ? pill('cmd', 'acc') : null), h('td', null, m.push_name || shortJid(m.sender)), h('td', { class: 'sub2' }, m.text ?? `[${m.type}]`));
  const load = async () => { const { messages } = await api('/api/messages?limit=100'); clear(tbody); messages.forEach((m) => tbody.append(row(m))); if (!messages.length) tbody.append(h('tr', null, h('td', { colspan: 4 }, empty('Belum ada pesan')))); };
  content.append(h('div', { class: 'row', style: { marginBottom: '12px' } }, h('span', { class: 'muted grow' }, 'Pesan baru muncul otomatis di atas.'), h('button', { class: 'btn sm', onclick: load }, icon('refresh', 14), 'Muat ulang')),
    h('div', { class: 'card scroll' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['Waktu', 'Tipe', 'Pengirim', 'Isi'].map((t) => h('th', null, t)))), tbody)));
  await load();
  return on('message', (m) => { tbody.firstChild?.firstChild?.getAttribute('colspan') && clear(tbody); tbody.prepend(row({ ts: m.ts, is_group: m.isGroup, is_command: m.isCommand, push_name: m.name, text: m.text })); while (tbody.children.length > 150) tbody.lastChild.remove(); });
}

async function callsPage(content, ctx) {
  ctx.setTitle('Panggilan', 'Bot otomatis menolak telepon masuk');
  const d = await api('/api/calls');
  const c = d.settings;
  const set = async (path, value) => { try { await api('/api/settings', { method: 'PUT', body: { path, value } }); toast('Disimpan', 'ok'); } catch (e) { toast(e.message, 'err'); } };
  const ctl = (label, desc, el) => h('div', { class: 'field' }, h('div', { class: 'k' }, label, h('small', null, desc)), h('div', { class: 'ctl' }, el));
  content.append(
    h('div', { class: 'grid g3' }, stat({ label: 'Total ditolak', ic: 'phone', value: fmtNum(d.total) }), stat({ label: '24 jam terakhir', ic: 'phone', value: fmtNum(d.last24h), color: 'var(--warn)' }), stat({ label: 'Penolakan', ic: 'activity', value: c.reject ? 'Aktif' : 'Mati', color: c.reject ? 'var(--ok)' : 'var(--err)' })),
    h('div', { class: 'grid g-main mt' },
      card('Riwayat', h('div', { class: 'scroll', style: { maxHeight: '420px' } }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, ['Penelepon', 'Jenis', 'Aksi', 'Waktu'].map((t) => h('th', null, t)))), h('tbody', null, d.calls.length ? d.calls.map((x) => h('tr', null, h('td', { class: 'mono' }, shortJid(x.jid)), h('td', null, x.is_video ? '🎥 video' : '📞 suara'), h('td', null, pill(x.action, { rejected: 'warn', blocked: 'err', allowed: 'ok', failed: 'err' }[x.action] ?? '')), h('td', { class: 'muted' }, ago(x.ts)))) : h('tr', null, h('td', { colspan: 4 }, empty('Belum ada panggilan'))))))),
      card('Pengaturan', [
        ctl('Tolak panggilan', 'call.reject', switchEl(c.reject, (v) => set('call.reject', v))),
        ctl('Kirim pesan pemberitahuan', 'call.notify', switchEl(c.notify, (v) => set('call.notify', v))),
        ctl('Izinkan owner', 'call.allowOwner', switchEl(c.allowOwner, (v) => set('call.allowOwner', v))),
        ctl('Blokir penelepon berulang', 'call.block', switchEl(c.block, (v) => set('call.block', v))),
        ctl('Blokir setelah (kali/24 jam)', 'call.blockAfter', h('input', { class: 'input', type: 'number', min: 1, value: c.blockAfter, onchange: (e) => set('call.blockAfter', Number(e.target.value)) })),
        h('div', { class: 'field' }, h('div', { class: 'k' }, 'Pesan penolakan', h('small', null, 'call.message')), h('div', { class: 'ctl' }, h('textarea', { class: 'input', rows: 3, onchange: (e) => set('call.message', e.target.value) }, c.message))),
      ])));
}

async function systemPage(content, ctx) {
  ctx.setTitle('Sistem', 'Kesehatan, pemulihan otomatis, dan perawatan');
  const out = h('div');
  const reportCard = (title, report) => card(title, report.map((r) => h('div', { class: 'row', style: { padding: '4px 0' } }, h('span', null, r.ok ? '✅' : '❌'), h('strong', null, r.step), h('span', { class: 'muted' }, r.detail))));
  const act = (label, ic, fn, cls = '') => h('button', { class: `btn ${cls}`, onclick: async (e) => { e.currentTarget.disabled = true; try { await fn(); } catch (err) { toast(err.message, 'err'); } e.currentTarget.disabled = false; } }, icon(ic, 15), label);
  const draw = async () => {
    const d = await api('/api/health');
    clear(out).append(
      h('div', { class: 'grid g3' },
        stat({ label: 'WhatsApp', ic: 'activity', value: d.connected ? 'Terhubung' : 'Terputus', sub: d.connected ? 'normal' : `terputus ${d.disconnectedFor}s`, color: d.connected ? 'var(--ok)' : 'var(--err)' }),
        stat({ label: 'Error tercatat', ic: 'heart', value: d.errorCount, sub: d.errors[0] ? ago(d.errors[0].ts) : 'bersih' }),
        stat({ label: 'Cache', ic: 'zap', value: `${Math.round(d.cache.hitRate * 100)}%`, sub: `${d.cache.size} memori · ${d.cache.persisted} SQLite` })),
      h('div', { class: 'row wrap mt' },
        act('Heal sekarang', 'heart', async () => { const r = await api('/api/heal', { method: 'POST', body: {} }); toast('Heal selesai', 'ok'); clear(report).append(reportCard('Hasil Heal', r.report)); draw(); }, 'primary'),
        act('Jalankan maintenance', 'refresh', async () => { const r = await api('/api/maintenance/run', { method: 'POST', body: {} }); toast('Maintenance selesai', 'ok'); clear(report).append(reportCard('Hasil Maintenance', r.report)); }),
        act('Kosongkan cache', 'trash', async () => { const r = await api('/api/cache/clear', { method: 'POST', body: {} }); toast(`${r.cleared} entri dihapus`, 'ok'); draw(); })),
      report,
      h('div', { class: 'grid g2 mt' },
        card('Circuit breaker', d.breakers.length ? d.breakers.map((b) => h('div', { class: 'row', style: { padding: '5px 0' } }, h('code', null, b.command), pill(b.open ? `terbuka ${b.retryIn}s` : 'half-open', b.open ? 'warn' : 'info'), h('span', { class: 'muted grow' }, b.lastError ?? ''), h('button', { class: 'btn sm', onclick: async () => { await api('/api/health/reset', { method: 'POST', body: { command: b.command } }); draw(); } }, 'Reset'))) : empty('Semua perintah sehat ✨')),
        card('Error terbaru', d.errors.length ? h('div', { class: 'feed', style: { maxHeight: '300px' } }, d.errors.map((e) => h('div', { class: 'it' }, h('div', { class: 'grow' }, h('code', null, e.source), ` ${e.message}`, h('div', { class: 'muted', style: { fontSize: '11.5px' } }, ago(e.ts)))))) : empty('Tidak ada error 🎉'))),
      card('Kirim pesan manual', sendForm(), { cls: 'mt' }));
  };
  const report = h('div', { class: 'mt' });
  content.append(out);
  await draw();
  const off = on('health', debounce(draw, 500));
  return off;
}

function sendForm() {
  const jid = h('input', { class: 'input', placeholder: '6281234567890@s.whatsapp.net atau 1203…@g.us', 'aria-label': 'JID tujuan' });
  const text = h('input', { class: 'input', placeholder: 'Isi pesan', 'aria-label': 'Isi pesan' });
  return h('div', { class: 'row wrap' }, jid, text, h('button', { class: 'btn primary', onclick: async () => { try { await api('/api/send', { method: 'POST', body: { jid: jid.value.trim(), text: text.value } }); toast('Terkirim', 'ok'); text.value = ''; } catch (e) { toast(e.message, 'err'); } } }, icon('send', 15), 'Kirim'));
}

async function settingsPage(content, ctx) {
  ctx.setTitle('Pengaturan', 'Perubahan berlaku langsung tanpa restart');
  const { values, defaults, enums } = await api('/api/settings');
  const save = async (path, value) => { try { await api('/api/settings', { method: 'PUT', body: { path, value } }); toast(`${path} disimpan`, 'ok'); } catch (e) { toast(e.message, 'err'); } };
  const control = (path, def, val) => {
    if (typeof def === 'boolean') return switchEl(val, (v) => save(path, v));
    if (enums[path]) return h('select', { class: 'input', onchange: (e) => save(path, e.target.value) }, enums[path].map((o) => h('option', { value: o, selected: o === val }, o)));
    if (typeof def === 'number') return h('input', { class: 'input', type: 'number', min: 0, value: val, onchange: (e) => save(path, Number(e.target.value)) });
    if (Array.isArray(def)) return h('input', { class: 'input', value: val.join(', '), placeholder: 'pisahkan dengan koma', onchange: (e) => save(path, e.target.value.split(',').map((x) => x.trim()).filter(Boolean)) });
    const long = String(def).length > 50;
    return long ? h('textarea', { class: 'input', rows: 3, onchange: (e) => save(path, e.target.value) }, val) : h('input', { class: 'input', value: val, onchange: (e) => save(path, e.target.value) });
  };
  const row = (path, def, val) => h('div', { class: 'field' }, h('div', { class: 'k' }, path.split('.').pop(), h('small', null, path)), h('div', { class: 'ctl' }, control(path, def, val)));
  const general = []; const sections = [];
  for (const [k, def] of Object.entries(defaults)) {
    if (def !== null && typeof def === 'object' && !Array.isArray(def)) sections.push(card(k, Object.entries(def).map(([sk, sdef]) => row(`${k}.${sk}`, sdef, values[k][sk]))));
    else general.push(row(k, def, values[k]));
  }
  content.append(h('div', { class: 'grid g2', style: { alignItems: 'start' } }, h('div', { class: 'grid' }, card('Umum', general), ...sections.filter((_, i) => i % 2 === 0)), h('div', { class: 'grid' }, ...sections.filter((_, i) => i % 2 === 1))));
}

// ───────── Shell & router
const PAGES = [
  { id: 'overview', label: 'Ringkasan', ic: 'home', render: overview },
  { id: 'logs', label: 'Log Live', ic: 'terminal', render: logsPage },
  { id: 'workflow', label: 'Workflow', ic: 'workflow', render: workflowPage },
  { id: 'commands', label: 'Perintah', ic: 'grid', render: commandsPage },
  { id: 'users', label: 'Pengguna', ic: 'users', render: usersPage },
  { id: 'messages', label: 'Pesan', ic: 'message', render: messagesPage },
  { id: 'calls', label: 'Panggilan', ic: 'phone', render: callsPage },
  { id: 'system', label: 'Sistem', ic: 'activity', render: systemPage },
  { id: 'settings', label: 'Pengaturan', ic: 'sliders', render: settingsPage },
];

let shell;
function buildShell() {
  const nav = h('nav', { class: 'nav', 'aria-label': 'Navigasi utama' }, PAGES.map((p) => h('a', { href: `#/${p.id}`, dataset: { id: p.id } }, icon(p.ic), h('span', null, p.label))));
  const status = h('span', { class: 'pill' }, h('span', { class: 'dot' }), 'menyambung');
  const title = h('h1'); const sub = h('span', { class: 'sub' });
  const content = h('main', { class: 'content', id: 'content' });
  const themeBtn = h('button', { class: 'btn ghost', 'aria-label': 'Ganti tema', onclick: toggleTheme }, icon('moon', 17));
  const side = h('aside', { class: 'side' },
    h('div', { class: 'brand' }, h('div', { class: 'brand-mark' }, icon('zap', 17)), h('div', null, 'WA Bot', h('small', null, 'Console'))), nav,
    h('div', { class: 'side-foot' }, h('button', { class: 'btn ghost', onclick: openPalette }, icon('search', 16), h('span', { class: 'lbl' }, 'Cari'), h('span', { class: 'kbd lbl' }, 'Ctrl K')), h('button', { class: 'btn ghost', onclick: async () => { await api('/api/logout', { method: 'POST', body: {} }).catch(() => {}); showLogin(); } }, icon('logout', 16), h('span', { class: 'lbl' }, 'Keluar'))));
  const main = h('div', { class: 'main' }, h('header', { class: 'top' }, h('div', null, title, sub), h('span', { class: 'spacer' }), status, themeBtn), content);
  clear(root).append(h('div', { class: 'shell' }, side, main));
  shell = { nav, status, title, sub, content };
  const setStatus = (connected, streamOk = true) => { shell.status.className = `pill ${!streamOk ? 'warn' : connected ? 'ok' : 'err'}`; clear(shell.status).append(h('span', { class: `dot ${connected && streamOk ? 'ok' : 'err'}` }), !streamOk ? 'realtime terputus' : connected ? 'WhatsApp online' : 'WhatsApp offline'); };
  let connected = false;
  on('status', (e) => { connected = e.connected; setStatus(connected, live.connected); });
  on('stream', (ok) => setStatus(connected, ok));
  api('/api/overview').then((d) => { connected = d.bot.connected; setStatus(connected, live.connected); }).catch(() => {});
}

async function route() {
  if (!shell) return;
  const [id = 'overview', ...params] = location.hash.replace(/^#\/?/, '').split('/');
  const page = PAGES.find((p) => p.id === id) ?? PAGES[0];
  shell.nav.querySelectorAll('a').forEach((a) => a.classList.toggle('active', a.dataset.id === page.id));
  if (typeof cleanup === 'function') cleanup();
  cleanup = null;
  clear(shell.content);
  shell.content.classList.remove('flush');
  const ctx = { params, setTitle: (t, st = '') => { shell.title.textContent = t; shell.sub.textContent = st; document.title = `${t} · WA Bot Console`; }, setFlush: (v) => shell.content.classList.toggle('flush', v) };
  try { cleanup = await page.render(shell.content, ctx); } catch (e) { shell.content.append(empty(`Gagal memuat: ${e.message}`)); }
}

// ───────── Command palette
function openPalette() {
  const items = [...PAGES.map((p) => ({ label: `Buka ${p.label}`, ic: p.ic, run: () => { location.hash = `#/${p.id}`; } })),
    { label: 'Jalankan Heal', ic: 'heart', run: async () => { await api('/api/heal', { method: 'POST', body: {} }); toast('Heal selesai', 'ok'); } },
    { label: 'Kosongkan cache', ic: 'trash', run: async () => { const r = await api('/api/cache/clear', { method: 'POST', body: {} }); toast(`${r.cleared} entri dihapus`, 'ok'); } },
    { label: 'Ganti tema', ic: 'moon', run: toggleTheme }];
  let sel = 0; let shown = items;
  const list = h('div', { role: 'listbox' });
  const close = () => ov.remove();
  const draw = () => { clear(list); shown.forEach((it, i) => list.append(h('div', { class: `opt ${i === sel ? 'sel' : ''}`, role: 'option', onclick: () => { close(); it.run(); } }, icon(it.ic, 16), it.label))); };
  const input = h('input', { placeholder: 'Ketik perintah…', 'aria-label': 'Palet perintah', oninput: (e) => { shown = items.filter((i) => i.label.toLowerCase().includes(e.target.value.toLowerCase())); sel = 0; draw(); }, onkeydown: (e) => { if (e.key === 'ArrowDown') { sel = Math.min(shown.length - 1, sel + 1); draw(); e.preventDefault(); } else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); } else if (e.key === 'Enter' && shown[sel]) { close(); shown[sel].run(); } else if (e.key === 'Escape') close(); } });
  const ov = h('div', { class: 'overlay', onclick: (e) => e.target === ov && close() }, h('div', { class: 'card palette' }, input, list));
  document.body.append(ov); draw(); input.focus();
}
document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && shell) { e.preventDefault(); openPalette(); } });

// ───────── Login & boot
function showLogin() {
  stopStream(); shell = null;
  if (typeof cleanup === 'function') cleanup();
  const input = h('input', { class: 'input', type: 'password', placeholder: 'Token dashboard', autocomplete: 'current-password', 'aria-label': 'Token dashboard' });
  const err = h('div', { class: 'pill err', style: { display: 'none', marginTop: '10px' } });
  const submit = async () => {
    try { await api('/api/login', { method: 'POST', body: { token: input.value } }); await boot(); } catch (e) { err.textContent = e.message; err.style.display = 'inline-flex'; }
  };
  input.addEventListener('keydown', (e) => e.key === 'Enter' && submit());
  clear(root).append(h('div', { class: 'login' }, h('div', { class: 'card' }, h('div', { class: 'brand-mark' }, icon('zap', 18)), h('h2', null, 'WA Bot Console'), h('p', { class: 'muted', style: { margin: '0 0 16px' } }, 'Masukkan token dari console bot atau file data/dashboard.token.'), input, h('button', { class: 'btn primary', style: { width: '100%', justifyContent: 'center', marginTop: '12px' }, onclick: submit }, 'Masuk'), err)));
  input.focus();
}

async function boot() {
  try { await api('/api/overview'); } catch { return; }
  buildShell();
  startStream();
  if (!location.hash) location.hash = '#/overview';
  await route();
}
setUnauthHandler(showLogin);
addEventListener('hashchange', route);
boot();
