export default {
  name: 'ping',
  aliases: ['p'],
  description: 'Cek respons bot',
  async execute({ msg, reply }) {
    const latency = Date.now() - Number(msg.raw.messageTimestamp) * 1000;
    await reply(`🏓 Pong! (${Math.max(latency, 0)} ms)`);
  },
};
