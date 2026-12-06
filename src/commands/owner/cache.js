import { UserError } from '../../lib/errors.js';

export default {
  name: 'cache',
  description: 'Kelola cache (stats / clear [prefix] / purge)',
  usage: 'cache | cache clear [prefix, mis. gh:] | cache purge',
  ownerOnly: true,
  async execute({ app, args, ui, reply }) {
    const sub = args[0]?.toLowerCase();
    if (sub === 'clear') return reply(`🧹 ${app.cache.clear(args[1] ?? '')} entri dihapus.`);
    if (sub === 'purge') return reply(`🧹 ${app.cache.purgeExpired()} entri kedaluwarsa dihapus.`);
    if (sub) throw new UserError('Sub-perintah: clear [prefix] | purge');
    const s = app.cache.stats();
    await reply(ui.card('🗃️ Cache', [
      ['Entri (memori)', s.size],
      ['Entri (SQLite)', s.persisted],
      ['Hit rate', `${Math.round(s.hitRate * 100)}% (${s.hits} hit / ${s.misses} miss)`],
      ['Digabung', s.coalesced],
      ['Stale dipakai', s.stale],
      ['Evictions', s.evictions],
    ]));
  },
};
