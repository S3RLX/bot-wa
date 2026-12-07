export default {
  name: 'link',
  aliases: ['linkgrup'],
  description: 'Ambil tautan undangan grup',
  adminOnly: true,
  botAdmin: true,
  cooldown: 10,
  async execute({ sock, msg, ui, reply }) {
    const code = await sock.groupInviteCode(msg.from);
    await reply(ui.card('🔗 Tautan Grup', [`https://chat.whatsapp.com/${code}`]));
  },
};
