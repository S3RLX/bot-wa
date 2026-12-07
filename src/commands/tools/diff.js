import { UsageError } from '../../lib/errors.js';
import { renderDiff, renderCode } from '../../lib/codeblock.js';

export default {
  name: 'diff',
  description: 'Bandingkan dua teks/kode baris demi baris',
  usage: 'diff <teks A>\\n---\\n<teks B>   (atau reply pesan A + tulis B)',
  examples: ['diff a\\nb\\n---\\na\\nc'],
  async execute({ text, msg, ui, reply }) {
    let a;
    let b;
    if (msg.quotedText && text) { a = msg.quotedText; b = text; }
    else [a, b] = text.split(/\n-{3,}\n/);
    if (!a?.trim() || !b?.trim()) throw new UsageError('Butuh dua teks dipisah baris ---, atau reply pesan A dan tulis B.');
    let d;
    try { d = renderDiff(a, b); } catch (err) { throw new UsageError(err.message); }
    if (d.identical) return reply('✅ Kedua teks identik.');
    const r = renderCode(d.text, { lang: 'diff', title: `+${d.added} −${d.removed}`, maxLines: 200 });
    await reply(r.messages[0]);
  },
};
