export default {
  name: 'restart',
  description: 'Restart proses bot (butuh PM2/systemd/Docker)',
  ownerOnly: true,
  async execute({ reply }) {
    await reply('🔄 Restarting...');
    setTimeout(() => process.exit(0), 1000);
  },
};
