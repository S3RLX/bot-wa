import { logger } from '../lib/logger.js';
import { isAdmin, isBotAdmin } from '../services/groupCache.js';
import { jidNumber } from '../lib/utils.js';

const LINK = /(chat\.whatsapp\.com\/\S+|https?:\/\/\S+|www\.\S+\.\S+)/i;

/** Anti-link grup: hapus pesan, beri peringatan, kick setelah batas peringatan. Admin & owner dikecualikan. */
export async function antiLink(ctx, next) {
  const { msg, groupRow } = ctx;
  if (!msg.isGroup || !groupRow?.antilink || !LINK.test(msg.text) || ctx.isOwner) return next();

  const meta = await ctx.getGroup().catch(() => null);
  if (!meta || isAdmin(meta, ctx.senderJids) || !isBotAdmin(ctx.sock, meta)) return next();

  try {
    await ctx.sock.sendMessage(msg.from, { delete: msg.key });
    const count = ctx.repos.groups.warn(msg.from, ctx.userId);
    const max = ctx.cfg.groups.antiLinkMaxWarn;
    const tag = `@${jidNumber(msg.sender)}`;
    if (count >= max) {
      ctx.repos.groups.resetWarn(msg.from, ctx.userId);
      await ctx.sock.groupParticipantsUpdate(msg.from, [msg.sender], 'remove');
      await ctx.reply(`🚫 ${tag} dikeluarkan karena mengirim link berulang kali.`, { mentions: [msg.sender], typing: false });
    } else {
      await ctx.reply(`⚠️ ${tag} dilarang mengirim link! Peringatan ${count}/${max}.`, { mentions: [msg.sender], typing: false });
    }
  } catch (err) {
    logger.warn({ err }, 'Anti-link gagal dijalankan');
  }
  // pesan sudah ditangani, hentikan pipeline
}
