# WA Bot Baileys

Bot WhatsApp modular berbasis [`@whiskeysockets/baileys`](https://github.com/WhiskeySockets/Baileys) (v7, ESM, Node.js >= 20).

Dokumentasi resmi: https://baileys.wiki · Panduan migrasi v7: https://whiskey.so/migrate-latest

## Struktur

```
src/
├── index.js              # entry point
├── config/index.js       # konfigurasi dari .env
├── core/
│   ├── connection.js     # socket, auth, reconnect, event
│   ├── handler.js        # parsing prefix, permission, cooldown
│   └── commandLoader.js  # auto-load command
├── commands/             # satu file = satu command
│   ├── general/  group/  owner/
└── lib/                  # logger, serialize, utils
sessions/                 # data login (jangan di-commit)
```

## Menjalankan

```bash
npm install
cp .env.example .env      # lalu edit
npm start
```

- **QR**: biarkan `PAIRING_NUMBER` kosong, scan QR di terminal.
- **Pairing code**: isi `PAIRING_NUMBER=628xxx`, masukkan kode di WhatsApp > Perangkat tertaut > Tautkan dengan nomor telepon.

Setelah `npm install` berhasil, ganti `"latest"` di `package.json` dengan versi yang terpasang agar build konsisten.

## Menambah command

Buat file di `src/commands/<kategori>/nama.js`:

```js
export default {
  name: 'halo',
  aliases: ['hai'],
  description: 'Menyapa',
  // ownerOnly: true, groupOnly: true, cooldown: 5,
  async execute({ sock, msg, args, text, reply, isOwner, prefix }) {
    await reply('Halo!');
  },
};
```

## Catatan Baileys v7

- `printQRInTerminal` sudah dihapus, QR dirender sendiri lewat `qrcode-terminal`.
- JID bisa berupa **LID** (`@lid`). Bot memeriksa owner dari JID utama dan versi alternatifnya (`remoteJidAlt` / `participantAlt`).
- Event diproses lewat `sock.ev.process()`, dan `messages.upsert` selalu di-loop semua isinya.
- Produksi: pakai store berbasis database untuk menyimpan pesan, dan jalankan dengan PM2 (`pm2 start ecosystem.config.cjs`) atau Docker.

## Peringatan

Proyek ini tidak berafiliasi dengan WhatsApp. Hindari spam, broadcast massal, atau otomasi yang melanggar ToS WhatsApp, karena nomor bisa diblokir.
