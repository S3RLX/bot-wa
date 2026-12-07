import { UsageError } from '../../lib/errors.js';

export default {
  name: 'workflow',
  aliases: ['wf'],
  description: 'Kelola workflow (editor visual ada di dashboard)',
  usage: 'workflow list | workflow on <id> | workflow off <id>',
  ownerOnly: true,
  async execute({ app, args, repos, ui, reply }) {
    const sub = args[0]?.toLowerCase() ?? 'list';
    if (sub === 'list') {
      const list = repos.workflows.list();
      if (!list.length) return reply(ui.card('🔀 Workflow', ['Belum ada. Buat di dashboard (menu Workflow).']));
      return reply(ui.card('🔀 Workflow', list.map((w) => `${w.enabled ? '🟢' : '⚪'} #${w.id} *${w.name}* • ${w.graph.nodes.length} node • ${w.runs}x jalan`)));
    }
    const id = Number(args[1]);
    if (!['on', 'off'].includes(sub) || !Number.isInteger(id)) throw new UsageError('Gunakan: workflow on|off <id>');
    if (!repos.workflows.update(id, { enabled: sub === 'on' })) throw new UsageError('ID workflow tidak ditemukan.');
    app.workflows.invalidate();
    await reply(`${sub === 'on' ? '🟢' : '⚪'} Workflow #${id} ${sub === 'on' ? 'diaktifkan' : 'dinonaktifkan'}.`);
  },
};
