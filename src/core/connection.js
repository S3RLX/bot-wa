import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  useMultiFileAuthState,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import qrcode from 'qrcode-terminal';
import { rm } from 'node:fs/promises';
import { config } from '../config/index.js';
import { logger } from '../lib/logger.js';
import { sleep } from '../lib/utils.js';
import { loadCommands } from './commandLoader.js';
import { handleMessage } from './handler.js';

let retryCount = 0;
let currentSock = null;

export async function startBot() {
  const commands = await loadCommands();
  await connect(commands);
}

async function connect(commands) {
  const { state, saveCreds } = await useMultiFileAuthState(config.sessionDir);
  const { version } = await fetchLatestBaileysVersion();
  const baileysLogger = pino({ level: 'warn' });

  const sock = makeWASocket({
    version,
    logger: baileysLogger,
    browser: Browsers.ubuntu(config.botName),
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, baileysLogger),
    },
    markOnlineOnConnect: false,
    syncFullHistory: false,
    // Tanpa store, kembalikan undefined agar retry pesan tetap berjalan tanpa crash.
    getMessage: async () => undefined,
  });
  currentSock = sock;

  let pairingRequested = false;

  sock.ev.process(async (events) => {
    if (events['creds.update']) await saveCreds();

    if (events['connection.update']) {
      const { connection, lastDisconnect, qr } = events['connection.update'];

      // v7: printQRInTerminal sudah dihapus, QR harus dirender sendiri.
      if (qr) {
        if (config.pairingNumber && !sock.authState.creds.registered) {
          if (!pairingRequested) {
            pairingRequested = true;
            try {
              const code = await sock.requestPairingCode(config.pairingNumber);
              logger.info(`Pairing code: ${code?.match(/.{1,4}/g)?.join('-') ?? code}`);
              logger.info('WhatsApp > Perangkat tertaut > Tautkan dengan nomor telepon');
            } catch (err) {
              logger.error({ err }, 'Gagal meminta pairing code');
            }
          }
        } else {
          logger.info('Scan QR berikut dengan WhatsApp:');
          qrcode.generate(qr, { small: true });
        }
      }

      if (connection === 'open') {
        retryCount = 0;
        logger.info(`✅ Terhubung sebagai ${sock.user?.id}`);
      }

      if (connection === 'close') {
        const code = lastDisconnect?.error?.output?.statusCode;
        if (code === DisconnectReason.loggedOut) {
          logger.error('Sesi logout. Menghapus sesi, jalankan ulang untuk login kembali.');
          await rm(config.sessionDir, { recursive: true, force: true });
          process.exit(1);
        }
        const delay =
          code === DisconnectReason.restartRequired ? 0 : Math.min(30_000, 2 ** retryCount * 1000);
        retryCount += 1;
        logger.warn(`Koneksi terputus (code: ${code ?? 'unknown'}). Reconnect dalam ${delay / 1000}s...`);
        await sleep(delay);
        await connect(commands);
      }
    }

    if (events['messages.upsert']) {
      const { messages, type } = events['messages.upsert'];
      if (type !== 'notify') return;
      // Selalu iterasi semua pesan, jangan hanya messages[0].
      for (const raw of messages) {
        await handleMessage(sock, raw, commands).catch((err) =>
          logger.error({ err }, 'Gagal memproses pesan'),
        );
      }
    }
  });

  return sock;
}

export function stopBot() {
  currentSock?.end(undefined);
}
