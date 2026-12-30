<img src="logo/ever-flow.svg" width="72" alt="Logo Ever-Flow">

# Ever-Flow

Aplikasi pembukuan untuk distributor alat listrik dan peralatan rumah tangga: penjualan, pembelian, retur, stok (FIFO), piutang dan utang, kas, laporan, impor dan ekspor Excel, serta cetak.

**Status: uji coba.** Pakai data contoh dulu.

## Masuk dua lapis
1. Akun pengguna: email dan kata sandi (atau Google, kalau dinyalakan di Supabase).
2. Perusahaan: kata sandi perusahaan. Pembuatnya menjadi pemilik dan menentukan siapa serta berapa orang (1–10) yang boleh masuk.

Aturan akses ditegakkan di database (`supabase.sql`), bukan hanya di tampilan.

## Teknologi
HTML, CSS, dan JavaScript tanpa framework. Supabase (Postgres dan Auth) untuk akun dan data. Vercel untuk hosting.

## Isi repo
| Lokasi | Isi |
|---|---|
| `src/` | kode sumber: tampilan, perhitungan akuntansi, login |
| `web/` | hasil build yang di-deploy |
| `build.py` | merakit `src/` menjadi `web/` |
| `supabase.sql` | tabel dan aturan akses |
| `migrasi/` | perubahan untuk database yang sudah terpasang |
| `tests/` | tes aturan akses |
| `PANDUAN.md` | cara memasang dan memulihkan akses |

## Mode demo
`web/demo.html` bisa dibuka tanpa login. Isinya data karangan, tidak memuat Supabase, dan kembali seperti semula saat dimuat ulang. Kodenya di `src/demo.js` dan ikut dirakit oleh `build.py`.

## Mengubah dan deploy
Ubah file di `src/`, jangan `web/app.js` atau `web/index.html` langsung.

    python build.py
    git add .
    git commit -m "apa yang diubah"
    git push

Di Vercel, sambungkan repo ini dan set **Root Directory** ke `web`.

## Tes hitungan

    node tests/hitungan.test.mjs

Memeriksa FIFO, laba rugi, neraca, piutang, utang, kas, dan angka di layar laporan. Selain contoh yang dihitung manual, ratusan pembukuan acak dicocokkan dengan perhitungan kedua yang ditulis terpisah. Semua tes juga jalan otomatis di GitHub setiap push.

## Tes aturan akses

    npm install --no-save @electric-sql/pglite
    node tests/rls.test.mjs
    node tests/penguatan.test.mjs

## Keamanan
`web/config.js` hanya berisi URL project dan *publishable key*, yang memang boleh terlihat di browser. Jangan pernah menaruh `service_role`, secret key, App password, atau Client Secret di repo ini.

## Yang belum
- Menyalakan CAPTCHA protection di Supabase (Site Key sudah terpasang, caranya di `PANDUAN.md`).
- Uji impor dengan file asli dari aplikasi lama dan uji cetak di Epson LX-300.
