import os from 'node:os';
import { formatDuration } from '../../lib/utils.js';

export default {
  name: 'uptime',
  aliases: ['runtime', 'info'],
  description: 'Info uptime & sistem',
  async execute({ app, ui, reply }) {
    await reply(ui.card('⚙️ Sistem', [
      ['Uptime', formatDuration(process.uptime())],
      ['RAM', `${(process.memoryUsage().rss / 1048576).toFixed(1)} MB`],
      ['Node', process.version],
      ['Platform', `${os.platform()} ${os.arch()}`],
      ['Command', new Set(app.commands.values()).size],
    ]));
  },
};
