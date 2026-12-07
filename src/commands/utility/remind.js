import { UsageError, UserError } from '../../lib/errors.js';
import { formatDate, formatDuration, parseDuration } from '../../lib/utils.js';

const MAX_MS = 30 * 86_400_000;

export default {
  name: 'remind',
  aliases: ['ingatkan', 'reminder'],
  description: 'Pengingat (tersimpan di database, aman saat restart)',
  usage: 'remind <10m|2h|1d> <pesan> | remind list | remind del <id>',
  examples: ['remind 10m minum obat', 'remind 1h30m rapat', 'remind list'],
  async execute({ args, text, repos, userId, msg, cfg, prefix, reply }) {
    const sub = args[0]?.toLowerCase();
    if (sub === 'list') {
      const rows = repos.reminders.list(userId);
      if (!rows.length) return reply('📭 Tidak ada pengingat aktif.');
      return reply(rows.map((r) => `#${r.id} • ${formatDate(r.due_at, cfg.timezone)}\n   ${r.text}`).join('\n'));
    }
    if (sub === 'del') {
      return reply(repos.reminders.remove(Number(args[1]), userId) ? '🗑️ Pengingat dihapus.' : 'ID tidak ditemukan.');
    }
    const ms = parseDuration(args[0] ?? '');
    const message = text.slice(args[0]?.length ?? 0).trim();
    if (!ms || !message) throw new UsageError('Durasi atau pesan belum benar. Satuan: s, m, h, d (mis. 1h30m).');
    if (ms > MAX_MS) throw new UserError('Maksimal 30 hari.');
    if (repos.reminders.pendingCount(userId) >= 10) return reply('Maksimal 10 pengingat aktif.');
    const id = repos.reminders.add(msg.from, userId, message.slice(0, 300), Date.now() + ms);
    await reply(`⏰ Oke! Diingatkan dalam ${formatDuration(ms / 1000)} (#${id}).`);
  },
};
