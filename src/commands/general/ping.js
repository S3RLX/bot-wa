export default {
  name: 'ping',
  aliases: ['p'],
  description: 'Cek kecepatan respons bot',
  async execute({ msg, app, ui, reply }) {
    const s = app.cache.stats();
    await reply(ui.card('🏓 Pong!', [
      ['Latensi', `${Math.max(0, Date.now() - msg.timestamp)} ms`],
      ['Cache', `${s.size} entri • hit ${Math.round(s.hitRate * 100)}%`],
    ]), { typing: false });
  },
};
