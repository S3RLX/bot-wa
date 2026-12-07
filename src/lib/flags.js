/** Parse flag di awal teks: -n (bool), -w 60 (num), -l js (str). Sisanya dikembalikan apa adanya (newline terjaga). */
export function parseFlags(text, spec = {}) {
  const flags = {};
  let rest = String(text).trimStart();
  for (;;) {
    const m = rest.match(/^-([a-z])(?:[ \t]+|$)/i);
    if (!m || !Object.hasOwn(spec, m[1])) break;
    const key = m[1];
    rest = rest.slice(m[0].length);
    if (spec[key] === 'bool') { flags[key] = true; continue; }
    const v = rest.match(/^(\S+)[ \t]*/);
    if (!v) break;
    flags[key] = spec[key] === 'num' ? Number(v[1]) : v[1];
    rest = rest.slice(v[0].length);
  }
  return { flags, rest };
}
