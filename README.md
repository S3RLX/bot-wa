# WA Bot Baileys v4

Bot WhatsApp modular berbasis [`@whiskeysockets/baileys`](https://github.com/WhiskeySockets/Baileys) v7 (ESM) dengan **dashboard web realtime**,
**workflow node visual**, **pembuat stiker**, SQLite, cache, dan **self-healing**.
Docs Baileys: https://baileys.wiki · Migrasi v7: https://whiskey.so/migrate-latest

**Syarat:** Node.js ≥ 22.13 · `ffmpeg` (hanya untuk stiker video/GIF) · `sharp` (terpasang otomatis lewat `npm install`)

![Dashboard](docs/screenshots/overview-dark.png)

## Mulai cepat

```bash
npm install
cp .env.example .env        # isi OWNER_NUMBERS
npm start                   # scan QR / isi PAIRING_NUMBER untuk pairing code
npm run demo                # coba dashboard dengan data contoh, tanpa WhatsApp
npm test                    # 82 tes (sharp & ffmpeg sungguhan dipakai bila tersedia)
```

Dashboard: `http://127.0.0.1:3000` — token tampil di console dan tersimpan di `data/dashboard.token`.
Setelah `npm install` berhasil, ganti `"latest"` Baileys di `package.json` dengan versi yang terpasang.

## Fitur

| Area | Detail |
|---|---|
| **Dashboard** | Ringkasan (grafik 60 mnt, feed langsung), log live, perintah (toggle), pengguna/grup, pesan, panggilan, sistem, pengaturan otomatis dari skema. Tema gelap/terang, palet perintah `Ctrl+K`. Konsep: [docs/DASHBOARD_CONCEPT.md](docs/DASHBOARD_CONCEPT.md) |
| **Workflow node** | Editor visual Pemicu → Kondisi → Aksi (18 jenis node), template `{{...}}`, HTTP GET aman, uji coba dengan jejak langkah, jadwal, perintah kustom |
| **Stiker** | `sticker` (crop/full/circle, gambar+video+GIF, pack/author kustom), `take`, `toimg`, `stext`, `smeme`; metadata EXIF paket WhatsApp |
| **Tolak telepon** | Otomatis `rejectCall` + pesan pemberitahuan + catatan DB + blokir setelah N kali (opsional) + owner dikecualikan |
| **Self-healing** | Circuit breaker per perintah (half-open), timeout perintah, watchdog koneksi, `!heal` / tombol Heal, pemulihan `settings.json` rusak dari backup, antrean pesan per-chat |
| **Maintenance** | Auto-bersih cache kedaluwarsa, tekanan memori, file sementara, rotasi log, rawat DB — interval & ambang realtime |
| **Cache** | TTL + LRU + SQLite, de-dup permintaan paralel, stale-if-error |
| **Command (±48)** | general, economy (daily streak, slot beranimasi, transfer), fun, utility (Roblox, GitHub, remind, AFK), media, tools kode (`code`, `diff`, `json`, `hash`, `base64`, `time`), group (anti-link, welcome, warn, promote, link, …), owner |
| **Engine blok kode** | Deteksi bahasa, nomor baris, wrap, pemecah otomatis untuk pesan panjang, diff LCS, pohon JSON, query path |
| **Realtime** | Konfigurasi (`config/settings.json` / `!set` / dashboard), hot-reload command, SSE dashboard — semua tanpa restart |

## Dashboard & keamanan

* Default bind `127.0.0.1`. Untuk akses jarak jauh pakai **SSH tunnel** atau **reverse proxy HTTPS**; jangan buka langsung ke internet.
* Login token → cookie `HttpOnly; SameSite=Strict`; cek Origin + `X-Requested-With`; rate-limit login; CSP tanpa `unsafe-inline`; tanpa CDN.
* Docker: `docker run -p 127.0.0.1:3000:3000 ...` (image sudah memasang ffmpeg).

## Workflow (contoh)

```
[Pesan masuk "halo"] ─▶ [Rentang jam 05–12] ─ya──▶ [Balas "Selamat pagi {{msg.pushName}}"]
                                              └tidak▶ [Balas "Halo {{msg.pushName}}!"]
```
Buat di dashboard → Workflow, atau pilih template. Variabel: `{{msg.text}}`, `{{msg.pushName}}`, `{{user.coins}}`, `{{time}}`, `{{nama.field}}`.
`!wf list|on|off <id>` mengelola dari chat. Batas keamanan: 40 langkah, anti-loop, cooldown, HTTP hanya URL publik (blokir jaringan privat/metadata cloud).

## Perintah penting

```
!help [kategori|perintah|search kata]   !sticker [crop|full|circle] [paket | author]   !take  !toimg  !stext  !smeme atas | bawah
!roblox <user>   !gh <user>   !code [-n] [-w 40] [-l lang]   !diff A --- B   !json [-m|-k] [.path]
!set <key> <nilai>   !cmd off|on <nama>   !health   !heal   !maintenance   !wf   !calls   !dashboard   !cache
```

## Pengaturan realtime (contoh)

```
!set call.block on          !set call.blockAfter 3       !set autoRead all
!set sticker.pack MyPack    !set typing.type recording   !set ui.theme classic
!set maintenance.maxRssMb 500   !set health.breakerThreshold 3   !set workflows.enabled off
```

## Struktur

```
config/settings.json         # pengaturan realtime (+ .bak otomatis)
src/
├── index.js  config/        # bootstrap, env (boot) + settings (realtime)
├── core/                    # createApp, connection, pipeline, context, queue/bus, scheduler, commandLoader
├── middlewares/             # recordMessage → autoRead → afk → leveling → antiLink → workflows → commandRouter
├── services/                # http, cache, roblox, github, sticker, health, maintenance, presence, groupCache
│   └── workflow/            # nodes (katalog), engine, net (guard SSRF)
├── dashboard/               # server, api, public/ (index.html, app.css, lib.js, app.js, workflow.js)
├── database/                # sqlite, migrations (v3), repositories/
├── events/                  # call (tolak telepon), groupParticipants
├── commands/                # general economy fun utility media tools group owner
└── lib/                     # logger, ui, codeblock, webpExif, calc, template, flags, ...
scripts/demo.js  tests/  docs/
```

## Catatan Baileys v7

`printQRInTerminal` dihapus (QR dirender manual) · event lewat `sock.ev.process()` · JID bisa `@lid` (ID user di DB memakai nomor telepon bila tersedia) ·
pesan diproses lewat antrean per-chat sehingga perintah lambat tidak memblokir chat lain.

## Peringatan

Tidak berafiliasi dengan WhatsApp. Auto-read `all`, balasan massal, dan broadcast meningkatkan risiko pembatasan nomor. Gunakan secukupnya dan patuhi ToS WhatsApp.
