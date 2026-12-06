import { sleep } from '../lib/utils.js';

export class HttpError extends Error {
  constructor(message, { status = 0, headers = {}, body = null, userMessage } = {}) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.headers = headers;
    this.body = body;
    this.userMessage = userMessage ?? message;
  }
}

/**
 * Klien HTTP JSON: timeout, retry dengan backoff (5xx, 429 + Retry-After, error jaringan).
 * `fetchImpl` dan `sleepFn` bisa disuntik untuk pengujian.
 */
export function createHttp({
  fetchImpl = globalThis.fetch,
  userAgent = 'wa-bot-baileys',
  getConfig = () => ({ timeoutMs: 8000, retries: 2 }),
  sleepFn = sleep,
} = {}) {
  async function request(url, { method = 'GET', headers = {}, json, timeoutMs, retries } = {}) {
    const cfg = getConfig();
    const maxRetries = retries ?? cfg.retries;
    const timeout = timeoutMs ?? cfg.timeoutMs;
    let lastError;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeout);
      try {
        const res = await fetchImpl(url, {
          method,
          signal: ctrl.signal,
          headers: {
            'User-Agent': userAgent,
            Accept: 'application/json',
            ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
            ...headers,
          },
          body: json !== undefined ? JSON.stringify(json) : undefined,
        });
        const text = await res.text();
        const resHeaders = Object.fromEntries(res.headers.entries());

        if (res.ok) {
          if (!text) return null;
          try { return JSON.parse(text); }
          catch { throw new HttpError('Respons bukan JSON', { status: res.status, headers: resHeaders, userMessage: 'Server mengirim respons yang tidak valid.' }); }
        }

        let body = null;
        try { body = JSON.parse(text); } catch { /* bukan JSON */ }
        const err = new HttpError(`HTTP ${res.status} ${method} ${url}`, {
          status: res.status, headers: resHeaders, body,
          userMessage: res.status >= 500 ? `Server sedang bermasalah (HTTP ${res.status}).` : `Permintaan ditolak (HTTP ${res.status}).`,
        });
        const retryAfter = Number(resHeaders['retry-after']);
        const retriable = res.status >= 500 || (res.status === 429 && (!retryAfter || retryAfter <= 5));
        if (!retriable || attempt === maxRetries) throw err;
        lastError = err;
        await sleepFn((retryAfter || 0.3 * 2 ** attempt) * 1000);
      } catch (err) {
        if (err instanceof HttpError) throw err;
        const timedOut = err?.name === 'AbortError';
        lastError = new HttpError(timedOut ? `Timeout ${url}` : `Network error ${url}: ${err?.message}`, {
          userMessage: timedOut ? 'Server tidak merespons (timeout). Coba lagi nanti.' : 'Gagal terhubung ke server.',
        });
        if (attempt === maxRetries) throw lastError;
        await sleepFn(300 * 2 ** attempt);
      } finally {
        clearTimeout(timer);
      }
    }
    throw lastError;
  }
  return { request, get: (url, opts) => request(url, opts), post: (url, json, opts) => request(url, { ...opts, method: 'POST', json }) };
}
