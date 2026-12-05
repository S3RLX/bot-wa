export default {
  name: 'ping',
  aliases: ['p'],
  description: 'Cek kecepatan respons bot',
  async execute({ msg, reply }) {
    await reply(`🏓 Pong! ${Math.max(0, Date.now() - msg.timestamp)} ms`, { typing: false });
  },
};
