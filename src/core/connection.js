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
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { sleep } from '../lib/utils.js';
import { createMessageHandler } from './messageHandler.js';
import { onGroupParticipants } from '../events/groupParticipants.js';

let retryCount = 0;
let stopping = false;

export async function startBot(app) {
  const handleMessage = createMessageHandler(app);
  await connect(app, handleMessage);
}

export function stopBot(app) {
  stopping = true;
  app.connected = false;
  app.sock?.end(undefined);
}

async function connect(app, handleMessage) {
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

  let pairingRequested = false;

  sock.ev.process(async (events) => {
    if (events['creds.update']) await saveCreds();

    if (events['connection.update']) {
      const { connection, lastDisconnect, qr } = events['connection.update'];

      // v7: printQRInTerminal dihapus, QR dirender manual.
      if (qr) {
        if (env.pairingNumber && !sock.authState.creds.registered) {
          if (!pairingRequested) {
            pairingRequested = true;
            try {
              const code = await sock.requestPairingCode(env.pairingNumber);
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
        app.connected = true;
        logger.info(`✅ Terhubung sebagai ${sock.user?.id}`);
      }

      if (connection === 'close') {
        app.connected = false;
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
        await sleep(delay);
        await connect(app, handleMessage);
      }
    }

    if (events['messages.upsert']) {
      const { messages, type } = events['messages.upsert'];
      if (type === 'notify') for (const raw of messages) await handleMessage(raw);
    }

    if (events['group-participants.update']) {
      await onGroupParticipants(app, events['group-participants.update']).catch((err) =>
        logger.warn({ err }, 'Event peserta grup gagal'),
      );
    }

    if (events['groups.update']) {
      for (const g of events['groups.update']) if (g.id) app.groupCache.invalidate(g.id);
    }

    if (events.call && app.settings.get().antiCall) {
      for (const call of events.call) {
        if (call.status === 'offer') {
          await sock.rejectCall(call.id, call.from).catch(() => {});
          logger.info(`📵 Panggilan dari ${call.from} ditolak`);
        }
      }
    }
  });
}
