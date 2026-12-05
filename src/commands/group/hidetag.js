export default {
  name: 'hidetag',
  aliases: ['ht'],
  description: 'Kirim pesan yang me-mention semua anggota tanpa menampilkan daftar',
  usage: 'hidetag <pesan>',
  adminOnly: true,
  cooldown: 60,
  async execute({ meta, text, reply }) {
    if (!text) return reply('Tulis pesannya. Contoh: hidetag rapat jam 8');
    await reply(text, { mentions: meta.participants.map((p) => p.id), quoted: false });
  },
};
