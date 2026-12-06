import { HttpError } from './http.js';
import { UserError } from '../lib/errors.js';

const API = 'https://api.github.com';
export const LOGIN_RE = /^[a-z\d](?:[a-z\d-]{0,38})$/i;
export const REPO_RE = /^[\w.-]{1,100}\/[\w.-]{1,100}$/;

export const normalizeUser = (u) => ({
  login: u.login,
  name: u.name ?? null,
  bio: u.bio ?? null,
  company: u.company ?? null,
  location: u.location ?? null,
  blog: u.blog || null,
  type: u.type,
  repos: u.public_repos ?? null,
  gists: u.public_gists ?? null,
  followers: u.followers ?? null,
  following: u.following ?? null,
  created: u.created_at ? Date.parse(u.created_at) : null,
  avatarUrl: u.avatar_url ?? null,
  url: u.html_url,
});

export const normalizeRepo = (r) => ({
  fullName: r.full_name,
  description: r.description ?? null,
  language: r.language ?? null,
  stars: r.stargazers_count ?? 0,
  forks: r.forks_count ?? 0,
  watchers: r.subscribers_count ?? r.watchers_count ?? 0,
  issues: r.open_issues_count ?? 0,
  license: r.license?.spdx_id && r.license.spdx_id !== 'NOASSERTION' ? r.license.spdx_id : null,
  topics: r.topics ?? [],
  fork: Boolean(r.fork),
  archived: Boolean(r.archived),
  created: r.created_at ? Date.parse(r.created_at) : null,
  pushed: r.pushed_at ? Date.parse(r.pushed_at) : null,
  url: r.html_url,
  cloneUrl: r.clone_url,
});

/** Statistik dari daftar repo (fork diabaikan): bintang, fork, bahasa terbanyak, repo teratas. */
export function computeStats(repos) {
  const own = repos.filter((r) => !r.fork);
  const languages = {};
  for (const r of own) if (r.language) languages[r.language] = (languages[r.language] ?? 0) + 1;
  return {
    repoCount: own.length,
    stars: own.reduce((a, r) => a + r.stars, 0),
    forks: own.reduce((a, r) => a + r.forks, 0),
    languages: Object.entries(languages).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value })),
    top: [...own].sort((a, b) => b.stars - a.stars).slice(0, 3),
  };
}

function mapError(err, hasToken) {
  if (!(err instanceof HttpError)) return err;
  if (err.status === 404) return new UserError('Tidak ditemukan di GitHub.');
  if (err.status === 422) return new UserError('Query pencarian tidak valid.');
  if ([403, 429].includes(err.status) && (err.headers['x-ratelimit-remaining'] === '0' || err.status === 429)) {
    const reset = Number(err.headers['x-ratelimit-reset']) * 1000;
    const wait = reset ? ` Reset sekitar ${Math.max(1, Math.ceil((reset - Date.now()) / 60000))} menit lagi.` : '';
    return new UserError(`Rate limit GitHub habis.${wait}${hasToken ? '' : ' (Isi GITHUB_TOKEN di .env untuk limit lebih besar.)'}`);
  }
  return err;
}

/** Klien GitHub REST API v3. Token opsional (GITHUB_TOKEN). Semua hasil di-cache. */
export function createGithub({ http, cache, getConfig, token = '' }) {
  const ttl = () => getConfig().githubTtlSec * 1000;
  const headers = () => ({
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  });
  const get = async (path) => {
    try {
      return await http.request(API + path, { headers: headers() });
    } catch (err) {
      throw mapError(err, Boolean(token));
    }
  };
  const checkLogin = (login) => {
    if (!LOGIN_RE.test(login)) throw new UserError('Username GitHub tidak valid.');
  };
  const checkQuery = (q) => {
    if (q.trim().length < 2 || q.length > 100) throw new UserError('Kata kunci pencarian harus 2–100 karakter.');
  };

  return {
    user(login) {
      checkLogin(login);
      return cache.wrap(`gh:user:${login.toLowerCase()}`, ttl(), async () => normalizeUser(await get(`/users/${login}`)));
    },
    repos(login, limit = 100) {
      checkLogin(login);
      return cache.wrap(`gh:repos:${login.toLowerCase()}:${limit}`, ttl(), async () =>
        (await get(`/users/${login}/repos?per_page=${limit}&sort=updated`)).map(normalizeRepo));
    },
    repo(fullName) {
      if (!REPO_RE.test(fullName)) throw new UserError('Format repo: pemilik/nama (contoh: torvalds/linux).');
      return cache.wrap(`gh:repo:${fullName.toLowerCase()}`, ttl(), async () => normalizeRepo(await get(`/repos/${fullName}`)));
    },
    searchUsers(q, limit = 5) {
      checkQuery(q);
      return cache.wrap(`gh:su:${q.toLowerCase()}:${limit}`, ttl(), async () => {
        const r = await get(`/search/users?q=${encodeURIComponent(q)}&per_page=${limit}`);
        return { total: r.total_count, items: r.items.map((u) => ({ login: u.login, type: u.type, url: u.html_url })) };
      });
    },
    searchRepos(q, limit = 5) {
      checkQuery(q);
      return cache.wrap(`gh:sr:${q.toLowerCase()}:${limit}`, ttl(), async () => {
        const r = await get(`/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=${limit}`);
        return { total: r.total_count, items: r.items.map(normalizeRepo) };
      });
    },
  };
}
