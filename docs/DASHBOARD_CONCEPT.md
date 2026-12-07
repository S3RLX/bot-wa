# Konsep Dashboard — "Quiet Console"

Dashboard adalah **ruang kontrol** bot, bukan etalase. Tujuannya: owner bisa memahami kondisi bot dalam
3 detik, mengubah perilakunya tanpa restart, dan merakit otomasi tanpa menulis kode.

## Riset referensi

Pola yang dirangkum dari referensi dashboard modern (Linear, Vercel, Grafana, Supabase, dan kumpulan
contoh dashboard SaaS 2026):

| Referensi | Yang diambil |
|---|---|
| **Linear** | *Quiet chrome*: UI diam, konten yang bicara. Satu warna aksen, navigasi ringkas, **palet perintah (Ctrl+K)**, kepadatan informasi tinggi tapi lega. |
| **Vercel** | Warna hanya untuk **makna** (hijau = sehat, kuning = perhatian, merah = bahaya). Tipografi dan spasi yang membuat hierarki, bukan kotak-kotak tebal. |
| **Grafana** | Mode gelap yang nyaman untuk dibaca lama, grafik area lembut dengan grid tipis, log berformat monospace. |
| **Supabase / n8n** | Konsol untuk developer: tabel + panel samping, dan **editor node** (kanvas titik-titik, kurva bezier, inspector kanan) untuk otomasi. |

## Prinsip desain

1. **Hierarki lewat tipografi & ruang**, bukan garis. Kartu hanya dipakai untuk mengelompokkan.
2. **Elevasi gelap**: semakin terang permukaan = semakin dekat ke pengguna (`--bg` → `--surface` → `--surface-3`).
3. **Satu aksen** (violet `#7c6cff`) untuk aksi utama & elemen aktif; warna semantik hanya untuk status.
4. **Realtime tanpa kebisingan**: indikator hidup (titik berdenyut), feed aktivitas, log SSE; tidak ada polling agresif (ringkasan 5 dtk).
5. **Keyboard-first**: Ctrl+K, Ctrl+S (simpan workflow), Delete (hapus node), Esc.
6. **Aman secara default**: bind `127.0.0.1`, token + cookie `HttpOnly; SameSite=Strict`, CSP tanpa `unsafe-inline`,
   tanpa CDN, tanpa `innerHTML` (anti-XSS), cek Origin + header `X-Requested-With`, rate-limit login.
7. **Aksesibel**: kontras AA, `aria-label` pada kontrol ikon, fokus terlihat, `prefers-reduced-motion`, tema gelap/terang.

## Token desain

| Token | Gelap | Terang |
|---|---|---|
| `--bg` | `#090a0e` | `#f4f5fa` |
| `--surface` / `-2` / `-3` | `#12141b` / `#171a23` / `#1e222d` | `#ffffff` / `#f7f8fc` / `#eef0f7` |
| `--text` / `-2` / `-3` | `#e8eaf0` / `#a4aabc` / `#6c7388` | `#12151f` / `#4a5166` / `#7b8197` |
| `--accent` | `#7c6cff` | `#6552f5` |
| `--ok` / `--warn` / `--err` / `--info` | `#2dd4a0` / `#f5a524` / `#f87171` / `#38bdf8` | sama |
| Radius | 14 px kartu, 9 px kontrol | |
| Font | `system-ui` (tanpa unduhan), `ui-monospace` untuk kode & log | |

## Peta halaman

```
Ringkasan   status • 4 kartu + sparkline • grafik 60 menit • aktivitas langsung • top command • sumber daya • kesehatan
Log Live    terminal SSE: filter level, cari, jeda
Workflow    daftar + template  →  editor node
Perintah    tabel + toggle aktif/nonaktif realtime • error • breaker
Pengguna    user/grup • ban/unban
Pesan       log pesan (DB) + live
Panggilan   riwayat penolakan telepon + pengaturan
Sistem      heal • maintenance • cache • breaker • error • kirim pesan manual
Pengaturan  form otomatis dari skema settings (simpan otomatis, tanpa restart)
```

## Konsep Workflow Node

Model mental: **Pemicu → Kondisi → Aksi**, seperti n8n versi ringan yang berjalan di dalam bot.

```
[Pesan masuk "halo"] ─▶ [Rentang jam 05–12] ─ya──▶ [Balas "Selamat pagi {{msg.pushName}}"]
                                              └tidak▶ [Balas "Halo {{msg.pushName}}!"]
```

* **Pemicu**: pesan (cocok teks/regex), perintah kustom, anggota grup masuk/keluar, panggilan, jadwal (tiap N menit).
* **Kondisi** (dua keluaran *ya/tidak*): cek teks, grup/pribadi/owner, rentang jam, peluang acak, bandingkan nilai.
* **Aksi**: balas, reaksi, kirim gambar, kirim ke chat, HTTP GET → variabel, atur variabel, tunda, beri coins, catat log, berhenti.
* **Template**: `{{msg.text}}`, `{{msg.pushName}}`, `{{user.coins}}`, `{{time}}`, `{{nama.field}}` (hasil HTTP); filter `|upper|lower|json|short`.
  Tanpa `eval`; hanya properti milik sendiri yang bisa dibaca.
* **Editor**: kanvas tak terbatas (pan, zoom scroll), seret node, tarik port keluaran → masukan, inspector otomatis dari katalog node
  di server (satu sumber kebenaran), *Rapikan* (auto-layout), *Uji workflow* dengan jejak tiap langkah + simulasi efek (tidak mengirim pesan).
* **Keamanan engine**: maks 40 langkah, maks 5 kunjungan per node (anti-loop), cooldown per trigger, `delay` ≤ 10 dtk,
  `coins` ≤ ±10.000, HTTP hanya URL publik (blokir localhost/jaringan privat/metadata cloud, tanpa redirect, batas 200 KB, timeout).

## Ekstensi node baru

Tambahkan satu entri di `src/services/workflow/nodes.js` (`fields`, `outputs`, `run`/`match`). Editor dan API
membaca katalog otomatis, tidak perlu mengubah frontend.
