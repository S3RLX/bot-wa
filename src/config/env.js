import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

try {
  process.loadEnvFile(path.join(ROOT, '.env'));
} catch {
  /* .env bersifat opsional */
}

const list = (v) => (v ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const abs = (p) => (path.isAbsolute(p) ? p : path.join(ROOT, p));

/** Konfigurasi tingkat boot (butuh restart). Pengaturan runtime ada di config/settings.json. */
export const env = Object.freeze({
  sessionDir: abs(process.env.SESSION_DIR || 'sessions'),
  dbPath: abs(process.env.DB_PATH || 'data/bot.db'),
  settingsPath: abs(process.env.SETTINGS_PATH || 'config/settings.json'),
  logDir: abs(process.env.LOG_DIR || 'logs'),
  logLevel: process.env.LOG_LEVEL || 'info',
  pairingNumber: (process.env.PAIRING_NUMBER || '').replace(/\D/g, ''),
  dashboardHost: process.env.DASHBOARD_HOST || '127.0.0.1',
  dashboardPort: Number(process.env.DASHBOARD_PORT || 3000),
  dashboardToken: process.env.DASHBOARD_TOKEN || '',
  dataDir: abs(process.env.DATA_DIR || 'data'),
  githubToken: process.env.GITHUB_TOKEN || '',
  ownerNumbers: list(process.env.OWNER_NUMBERS).map((n) => n.replace(/\D/g, '')),
});
