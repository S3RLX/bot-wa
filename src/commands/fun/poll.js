export default {
  name: 'poll',
  aliases: ['vote'],
  description: 'Buat polling WhatsApp',
  usage: 'poll Pertanyaan | opsi 1 | opsi 2 | ...',
  cooldown: 15,
  async execute({ sock, msg, text, reply }) {
    const [name, ...values] = text.split('|').map((s) => s.trim()).filter(Boolean);
    if (!name || values.length < 2) return reply('Format: poll Makan apa? | Nasi | Mie | Roti');
    if (values.length > 12) return reply('Maksimal 12 opsi.');
    await sock.sendMessage(msg.from, { poll: { name, values, selectableCount: 1 } });
  },
};
