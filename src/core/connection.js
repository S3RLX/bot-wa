import makeWASocket, {
  Browsers,
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  useMultiFileAuthState,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import qrcode from 'qrcode-terminal';
import { rm } from 'node:fs/promises';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { createChatQueue } from './bus.js';
import { createMessageHandler } from './messageHandler.js';
import { onGroupParticipants } from '../events/groupParticipants.js';
import { onCalls } from '../events/call.js';

let retryCount = 0;
let stopping = false;
let connecting = false;

export async function startBot(app) {
  const queue = createChatQueue({ maxConcurrent: 10 });
  const handleMessage = createMessageHandler(app);
  app.queue = queue;
  await connect(app, handleMessage, queue);
}

export function stopBot(app) {
  stopping = true;
  app.connected = false;
  app.sock?.end(undefined);
}

function scheduleReconnect(app, handleMessage, queue, delay) {
  setTimeout(() => {
    connect(app, handleMessage, queue).catch((err) => {
      logger.error({ err }, 'Reconnect gagal, mencoba lagi');
      retryCount += 1;
      scheduleReconnect(app, handleMessage, queue, Math.min(30_000, 2 ** retryCount * 1000));
    });
  }, delay);
}

async function connect(app, handleMessage, queue) {
  if (connecting) return;
  connecting = true;
  try {
    const { state, saveCreds } = await useMultiFileAuthState(env.sessionDir);
    const { version } = await fetchLatestBaileysVersion();
    const baileysLogger = pino({ level: 'warn' });

    const sock = makeWASocket({
      version,
      logger: baileysLogger,
      browser: Browsers.ubuntu(app.settings.get().botName),
      auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, baileysLogger) },
      markOnlineOnConnect: false,
      syncFullHistory: false,
      cachedGroupMetadata: async (jid) => app.groupCache.peek(jid),
      getMessage: async () => undefined,
    });
    app.sock = sock;
    app.presence.reset();
    app.downloadMedia = (raw) => downloadMediaMessage(raw, 'buffer', {}, { logger: baileysLogger, reuploadRequest: sock.updateMediaMessage });
    // Memutus socket memicu 'close' lalu reconnect otomatis di bawah.
    app.reconnect = async () => { sock.end(new Error('Reconnect diminta')); };

    let pairingRequested = false;

    sock.ev.process(async (events) => {
      if (events['creds.update']) await saveCreds();

      if (events['connection.update']) {
        const { connection, lastDisconnect, qr } = events['connection.update'];

        if (qr) {
          app.pairing.qr = qr;
          if (env.pairingNumber && !sock.authState.creds.registered) {
            if (!pairingRequested) {
              pairingRequested = true;
              try {
                const code = await sock.requestPairingCode(env.pairingNumber);
                app.pairing.code = code?.match(/.{1,4}/g)?.join('-') ?? code;
                logger.info(`Pairing code: ${app.pairing.code}`);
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
          app.connected = true;
          app.pairing = { qr: null, code: null };
          logger.info(`✅ Terhubung sebagai ${sock.user?.id}`);
          app.bus.emit('status', { connected: true, user: sock.user?.id, ts: Date.now() });
        }

        if (connection === 'close') {
          app.connected = false;
          app.bus.emit('status', { connected: false, ts: Date.now() });
          if (stopping) return;
          const code = lastDisconnect?.error?.output?.statusCode;
          if (code === DisconnectReason.loggedOut) {
            logger.error('Sesi logout. Sesi dihapus; jalankan ulang untuk login kembali.');
            await rm(env.sessionDir, { recursive: true, force: true });
            process.exit(1);
          }
          const delay = code === DisconnectReason.restartRequired ? 0 : Math.min(30_000, 2 ** retryCount * 1000);
          retryCount += 1;
          logger.warn(`Koneksi terputus (code: ${code ?? 'unknown'}). Reconnect dalam ${delay / 1000}s...`);
          connecting = false;
          scheduleReconnect(app, handleMessage, queue, delay);
        }
      }

      if (events['messages.upsert']) {
        const { messages, type } = events['messages.upsert'];
        // Tidak di-await: pesan satu chat berurutan, antar chat paralel, perintah lambat tidak memblokir bot.
        if (type === 'notify') {
          for (const raw of messages) {
            queue.run(raw.key.remoteJid ?? 'unknown', () => handleMessage(raw)).catch((err) => logger.error({ err }, 'Antrean pesan error'));
          }
        }
      }

      if (events['group-participants.update']) {
        await onGroupParticipants(app, events['group-participants.update']).catch((err) => logger.warn({ err }, 'Event peserta grup gagal'));
      }
      if (events['groups.update']) {
        for (const g of events['groups.update']) if (g.id) app.groupCache.invalidate(g.id);
      }
      if (events.call) {
        await onCalls(app, events.call).catch((err) => { logger.warn({ err }, 'Penanganan panggilan gagal'); app.health.record('call', err); });
      }
    });
  } finally {
    connecting = false;
  }
}
