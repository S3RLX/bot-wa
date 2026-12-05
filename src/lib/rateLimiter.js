/** Anti-spam: lebih dari `maxCommands` dalam `windowSec` => mute `muteSec`. */
export class SpamGuard {
  #hits = new Map();
  #mutedUntil = new Map();

  check(id, { maxCommands, windowSec, muteSec }, now = Date.now()) {
    const until = this.#mutedUntil.get(id) ?? 0;
    if (until > now) return { blocked: true, justMuted: false, retryIn: Math.ceil((until - now) / 1000) };

    const windowMs = windowSec * 1000;
    const hits = (this.#hits.get(id) ?? []).filter((t) => now - t < windowMs);
    hits.push(now);
    this.#hits.set(id, hits);

    if (hits.length > maxCommands) {
      this.#hits.delete(id);
      this.#mutedUntil.set(id, now + muteSec * 1000);
      return { blocked: true, justMuted: true, retryIn: muteSec };
    }
    return { blocked: false };
  }
}

/** Cooldown per (user, command). Mengembalikan sisa detik, atau 0 jika boleh jalan. */
export class Cooldowns {
  #last = new Map();

  use(key, ms, now = Date.now()) {
    const last = this.#last.get(key);
    const left = last === undefined ? 0 : last + ms - now;
    if (left > 0) return Math.ceil(left / 1000);
    this.#last.set(key, now);
    if (this.#last.size > 5000) for (const [k, t] of this.#last) if (now - t > 3_600_000) this.#last.delete(k);
    return 0;
  }
}
