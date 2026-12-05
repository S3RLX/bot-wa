import { getContentType, normalizeMessageContent } from '@whiskeysockets/baileys';
import { isGroupJid, jidToNumber } from './utils.js';

/**
 * Ubah pesan mentah Baileys menjadi objek yang mudah dipakai.
 * Catatan v7: JID bisa berupa LID (@lid). Versi nomor telepon (PN) tersedia di
 * key.remoteJidAlt / key.participantAlt bila WhatsApp menyediakannya.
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

  return {
    raw,
    key,
    type,
    text: String(text).trim(),
    from,
    isGroup,
    sender,
    senderAlt,
    senderNumbers: [sender, senderAlt].filter(Boolean).map(jidToNumber),
    pushName: raw.pushName || '',
    quoted: body?.contextInfo?.quotedMessage || null,
  };
}
