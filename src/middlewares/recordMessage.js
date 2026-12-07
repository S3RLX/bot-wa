/** Catat user/grup ke database + simpan log pesan. User yang di-ban dihentikan di sini. */
export async function recordMessage(ctx, next) {
  const { cfg, repos, msg } = ctx;
  const now = Date.now();
  ctx.user = repos.users.touch(ctx.userId, msg.pushName, cfg.economy.startingCoins, now);
  if (msg.isGroup) ctx.groupRow = repos.groups.ensure(msg.from, now);

  if (cfg.logging.messages) {
    repos.messages.log({
      msgId: msg.id,
      chat: msg.from,
      sender: ctx.userId,
      pushName: msg.pushName,
      type: msg.type,
      text: cfg.logging.storeText ? msg.text : null,
      isGroup: msg.isGroup,
      isCommand: Boolean(ctx.command),
      ts: now,
    });
  }

  ctx.app.metrics?.inc('messages');
  ctx.app.bus?.emit('message', {
    chat: msg.from, name: msg.pushName || ctx.userId.split('@')[0], text: cfg.logging.storeText ? (msg.text || `[${msg.type}]`).slice(0, 120) : '[disembunyikan]',
    isGroup: msg.isGroup, isCommand: Boolean(ctx.command), ts: now,
  });
  if (ctx.user.banned && !ctx.isOwner) return;
  return next();
}
