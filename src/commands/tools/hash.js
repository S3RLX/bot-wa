import { createHash } from 'node:crypto';
import { UsageError, UserError } from '../../lib/errors.js';

const ALGOS = ['md5', 'sha1', 'sha256', 'sha512'];

export default {
  name: 'hash',
  description: 'Hitung hash teks',
  usage: `hash <${ALGOS.join('|')}|all> <teks>`,
  examples: ['hash sha256 halo', 'hash all halo'],
  async execute({ args, ui, reply }) {
    const algo = args[0]?.toLowerCase();
    const input = args.slice(1).join(' ');
    if (algo === 'all' && input) return reply(ui.code(ALGOS.map((a) => `${a.padEnd(6)} ${createHash(a).update(input).digest('hex')}`).join('\n')));
    if (!ALGOS.includes(algo) || !input) throw new UsageError('Algoritma atau teks belum lengkap.');
    await reply(ui.code(`${algo}\n${createHash(algo).update(input).digest('hex')}`));
  },
};
