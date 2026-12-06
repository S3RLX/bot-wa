import { UserError } from '../../lib/errors.js';

export default {
  name: 'json',
  description: 'Rapikan JSON (atau reply pesan berisi JSON)',
  usage: 'json <teks JSON>',
  async execute({ text, msg, ui, reply }) {
    const input = text || msg.quotedText;
    if (!input) throw new UserError('Kirim JSON atau reply pesan berisi JSON.');
    let parsed;
    try { parsed = JSON.parse(input); }
    catch (err) { throw new UserError(`JSON tidak valid: ${err.message}`); }
    const out = JSON.stringify(parsed, null, 2);
    if (out.length > 3500) throw new UserError('Hasil terlalu panjang untuk dikirim (maks ±3500 karakter).');
    await reply(ui.code(out));
  },
};
