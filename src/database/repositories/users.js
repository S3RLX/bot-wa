import { transaction } from '../tx.js';

const SORTABLE = new Set(['xp', 'coins', 'messages']);

export function createUsersRepo(db) {
  const q = {
    upsert: db.prepare(`
      INSERT INTO users (jid, name, coins, messages, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)
      ON CONFLICT(jid) DO UPDATE SET
        name = CASE WHEN excluded.name <> '' THEN excluded.name ELSE users.name END,
        messages = users.messages + 1,
        updated_at = excluded.updated_at`),
    get: db.prepare('SELECT * FROM users WHERE jid = ?'),
    addXp: db.prepare('UPDATE users SET xp = xp + ?, last_xp = ? WHERE jid = ?'),
    setLevel: db.prepare('UPDATE users SET level = ? WHERE jid = ?'),
    addCoins: db.prepare('UPDATE users SET coins = coins + ? WHERE jid = ?'),
    spend: db.prepare('UPDATE users SET coins = coins - ? WHERE jid = ? AND coins >= ?'),
    dailyClaim: db.prepare('UPDATE users SET coins = coins + ?, last_daily = ?, streak = ? WHERE jid = ?'),
    ban: db.prepare('UPDATE users SET banned = ? WHERE jid = ?'),
    afk: db.prepare('UPDATE users SET afk_since = ?, afk_reason = ? WHERE jid = ?'),
    incCmd: db.prepare('UPDATE users SET commands = commands + 1 WHERE jid = ?'),
    rank: db.prepare('SELECT COUNT(*) + 1 AS rank FROM users WHERE xp > (SELECT xp FROM users WHERE jid = ?)'),
    count: db.prepare('SELECT COUNT(*) AS n FROM users'),
  };

  return {
    touch(jid, name = '', startCoins = 0, now = Date.now()) {
      q.upsert.run(jid, name, startCoins, now, now);
      return q.get.get(jid);
    },
    get: (jid) => q.get.get(jid),
    addXp(jid, amount, now = Date.now()) {
      q.addXp.run(amount, now, jid);
      return q.get.get(jid);
    },
    setLevel: (jid, level) => q.setLevel.run(level, jid),
    addCoins: (jid, amount) => q.addCoins.run(amount, jid).changes > 0,
    /** Kurangi saldo secara atomik. false bila saldo kurang. */
    spend: (jid, amount) => q.spend.run(amount, jid, amount).changes > 0,
    /**
     * Klaim daily atomik dengan streak: klaim berturut-turut (maks 2x cooldown) menambah bonus.
     * Mengembalikan { ok, reward, streak } atau { ok:false, nextAt }.
     */
    claimDaily(jid, baseReward, cooldownMs, now = Date.now(), { streakBonus = 50, maxBonusDays = 7 } = {}) {
      return transaction(db, () => {
        const u = q.get.get(jid);
        if (!u) return { ok: false, nextAt: now };
        if (u.last_daily && now - u.last_daily < cooldownMs) return { ok: false, nextAt: u.last_daily + cooldownMs };
        const streak = u.last_daily && now - u.last_daily <= cooldownMs * 2 ? u.streak + 1 : 1;
        const reward = baseReward + Math.min(streak - 1, maxBonusDays) * streakBonus;
        q.dailyClaim.run(reward, now, streak, jid);
        return { ok: true, reward, streak };
      });
    },
    /** Transfer coins antar user dalam satu transaksi. */
    transfer(from, to, amount) {
      return transaction(db, () => {
        if (!q.spend.run(amount, from, amount).changes) return 'insufficient';
        if (!q.addCoins.run(amount, to).changes) throw new Error('Penerima tidak ditemukan');
        return 'ok';
      });
    },
    setBanned: (jid, banned) => q.ban.run(banned ? 1 : 0, jid).changes > 0,
    setAfk: (jid, reason, now = Date.now()) =>
      reason ? q.afk.run(now, reason, jid) : q.afk.run(null, null, jid),
    findAfk(jids) {
      if (!jids.length) return [];
      const marks = jids.map(() => '?').join(',');
      return db
        .prepare(`SELECT jid, name, afk_reason, afk_since FROM users WHERE afk_since IS NOT NULL AND jid IN (${marks})`)
        .all(...jids);
    },
    incCommands: (jid) => q.incCmd.run(jid),
    top(by = 'xp', limit = 10) {
      if (!SORTABLE.has(by)) throw new Error('Kolom tidak valid');
      return db.prepare(`SELECT jid, name, xp, level, coins, messages FROM users ORDER BY ${by} DESC LIMIT ?`).all(limit);
    },
    rank: (jid) => q.rank.get(jid)?.rank ?? null,
    count: () => q.count.get().n,
    /** Daftar user untuk dashboard (pencarian nama/jid opsional). */
    list({ by = 'xp', limit = 50, search = '' } = {}) {
      if (!SORTABLE.has(by)) throw new Error('Kolom tidak valid');
      const like = `%${search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      return db
        .prepare(`SELECT jid, name, xp, level, coins, messages, commands, banned, streak, afk_since FROM users WHERE name LIKE ? ESCAPE '\\' OR jid LIKE ? ESCAPE '\\' ORDER BY ${by} DESC LIMIT ?`)
        .all(like, like, Math.min(200, limit));
    },
  };
}
