import { reloadCommands } from '../../core/commandLoader.js';

export default {
  name: 'reload',
  description: 'Muat ulang semua command tanpa restart',
  ownerOnly: true,
  async execute({ app, reply }) {
    await reply(`♻️ ${await reloadCommands(app)} command dimuat ulang.`);
  },
};
