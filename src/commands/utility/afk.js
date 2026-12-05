export default {
  name: 'afk',
  description: 'Tandai dirimu sedang AFK',
  usage: 'afk [alasan]',
  async execute({ repos, userId, text, reply }) {
    const reason = text.slice(0, 100) || 'Tanpa alasan';
    repos.users.setAfk(userId, reason);
    await reply(`💤 Kamu sekarang AFK: ${reason}`);
  },
};
