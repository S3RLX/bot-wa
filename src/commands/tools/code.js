import { UsageError } from '../../lib/errors.js';
import { renderCode } from '../../lib/codeblock.js';
import { parseFlags } from '../../lib/flags.js';

export default {
  name: 'code',
  aliases: ['kode', 'fmt'],
  description: 'Rapikan kode jadi blok monospace (nomor baris, wrap, auto-pecah)',
  usage: 'code [-n nomor baris] [-w lebar] [-l bahasa] <kode>  (atau reply pesan)',
  examples: ['code -n const a = 1', 'code -w 40 -l python (reply pesan kode)'],
  async execute({ text, msg, reply }) {
    const { flags, rest } = parseFlags(text, { n: 'bool', w: 'num', l: 'str' });
    const source = rest.trim() || msg.quotedText;
    if (!source) throw new UsageError('Kirim kode atau reply pesan berisi kode.');
    const r = renderCode(source, { lineNumbers: flags.n, wrap: flags.w, lang: flags.l, maxLines: 300 });
    const shown = r.messages.slice(0, 4);
    for (const [i, m] of shown.entries()) await reply(m, { typing: i === 0 });
    if (r.messages.length > shown.length) await reply(`_… ${r.messages.length - shown.length} bagian lagi dipotong (batas 4 pesan)._`, { typing: false });
  },
};
