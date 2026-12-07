import { env } from '../../config/env.js';

export default {
  name: 'dashboard',
  aliases: ['web'],
  description: 'Info alamat dashboard web',
  ownerOnly: true,
  async execute({ cfg, ui, reply }) {
    await reply(ui.card('🖥️ Dashboard', [
      ['Status', cfg.dashboard.enabled ? '🟢 aktif' : '⚪ nonaktif (ubah dashboard.enabled lalu restart)'],
      ['Alamat', `http://${env.dashboardHost}:${env.dashboardPort}`],
      'Token login ada di console saat bot start dan di file data/dashboard.token (tidak dikirim lewat chat demi keamanan).',
      env.dashboardHost === '127.0.0.1' ? 'Hanya bisa dibuka dari server itu sendiri. Untuk akses jarak jauh, pakai SSH tunnel atau reverse proxy HTTPS.' : '⚠️ Dashboard terbuka di jaringan: pasang HTTPS (reverse proxy).',
    ]));
  },
};
