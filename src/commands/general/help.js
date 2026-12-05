import { config } from '../../config/index.js';

export default {
  name: 'help',
  aliases: ['menu', 'h'],
  description: 'Tampilkan daftar perintah',
  async execute({ commands, prefix, reply }) {
    const groups = {};
    for (const cmd of new Set(commands.values())) {
      (groups[cmd.category] ??= []).push(cmd);
    }
    let out = `*${config.botName}*\n`;
    for (const [category, list] of Object.entries(groups)) {
      out += `\n*${category.toUpperCase()}*\n`;
      out += list.map((c) => `• ${prefix}${c.name} — ${c.description ?? '-'}`).join('\n');
      out += '\n';
    }
    await reply(out.trim());
  },
};
