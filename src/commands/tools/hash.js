import { createHash } from 'node:crypto';
import { UserError } from '../../lib/errors.js';

const ALGOS = ['md5', 'sha1', 'sha256', 'sha512'];

export default {
  name: 'hash',
  description: 'Hitung hash teks',
  usage: `hash <${ALGOS.join('|')}> <teks>`,
  async execute({ args, ui, reply }) {
    const algo = args[0]?.toLowerCase();
    const input = args.slice(1).join(' ');
    if (!ALGOS.includes(algo) || !input) throw new UserError(`Format: hash <${ALGOS.join('|')}> <teks>`);
    await reply(ui.code(`${algo}\n${createHash(algo).update(input).digest('hex')}`));
  },
};
