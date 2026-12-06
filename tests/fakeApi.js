/** Fetch palsu untuk Roblox & GitHub (tanpa jaringan). Mencatat jumlah panggilan. */
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...headers } });

export function fakeFetch(extra = () => null) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method ?? 'GET', body: init.body });
    const u = String(url);
    const custom = extra(u, init);
    if (custom) return custom;

    // ---- Roblox
    if (u.endsWith('/v1/usernames/users')) {
      const name = JSON.parse(init.body).usernames[0];
      return json({ data: name.toLowerCase() === 'builderman' ? [{ id: 156, name: 'builderman', displayName: 'Builderman', hasVerifiedBadge: true }] : [] });
    }
    if (u.endsWith('/v1/users/156')) return json({ id: 156, name: 'builderman', displayName: 'Builderman', description: 'Hi!\nI make games', created: '2006-03-08T00:00:00Z', isBanned: false, hasVerifiedBadge: true });
    if (/\/v1\/users\/\d+$/.test(u)) return json({ errors: [] }, 404);
    if (u.includes('/friends/count')) return json({ count: 1234 });
    if (u.includes('/followers/count')) return json({ count: 5_600_000 });
    if (u.includes('/followings/count')) return json({ count: 7 });
    if (u.includes('avatar-headshot')) return json({ data: [{ targetId: 156, state: 'Completed', imageUrl: 'https://tr.rbxcdn.com/head.png' }] });
    if (u.includes('/v1/users/search')) return json({ data: [{ id: 1, name: 'Roblox', displayName: 'Roblox', hasVerifiedBadge: true }, { id: 2, name: 'robloxfan', displayName: 'Fan' }] });

    // ---- GitHub
    if (u.endsWith('/users/octocat')) return json({ login: 'octocat', name: 'The Octocat', bio: 'GitHub mascot', company: '@github', location: 'SF', blog: 'https://github.blog', type: 'User', public_repos: 8, public_gists: 8, followers: 20000, following: 9, created_at: '2011-01-25T18:44:36Z', avatar_url: 'https://avatars.githubusercontent.com/u/583231', html_url: 'https://github.com/octocat' });
    if (u.includes('/users/octocat/repos')) return json([
      { full_name: 'octocat/Hello-World', description: 'My first repo', language: 'JavaScript', stargazers_count: 2000, forks_count: 1500, fork: false, html_url: 'x', clone_url: 'https://github.com/octocat/Hello-World.git' },
      { full_name: 'octocat/Spoon-Knife', description: 'Fork me', language: 'HTML', stargazers_count: 100, forks_count: 9000, fork: false, html_url: 'y', clone_url: 'z' },
      { full_name: 'octocat/forked', language: 'Go', stargazers_count: 999, fork: true },
      { full_name: 'octocat/more-js', language: 'JavaScript', stargazers_count: 5, forks_count: 0, fork: false },
    ]);
    if (u.endsWith('/repos/octocat/Hello-World')) return json({ full_name: 'octocat/Hello-World', description: 'My first repo', language: 'JavaScript', stargazers_count: 2000, forks_count: 1500, subscribers_count: 80, open_issues_count: 3, license: { spdx_id: 'MIT' }, topics: ['demo', 'hello'], created_at: '2011-01-26T19:01:12Z', pushed_at: '2025-01-01T00:00:00Z', html_url: 'https://github.com/octocat/Hello-World', clone_url: 'https://github.com/octocat/Hello-World.git' });
    if (u.includes('/search/users')) return json({ total_count: 1500, items: [{ login: 'torvalds', type: 'User', html_url: 'a' }] });
    if (u.includes('/search/repositories')) return json({ total_count: 42, items: [{ full_name: 'a/b', stargazers_count: 10, forks_count: 1, language: 'Rust', description: 'cepat' }] });
    if (u.includes('api.github.com')) return json({ message: 'Not Found' }, 404);
    return json({}, 404);
  };
  return { fetch, calls };
}
