import { config } from '../config/index.js';
import { logger } from '../lib/logger.js';
import { serialize } from '../lib/serialize.js';

const cooldowns = new Map(); // `${sender}:${command}` -> timestamp

function parseCommand(text) {
  const prefix = config.prefixes.find((p) => text.startsWith(p));
  if (!prefix) return null;
  const [name, ...args] = text.slice(prefix.length).trim().split(/\s+/);
  if (!name) return null;
  return { prefix, name: name.toLowerCase(), args };
}

export async function handleMessage(sock, raw, commands) {
  if (!raw.message || raw.key.fromMe || raw.key.remoteJid === 'status@broadcast') return;

  const msg = serialize(raw);
  if (!msg?.text) return;

  const parsed = parseCommand(msg.text);
  if (!parsed) return;

  const command = commands.get(parsed.name);
  if (!command) return;

  const reply = (text) => sock.sendMessage(msg.from, { text }, { quoted: raw });
  const isOwner = msg.senderNumbers.some((n) => config.ownerNumbers.includes(n));

  if (command.ownerOnly && !isOwner) return reply('⛔ Perintah ini khusus owner.');
  if (command.groupOnly && !msg.isGroup) return reply('⚠️ Perintah ini hanya bisa dipakai di grup.');

  const cdKey = `${msg.sender}:${command.name}`;
  const cdMs = (command.cooldown ?? config.defaultCooldown) * 1000;
  const last = cooldowns.get(cdKey) ?? 0;
  if (!isOwner && Date.now() - last < cdMs) {
    return reply(`⏳ Tunggu ${Math.ceil((cdMs - (Date.now() - last)) / 1000)} detik lagi.`);
  }
  cooldowns.set(cdKey, Date.now());

  const ctx = {
    sock,
    msg,
    commands,
    args: parsed.args,
    prefix: parsed.prefix,
    text: parsed.args.join(' '),
    isOwner,
    reply,
  };

  try {
    logger.info(`[${msg.isGroup ? 'GROUP' : 'PM'}] ${msg.pushName || msg.sender} -> ${parsed.name}`);
    await command.execute(ctx);
  } catch (err) {
    logger.error({ err }, `Error pada command "${command.name}"`);
    await reply('❌ Terjadi kesalahan saat menjalankan perintah.');
  }
}
