const BLOCKED = new Set(['__proto__', 'constructor', 'prototype']);

/** Ambil nilai dengan path "a.b.0.c" tanpa eval, hanya properti milik sendiri. */
export function getByPath(obj, path) {
  let cur = obj;
  for (const key of String(path).split('.')) {
    if (BLOCKED.has(key) || cur === null || typeof cur !== 'object' || !Object.hasOwn(cur, key)) return undefined;
    cur = cur[key];
  }
  return cur;
}

const FILTERS = {
  upper: (v) => String(v).toUpperCase(),
  lower: (v) => String(v).toLowerCase(),
  json: (v) => JSON.stringify(v),
  short: (v) => (String(v).length > 200 ? `${String(v).slice(0, 199)}…` : String(v)),
};

/** Ganti {{path}} / {{path|filter}} dengan nilai dari scope. Nilai hilang menjadi string kosong. */
export function render(template, scope, { maxLen = 2000 } = {}) {
  return String(template ?? '')
    .replace(/\{\{\s*([\w.-]+)\s*(?:\|\s*(\w+)\s*)?\}\}/g, (_, path, filter) => {
      let v = getByPath(scope, path);
      if (v === undefined || v === null) return '';
      if (filter && FILTERS[filter]) return FILTERS[filter](v);
      return typeof v === 'object' ? JSON.stringify(v) : String(v);
    })
    .slice(0, maxLen);
}
