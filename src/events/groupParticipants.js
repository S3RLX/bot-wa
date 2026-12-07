import { jidNumber } from '../lib/utils.js';
import { logger } from '../lib/logger.js';

/** Sambutan / perpisahan anggota grup. */
export async function onGroupParticipants(app, { id, participants, action }) {
  app.groupCache.invalidate(id);
  if (action !== 'add' && action !== 'remove') return;

  for (const p of participants) {
    const jid = typeof p === 'string' ? p : p.id;
    app.workflows?.dispatch({ type: 'groupJoin', action, chat: id, userId: jid, pushName: jid.split('@')[0], isGroup: true }).catch(() => {});
  }

  const group = app.repos.groups.get(id);
  if (!group?.welcome) return;

  const cfg = app.settings.get();
  const meta = await app.groupCache.get(app.sock, id).catch(() => null);
  const template =
    action === 'add'
      ? (group.welcome_text ?? cfg.groups.defaultWelcome)
      : (group.goodbye_text ?? cfg.groups.defaultGoodbye);

  for (const p of participants) {
    const jid = typeof p === 'string' ? p : p.id;
    const text = template.replaceAll('@user', `@${jidNumber(jid)}`).replaceAll('@group', meta?.subject ?? 'grup ini');
    await app.sock.sendMessage(id, { text, mentions: [jid] }).catch((err) => logger.warn({ err }, 'Welcome gagal'));
  }
}
