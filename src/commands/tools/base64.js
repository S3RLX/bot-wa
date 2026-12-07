import { UsageError, UserError } from '../../lib/errors.js';

export default {
  name: 'base64',
  aliases: ['b64'],
  description: 'Encode / decode Base64',
  usage: 'base64 enc|dec <teks>',
  examples: ['base64 enc halo', 'base64 dec aGFsbw=='],
  async execute({ args, ui, reply }) {
    const mode = args[0]?.toLowerCase();
    const input = args.slice(1).join(' ');
    if (!['enc', 'dec'].includes(mode) || !input) throw new UsageError('Mode (enc/dec) atau teks belum lengkap.');
    if (mode === 'enc') return reply(ui.code(Buffer.from(input, 'utf8').toString('base64')));
    if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(input)) throw new UserError('Input bukan Base64 yang valid.');
    await reply(ui.code(Buffer.from(input, 'base64').toString('utf8')));
  },
};
