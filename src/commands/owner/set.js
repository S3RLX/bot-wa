import { flatten } from '../../config/settings.js';

export default {
  name: 'set',
  description: 'Ubah pengaturan bot realtime (tanpa restart)',
  usage: 'set <key> <nilai>   contoh: set typing.enabled off',
  ownerOnly: true,
  async execute({ app, args, reply }) {
    if (args.length < 2) {
      const keys = flatten(app.settings.get()).map(([k, v]) => `• ${k} = ${JSON.stringify(v)}`).join('\n');
      return reply(`⚙️ *Pengaturan saat ini*\n${keys}\n\nUbah: set <key> <nilai>`);
    }
    try {
      const [key, ...rest] = args;
      const value = app.settings.set(key, rest.join(' '));
      await reply(`✅ ${key} = ${JSON.stringify(value)}\nBerlaku langsung, tanpa restart.`);
    } catch (err) {
      await reply(`⚠️ ${err.message}`);
    }
  },
};
