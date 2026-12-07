import { EventEmitter } from 'node:events';

process.env.LOG_LEVEL = 'silent';

export function fakeSock() {
  const sent = [];
  const calls = { read: [], presence: [], subscribe: [], reject: [], block: [], groupUpdates: [] };
  let n = 0;
  return {
    sent,
    calls,
    user: { id: '6280000000000:1@s.whatsapp.net', lid: '999@lid' },
    ev: new EventEmitter(),
    sendMessage: async (jid, content, opts) => { sent.push({ jid, content, opts }); return { key: { id: `S${++n}`, remoteJid: jid, fromMe: true } }; },
    rejectCall: async (id, from) => { calls.reject.push([id, from]); },
    updateBlockStatus: async (jid, action) => { calls.block.push([jid, action]); },
    groupParticipantsUpdate: async (jid, who, action) => { calls.groupUpdates.push([jid, who, action]); },
    groupInviteCode: async () => 'INVITECODE',
    readMessages: async (keys) => { calls.read.push(...keys); },
    sendPresenceUpdate: async (type, jid) => { calls.presence.push([type, jid]); },
    presenceSubscribe: async (jid) => { calls.subscribe.push(jid); },
    groupMetadata: async (jid) => ({ id: jid, subject: 'Grup Tes', participants: [
      { id: '6281@s.whatsapp.net', admin: 'admin' },
      { id: '6280000000000@s.whatsapp.net', admin: 'admin' },
      { id: '6282@s.whatsapp.net', admin: null },
    ] }),
  };
}

export function fakeMsg(over = {}) {
  const from = over.from ?? '6282@s.whatsapp.net';
  return {
    raw: { key: { id: 'ID' + Math.random(), remoteJid: from } },
    key: { id: 'KEY', remoteJid: from },
    id: 'KEY', type: 'conversation', text: '', from, isGroup: from.endsWith('@g.us'),
    sender: over.sender ?? from, senderAlt: undefined,
    userId: over.userId ?? over.sender ?? from,
    senderJids: [over.sender ?? from], senderNumber: '6282', pushName: 'Tester',
    timestamp: Date.now(), mentions: [], quotedParticipant: null, quoted: null, quotedText: '', quotedId: null, media: null, quotedMedia: null,
    ...over,
  };
}
