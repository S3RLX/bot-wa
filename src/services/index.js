import { env } from '../config/env.js';
import { createCache } from './cache.js';
import { createHttp } from './http.js';
import { createRoblox } from './roblox.js';
import { createGithub } from './github.js';
import { createStickerService } from './sticker.js';

/** Pasang layanan eksternal ke `app` (cache, http, roblox, github). `fetchImpl` bisa disuntik untuk tes. */
export function createServices(app, opts = {}) {
  const { fetchImpl = globalThis.fetch } = opts;
  const cfg = () => app.settings.get();
  app.cache = createCache({ db: app.db, getConfig: () => cfg().cache });
  app.http = createHttp({
    fetchImpl,
    userAgent: `${cfg().botName.replace(/\W+/g, '-')}/2 (WhatsApp bot)`,
    getConfig: () => cfg().api,
  });
  app.roblox = createRoblox({ http: app.http, cache: app.cache, getConfig: () => cfg().api });
  app.github = createGithub({ http: app.http, cache: app.cache, getConfig: () => cfg().api, token: env.githubToken });
  app.sticker = createStickerService({ app, loadSharp: opts.loadSharp, ffmpeg: opts.ffmpeg });
  return app;
}
