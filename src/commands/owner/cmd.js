import { UsageError } from '../../lib/errors.js';

const PROTECTED = new Set(['cmd', 'set', 'heal', 'help', 'health', 'reload']);

export default {
  name: 'cmd',
  aliases: ['command', 'tool'],
  description: 'Aktif/nonaktifkan perintah (realtime)',
  usage: 'cmd list | cmd off <nama> | cmd on <nama>',
  examples: ['cmd off slot', 'cmd on slot'],
  ownerOnly: true,
  async execute({ app, args, cfg, commands, ui, reply }) {
    const sub = args[0]?.toLowerCase();
    if (!sub || sub === 'list') {
      return reply(ui.card('🧩 Perintah nonaktif', cfg.disabledCommands.length ? cfg.disabledCommands.map((c) => `🚫 ${c}`) : ['Semua perintah aktif.']));
    }
    if (!['on', 'off'].includes(sub) || !args[1]) throw new UsageError('Gunakan on/off diikuti nama perintah.');
    const cmd = commands.get(args[1].toLowerCase());
    if (!cmd) throw new UsageError(`Perintah "${args[1]}" tidak ada.`);
    if (sub === 'off' && PROTECTED.has(cmd.name)) throw new UsageError(`"${cmd.name}" dilindungi dan tidak boleh dinonaktifkan.`);
    const set = new Set(cfg.disabledCommands);
    sub === 'off' ? set.add(cmd.name) : set.delete(cmd.name);
    app.settings.set('disabledCommands', JSON.stringify([...set]));
    await reply(`${sub === 'off' ? '🚫' : '✅'} *${cmd.name}* ${sub === 'off' ? 'dinonaktifkan' : 'diaktifkan'}.`);
  },
};
