export default {
  name: 'restart',
  description: 'Restart proses (butuh PM2/Docker/systemd agar menyala lagi)',
  ownerOnly: true,
  async execute({ reply }) {
    await reply('🔄 Restarting...');
    setTimeout(() => process.exit(0), 1000);
  },
};
