import { UsageError } from '../../lib/errors.js';

export default {
  name: 'poll',
  aliases: ['vote'],
  description: 'Buat polling WhatsApp',
  usage: 'poll Pertanyaan | opsi 1 | opsi 2 | ...',
  examples: ['poll Makan apa? | Nasi | Mie | Roti'],
  cooldown: 15,
  async execute({ sock, msg, text, reply }) {
    const [name, ...values] = text.split('|').map((s) => s.trim()).filter(Boolean);
    if (!name || values.length < 2) throw new UsageError('Butuh pertanyaan dan minimal 2 opsi.');
    if (values.length > 12) throw new UsageError('Maksimal 12 opsi.');
    await sock.sendMessage(msg.from, { poll: { name, values, selectableCount: 1 } });
  },
};
