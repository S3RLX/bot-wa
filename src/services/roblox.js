import { HttpError } from './http.js';
import { UserError } from '../lib/errors.js';

const USERS = 'https://users.roblox.com';
const FRIENDS = 'https://friends.roblox.com';
const THUMBS = 'https://thumbnails.roblox.com';

export const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;

export const normalizeUser = (u) => ({
  id: u.id,
  name: u.name,
  displayName: u.displayName || u.name,
  verified: Boolean(u.hasVerifiedBadge),
});

export function normalizeProfile(detail, { friends, followers, followings, avatarUrl }) {
  return {
    ...normalizeUser(detail),
    description: detail.description ?? '',
    created: detail.created ? Date.parse(detail.created) : null,
    banned: Boolean(detail.isBanned),
    friends: friends ?? null,
    followers: followers ?? null,
    followings: followings ?? null,
    avatarUrl: avatarUrl ?? null,
    url: `https://www.roblox.com/users/${detail.id}/profile`,
  };
}

/** Klien Roblox (hanya endpoint publik, tanpa login). Semua hasil di-cache. */
export function createRoblox({ http, cache, getConfig }) {
  const ttl = () => getConfig().robloxTtlSec * 1000;
  const val = (r) => (r.status === 'fulfilled' ? r.value : null);

  async function call(url, opts) {
    try {
      return await http.request(url, opts);
    } catch (err) {
      if (err instanceof HttpError && err.status === 429) throw new UserError('Roblox sedang membatasi permintaan. Coba lagi sebentar lagi.');
      throw err;
    }
  }

  return {
    /** Username -> ringkasan user, atau null bila tidak ada. */
    async findByUsername(username) {
      if (!USERNAME_RE.test(username)) throw new UserError('Username Roblox harus 3–20 karakter (huruf, angka, underscore).');
      return cache.wrap(`rbx:name:${username.toLowerCase()}`, ttl(), async () => {
        const r = await call(`${USERS}/v1/usernames/users`, {
          method: 'POST',
          json: { usernames: [username], excludeBannedUsers: false },
        });
        return r?.data?.[0] ? normalizeUser(r.data[0]) : null;
      });
    },

    /** Profil lengkap berdasarkan ID, atau null bila tidak ada. Hitungan sosial & avatar bersifat opsional. */
    async profile(id) {
      if (!/^\d{1,19}$/.test(String(id))) throw new UserError('ID Roblox harus berupa angka.');
      return cache.wrap(`rbx:profile:${id}`, ttl(), async () => {
        const [detail, friends, followers, followings, thumb] = await Promise.allSettled([
          call(`${USERS}/v1/users/${id}`),
          call(`${FRIENDS}/v1/users/${id}/friends/count`),
          call(`${FRIENDS}/v1/users/${id}/followers/count`),
          call(`${FRIENDS}/v1/users/${id}/followings/count`),
          call(`${THUMBS}/v1/users/avatar-headshot?userIds=${id}&size=420x420&format=Png&isCircular=false`),
        ]);
        if (detail.status === 'rejected') {
          if (detail.reason instanceof HttpError && [400, 404].includes(detail.reason.status)) return null;
          throw detail.reason;
        }
        const t = val(thumb)?.data?.[0];
        return normalizeProfile(detail.value, {
          friends: val(friends)?.count,
          followers: val(followers)?.count,
          followings: val(followings)?.count,
          avatarUrl: t?.state === 'Completed' ? t.imageUrl : null,
        });
      });
    },

    async search(keyword, limit = 10) {
      const k = keyword.trim();
      if (k.length < 3 || k.length > 50) throw new UserError('Kata kunci pencarian harus 3–50 karakter.');
      return cache.wrap(`rbx:search:${k.toLowerCase()}:${limit}`, ttl(), async () => {
        try {
          const r = await call(`${USERS}/v1/users/search?keyword=${encodeURIComponent(k)}&limit=${limit}`);
          return (r?.data ?? []).map(normalizeUser);
        } catch (err) {
          if (err instanceof HttpError && err.status === 400) throw new UserError('Kata kunci tidak valid atau difilter oleh Roblox.');
          throw err;
        }
      });
    },
  };
}
