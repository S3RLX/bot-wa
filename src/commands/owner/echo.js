export default {
  name: 'echo',
  description: 'Bot mengulang teks (owner)',
  ownerOnly: true,
  async execute({ text, reply }) {
    await reply(text || 'Gunakan: echo <teks>');
  },
};
