export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Ambil nomor telepon dari JID (mis. 628xxx@s.whatsapp.net -> 628xxx). */
export const jidToNumber = (jid = '') => jid.split('@')[0].split(':')[0];

export const isGroupJid = (jid = '') => jid.endsWith('@g.us');

export function formatDuration(totalSeconds) {
  const d = Math.floor(totalSeconds / 86400);
  const h = Math.floor((totalSeconds % 86400) / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = Math.floor(totalSeconds % 60);
  return [d && `${d}h`, h && `${h}j`, m && `${m}m`, `${s}d`].filter(Boolean).join(' ');
}
