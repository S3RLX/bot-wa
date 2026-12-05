import 'dotenv/config';

const list = (value) =>
  (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const prefixes = list(process.env.PREFIX);

export const config = Object.freeze({
  botName: process.env.BOT_NAME || 'MyWABot',
  prefixes: prefixes.length ? prefixes : ['!', '.', '/'],
  ownerNumbers: list(process.env.OWNER_NUMBERS).map((n) => n.replace(/\D/g, '')),
  pairingNumber: (process.env.PAIRING_NUMBER || '').replace(/\D/g, ''),
  sessionDir: process.env.SESSION_DIR || 'sessions',
  logLevel: process.env.LOG_LEVEL || 'info',
  defaultCooldown: Number(process.env.DEFAULT_COOLDOWN || 3),
});
