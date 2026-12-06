import { getContentType, normalizeMessageContent } from '@whiskeysockets/baileys';
import { isGroupJid, jidNumber, normalizeJid, toNumber } from './utils.js';

/**
 * Ubah pesan mentah Baileys menjadi objek ringkas.
 * v7: JID bisa @lid. Nomor telepon (PN) ada di key.remoteJidAlt / key.participantAlt bila tersedia.
 * `userId` memilih PN bila ada agar identitas user stabil di database.
 */
export function serialize(raw) {
  const { key } = raw;
  const content = normalizeMessageContent(raw.message);
  if (!content) return null;

  const type = getContentType(content);
  const body = content[type];
  const text =
    content.conversation ||
    content.extendedTextMessage?.text ||
    content.imageMessage?.caption ||
    content.videoMessage?.caption ||
    content.documentMessage?.caption ||
    '';

  const from = key.remoteJid;
  const isGroup = isGroupJid(from);
  const sender = isGroup ? key.participant : from;
  const senderAlt = isGroup ? key.participantAlt : key.remoteJidAlt;
  const pn = [sender, senderAlt].find((j) => j?.endsWith('@s.whatsapp.net'));
  const info = typeof body === 'object' ? body?.contextInfo : undefined;

  return {
    raw,
    key,
    id: key.id,
    type,
    text: String(text).trim(),
    from,
    isGroup,
    sender,
    senderAlt,
    userId: normalizeJid(pn ?? sender ?? from),
    senderJids: [sender, senderAlt].filter(Boolean),
    senderNumber: jidNumber(pn ?? sender ?? ''),
    pushName: raw.pushName || '',
    timestamp: toNumber(raw.messageTimestamp) * 1000 || Date.now(),
    mentions: info?.mentionedJid ?? [],
    quotedParticipant: info?.participant ?? null,
    quoted: info?.quotedMessage ?? null,
    quotedText: info?.quotedMessage?.conversation || info?.quotedMessage?.extendedTextMessage?.text || '',
  };
}
