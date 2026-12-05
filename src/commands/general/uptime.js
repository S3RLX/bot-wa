import os from 'node:os';
import { formatDuration } from '../../lib/utils.js';

export default {
  name: 'uptime',
  aliases: ['runtime', 'info'],
  description: 'Info uptime & sistem bot',
  async execute({ reply }) {
    const mem = process.memoryUsage().rss / 1024 / 1024;
    await reply(
      [
        `⏱️ Uptime: ${formatDuration(process.uptime())}`,
        `🧠 RAM: ${mem.toFixed(1)} MB`,
        `🟢 Node: ${process.version}`,
        `💻 Platform: ${os.platform()} ${os.arch()}`,
      ].join('\n'),
    );
  },
};
