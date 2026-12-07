/** Kirim pesan/perintah ke mesin workflow (tidak memblokir pipeline). */
export async function workflows(ctx, next) {
  const { app, msg } = ctx;
  if (app.workflows && ctx.cfg.workflows.enabled && msg.text) {
    const base = { text: msg.text, pushName: msg.pushName, chat: msg.from, isGroup: msg.isGroup, isOwner: ctx.isOwner, userId: ctx.userId };
    const event = ctx.parsed ? { type: 'command', command: ctx.parsed.name, args: ctx.parsed.rest, ...base } : { type: 'message', ...base };
    app.workflows.dispatch(event, ctx).catch(() => {});
  }
  return next();
}
