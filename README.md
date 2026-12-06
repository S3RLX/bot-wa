# WA Bot Baileys v3

Bot WhatsApp modular berbasis [`@whiskeysockets/baileys`](https://github.com/WhiskeySockets/Baileys) v7 (ESM).
Docs resmi: https://baileys.wiki · Migrasi v7: https://whiskey.so/migrate-latest

**Syarat: Node.js >= 22.13** (memakai `node:sqlite` bawaan, tanpa dependensi native).

## Fitur utama

| Area | Detail |
|---|---|
| Centang biru | `autoRead`: `off` / `commands` (hanya pesan perintah) / `all` |
| Animasi mengetik | `composing` atau `recording`, durasi mengikuti panjang balasan |
| Config realtime | Edit `config/settings.json` atau kirim `!set key nilai`. Tanpa restart |
| Hot reload command | Simpan file di `src/commands/` atau `!reload`. Bila file error, versi lama dipertahankan |
| Database | SQLite (WAL) + migrasi versi, repository per tabel, transaksi atomik |
| Log pesan | Semua pesan masuk disimpan di DB, retensi otomatis (`logging.retentionDays`), lihat via `!logs` |
| Level & XP | XP acak per pesan, level-up + bonus coins |
| Ekonomi | `daily`, `slot`, `transfer`, `leaderboard`, `profile` |
| Logika grup | Anti-link (hapus + warn + kick), welcome/goodbye kustom, mute, tagall, hidetag, kick |
| Utilitas | Pengingat tersimpan di DB (`remind`), AFK otomatis, polling, kalkulator aman |
| Keamanan | Anti-spam (auto-mute), cooldown per command, ban/unban, mode `self`, anti-call |
| Reaksi | ⏳ lalu ✅/⚠️/❌ pada setiap command |
| **Roblox** | `!roblox <username>`, `!roblox id <id>`, `!roblox search <kata>`: kartu profil + foto avatar, jumlah teman/followers, tanggal dibuat, status banned |
| **GitHub** | `!gh <user>`, `repos`, `stats` (grafik bahasa), `repo owner/nama` (+ blok `git clone`), `search` (user), `find` (repo) |
| **Cache** | TTL + LRU, persisten ke SQLite, de-duplikasi permintaan paralel, *stale-if-error* (data lama dipakai saat API down). Kelola dengan `!cache` |
| **UI bertema** | `ui.theme`: `fancy` / `classic` / `minimal`, footer kustom (`ui.footer`), blok kode WhatsApp, tabel & grafik monospace. Berubah realtime |
| **Tools** | `!json` (rapikan JSON, bisa reply pesan), `!hash`, `!base64`, `!time` (tabel zona waktu) |
| **HTTP client** | Timeout, retry + backoff, hormati `Retry-After`, pesan error ramah |

## Struktur

```
config/settings.json      # pengaturan realtime (otomatis dibuat)
src/
├── index.js              # bootstrap + graceful shutdown
├── config/               # env.js (boot) + settings.js (realtime, validasi)
├── core/                 # connection, messageHandler, pipeline, context, commandLoader, scheduler
├── middlewares/          # recordMessage → autoRead → afk → leveling → antiLink → commandRouter
├── database/             # sqlite, migrations, repositories/ (users, groups, messages, reminders, stats)
├── services/             # http, cache, roblox, github, presence, groupCache, identity (LID→PN)
├── events/               # group participants (welcome)
├── commands/             # general · economy · fun · utility · tools · group · owner
└── lib/                  # logger, serialize, calc, leveling, rateLimiter, utils
tests/                    # 36 tes tanpa jaringan (fetch palsu): npm test
```

## Menjalankan

```bash
npm install
cp .env.example .env     # isi OWNER_NUMBERS (opsional: GITHUB_TOKEN)
npm start                # scan QR, atau isi PAIRING_NUMBER
npm test
```

Setelah install berhasil, ganti `"latest"` di `package.json` dengan versi Baileys yang terpasang.

## Mengubah pengaturan tanpa restart

```
!set                      → daftar semua key
!set autoRead all
!set typing.type recording
!set typing.enabled off
!set prefixes !,.,#
!set mode self            → hanya owner yang dilayani
```
Mengedit `config/settings.json` langsung juga berlaku dalam ±0,3 detik. Nilai tidak valid atau JSON rusak ditolak dan konfigurasi lama tetap dipakai.

## Cache & API eksternal

```
!set cache.enabled off        → matikan cache
!set api.githubTtlSec 1800    → TTL hasil GitHub
!set api.robloxTtlSec 120
!set ui.theme classic
!cache                        → statistik   |  !cache clear gh:   |  !cache purge
```
GitHub tanpa token dibatasi 60 permintaan/jam per IP; cache membantu, dan `GITHUB_TOKEN` menaikkannya ke 5.000. Data Roblox memakai endpoint publik (`users`, `friends`, `thumbnails`). Hitungan sosial dan avatar bersifat opsional: bila gagal, profil tetap tampil.

## Menambah command

Di `execute()` tersedia juga `ui` (komponen bertema), `sendImage(url, caption)`, serta `app.cache`, `app.http`, `app.roblox`, `app.github`. Lempar `new UserError('pesan')` (dari `src/lib/errors.js`) untuk menampilkan pesan ramah tanpa stack trace.



`src/commands/<kategori>/nama.js`:

```js
export default {
  name: 'halo', aliases: ['hai'], description: 'Menyapa', usage: 'halo [nama]',
  // ownerOnly, groupOnly, adminOnly, botAdmin, cooldown: 5
  async execute({ sock, msg, args, text, reply, react, repos, cfg, isOwner, isAdmin, meta, target, app }) {
    await reply(`Halo ${text || 'kak'}!`);
  },
};
```

## Menambah middleware

Tulis `async (ctx, next) => { ...; return next(); }` lalu daftarkan di `src/middlewares/index.js`. Tidak memanggil `next()` = pipeline berhenti.

## Catatan Baileys v7 & identitas

- `printQRInTerminal` dihapus; QR dirender sendiri. Event diproses lewat `sock.ev.process()`.
- JID bisa berupa LID (`@lid`). ID user di database memakai nomor telepon (PN) bila tersedia (`remoteJidAlt`/`participantAlt`), selain itu LID. Resolusi tag LID→PN bersifat *best-effort* (metadata grup / `lidMapping`).
- Produksi: jalankan dengan PM2 (`pm2 start ecosystem.config.cjs`) atau Docker. Backup `data/bot.db` dan `sessions/` secara berkala; rotasi `logs/bot.log` dengan logrotate.

## Peringatan

Tidak berafiliasi dengan WhatsApp. Auto-read `all`, balasan massal, dan broadcast meningkatkan risiko pembatasan nomor. Gunakan secukupnya dan patuhi ToS WhatsApp.
