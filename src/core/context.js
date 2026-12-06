import { env } from '../config/env.js';
import { jidNumber } from '../lib/utils.js';
import { createUi } from '../lib/ui.js';
import { logger } from '../lib/logger.js';

export function parseCommand(text, prefixes) {
  const prefix = [...prefixes].sort((a, b) => b.length - a.length).find((p) => text.startsWith(p));
  if (!prefix) return null;
  const m = text.slice(prefix.length).trim().match(/^(\S+)\s*([\s\S]*)$/);
  if (!m) return null;
  const rest = m[2].trim();
  return { prefix, name: m[1].toLowerCase(), rest, args: rest ? rest.split(/\s+/) : [] };
}

/** Bangun context per pesan. `cfg` adalah snapshot settings saat pesan masuk (selalu terbaru). */
export function buildContext(app, msg) {
  const cfg = app.settings.get();
  const parsed = parseCommand(msg.text, cfg.prefixes);
  const command = parsed ? (app.commands.get(parsed.name) ?? null) : null;
  const owners = new Set([...cfg.ownerNumbers, ...env.ownerNumbers]);

  const ctx = {
    app,
    cfg,
    msg,
    sock: app.sock,
    repos: app.repos,
    commands: app.commands,
    parsed,
    command,
    prefix: parsed?.prefix ?? cfg.prefixes[0],
    args: parsed?.args ?? [],
    text: parsed?.rest ?? '',
    userId: msg.userId,
    senderJids: msg.senderJids,
    isOwner: msg.senderJids.some((j) => owners.has(jidNumber(j))),
    target: msg.mentions[0] ?? msg.quotedParticipant ?? null,
    ui: createUi(cfg.ui.theme, cfg.ui.footer),
    user: null,
    groupRow: null,
    meta: null,
    isAdmin: false,
    isBotAdmin: false,

    getGroup() {
      return app.groupCache.get(app.sock, msg.from);
    },
    /** Balas pesan (dengan animasi typing bila aktif). */
    async reply(text, { mentions, quoted = true, typing = true } = {}) {
      if (typing) await app.presence.typing(msg.from, text);
      return app.sock.sendMessage(
        msg.from,
        { text, ...(mentions?.length ? { mentions } : {}) },
        quoted ? { quoted: msg.raw } : undefined,
      );
    },
    /** Kirim gambar (URL) + caption. Jika gagal, jatuh ke balasan teks biasa. */
    async sendImage(url, caption, { mentions } = {}) {
      if (!url) return ctx.reply(caption, { mentions });
      await app.presence.typing(msg.from, caption);
      try {
        return await app.sock.sendMessage(
          msg.from,
          { image: { url }, caption, ...(mentions?.length ? { mentions } : {}) },
          { quoted: msg.raw },
        );
      } catch (err) {
        logger.warn({ err }, 'Kirim gambar gagal, memakai teks');
        return ctx.reply(caption, { mentions, typing: false });
      }
    },
    react(emoji) {
      return app.sock.sendMessage(msg.from, { react: { text: emoji, key: msg.key } });
    },
  };
  return ctx;
}
