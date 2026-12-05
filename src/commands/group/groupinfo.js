export default {
  name: 'groupinfo',
  aliases: ['gi'],
  description: 'Info grup',
  groupOnly: true,
  cooldown: 10,
  async execute({ meta, groupRow, reply }) {
    const admins = meta.participants.filter((p) => p.admin).length;
    await reply([
      `*${meta.subject}*`,
      `👥 Member: ${meta.participants.length} (admin: ${admins})`,
      `📝 ${meta.desc || 'Tanpa deskripsi'}`,
      `🔗 Anti-link: ${groupRow.antilink ? 'ON' : 'OFF'} • 👋 Welcome: ${groupRow.welcome ? 'ON' : 'OFF'} • 🔇 Mute: ${groupRow.muted ? 'ON' : 'OFF'}`,
    ].join('\n'));
  },
};
