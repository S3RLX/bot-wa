/** Kalkulator aman (tanpa eval): + - * / % ^ dan tanda kurung. */
export function calculate(input) {
  const clean = String(input).replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/,/g, '.');
  if (!clean) throw new Error('Ekspresi kosong');
  if (clean.length > 100) throw new Error('Ekspresi terlalu panjang');
  const tokens = clean.match(/\d+\.?\d*|\.\d+|[-+*/%^()]/g) ?? [];
  if (tokens.join('') !== clean) throw new Error('Karakter tidak valid');

  let i = 0;
  const peek = () => tokens[i];
  const next = () => tokens[i++];

  function expr() {
    let v = term();
    while (peek() === '+' || peek() === '-') v = next() === '+' ? v + term() : v - term();
    return v;
  }
  function term() {
    let v = unary();
    while (['*', '/', '%'].includes(peek())) {
      const op = next();
      const r = unary();
      if ((op === '/' || op === '%') && r === 0) throw new Error('Pembagian dengan nol');
      v = op === '*' ? v * r : op === '/' ? v / r : v % r;
    }
    return v;
  }
  function unary() {
    if (peek() === '-') { next(); return -unary(); }
    if (peek() === '+') { next(); return unary(); }
    return power();
  }
  function power() {
    const base = atom();
    if (peek() === '^') { next(); return base ** unary(); }
    return base;
  }
  function atom() {
    const t = next();
    if (t === '(') {
      const v = expr();
      if (next() !== ')') throw new Error('Kurung tidak seimbang');
      return v;
    }
    if (t === undefined || !/^[\d.]/.test(t)) throw new Error('Ekspresi tidak valid');
    return Number(t);
  }

  const result = expr();
  if (i < tokens.length) throw new Error('Ekspresi tidak valid');
  if (!Number.isFinite(result)) throw new Error('Hasil tidak terhingga');
  return result;
}
