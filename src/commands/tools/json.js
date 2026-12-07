import { UsageError } from '../../lib/errors.js';
import { getPath, renderCode, tree } from '../../lib/codeblock.js';
import { parseFlags } from '../../lib/flags.js';

export default {
  name: 'json',
  description: 'Rapikan / minify / pohon / query path JSON',
  usage: 'json [-m minify] [-k pohon] [.path] <json>  (atau reply pesan JSON)',
  examples: ['json {"a":[1,2]}', 'json -k {"a":{"b":1}}', 'json .a.b  (reply pesan JSON)'],
  async execute({ text, msg, reply }) {
    const { flags, rest } = parseFlags(text, { m: 'bool', k: 'bool' });
    let body = rest;
    let path = null;
    const pm = rest.match(/^([.$][\w.[\]$-]*)\s*([\s\S]*)$/);
    if (pm && !/^[.$]\d/.test(pm[1])) { path = pm[1]; body = pm[2]; }
    const source = body.trim() || msg.quotedText;
    if (!source) throw new UsageError('Kirim JSON atau reply pesan berisi JSON.');
    let data;
    try { data = JSON.parse(source); } catch (err) { throw new UsageError(`JSON tidak valid: ${err.message}`); }
    if (path) {
      try { data = getPath(data, path); } catch (err) { throw new UsageError(err.message); }
    }
    const out = flags.k && data && typeof data === 'object' ? tree(data) : flags.m ? JSON.stringify(data) : JSON.stringify(data, null, 2);
    const r = renderCode(out ?? 'undefined', { lang: flags.k ? 'tree' : 'json', title: path ?? undefined, max: 3500 });
    for (const m of r.messages.slice(0, 3)) await reply(m, { typing: m === r.messages[0] });
    if (r.messages.length > 3) await reply(`_… ${r.messages.length - 3} bagian lagi dipotong._`, { typing: false });
  },
};
