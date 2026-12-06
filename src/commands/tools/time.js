import { UserError } from '../../lib/errors.js';

const ZONES = ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura', 'UTC', 'Asia/Tokyo', 'Europe/London', 'America/New_York'];
const fmt = (zone, d) =>
  new Intl.DateTimeFormat('id-ID', { timeZone: zone, weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);

export default {
  name: 'time',
  aliases: ['waktu', 'jam'],
  description: 'Waktu di berbagai zona',
  usage: 'time [zona, mis. Asia/Tokyo]',
  async execute({ args, ui, reply }) {
    const now = new Date();
    if (args[0]) {
      try { return reply(ui.code(`${args[0]}\n${fmt(args[0], now)}`)); }
      catch { throw new UserError('Zona waktu tidak dikenal. Contoh: Asia/Tokyo, Europe/Paris'); }
    }
    await reply(ui.table(['Zona', 'Waktu'], ZONES.map((z) => [z, fmt(z, now)])));
  },
};
