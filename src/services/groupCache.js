import { sameUser } from '../lib/utils.js';

/** Cache metadata grup (TTL) agar tidak memanggil WhatsApp di setiap pesan. */
export function createGroupCache(ttlMs = 300_000) {
  const map = new Map();
  const cache = {
    peek(jid) {
      const e = map.get(jid);
      return e && e.exp > Date.now() ? e.meta : undefined;
    },
    async get(sock, jid) {
      const hit = cache.peek(jid);
      if (hit) return hit;
      const meta = await sock.groupMetadata(jid);
      map.set(jid, { meta, exp: Date.now() + ttlMs });
      return meta;
    },
    invalidate: (jid) => map.delete(jid),
    clear: () => map.clear(),
  };
  return cache;
}

const idsOf = (p) => [p.id, p.lid, p.phoneNumber].filter(Boolean);

export const isAdmin = (meta, jids) =>
  meta.participants.some((p) => p.admin && sameUser(idsOf(p), jids));

export const isBotAdmin = (sock, meta) =>
  isAdmin(meta, [sock.user?.id, sock.user?.lid]);
