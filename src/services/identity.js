import { normalizeJid } from '../lib/utils.js';

const toPnJid = (v) => (v.includes('@') ? v : `${v}@s.whatsapp.net`);

/** Ubah JID (termasuk @lid) menjadi ID user stabil (PN bila bisa ditemukan). Best-effort. */
export async function resolveUserId(app, jid, meta = null) {
  if (!jid) return null;
  if (!jid.endsWith('@lid')) return normalizeJid(jid);
  const target = normalizeJid(jid);
  const p = meta?.participants?.find((x) => [x.id, x.lid].filter(Boolean).map(normalizeJid).includes(target));
  if (p?.phoneNumber) return normalizeJid(toPnJid(p.phoneNumber));
  try {
    const pn = await app.sock?.signalRepository?.lidMapping?.getPNForLID?.(jid);
    if (pn) return normalizeJid(toPnJid(pn));
  } catch { /* abaikan */ }
  return target;
}
