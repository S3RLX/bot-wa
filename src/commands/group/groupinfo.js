export default {
  name: 'groupinfo',
  aliases: ['gi'],
  description: 'Info grup saat ini',
  groupOnly: true,
  cooldown: 10,
  async execute({ sock, msg, reply }) {
    const meta = await sock.groupMetadata(msg.from);
    await reply(
      [
        `*${meta.subject}*`,
        `👥 Member: ${meta.participants.length}`,
        `📝 Deskripsi: ${meta.desc || '-'}`,
      ].join('\n'),
    );
  },
};
