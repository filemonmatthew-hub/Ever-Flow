# Ever-Flow online: cara memasang

Pakai data contoh dulu. Jangan masukkan data asli ortu sebelum semua langkah selesai.
Nama menu di dashboard bisa sedikit berbeda.

## Cara berpindah menu

- Setiap menu yang dibuka muncul sebagai **tab di atas**. Isian yang belum disimpan tidak hilang saat pindah tab. Tekan × untuk menutup tab.
- Di halaman transaksi ada **Data Baru** (untuk mencatat) dan **Daftar** (untuk melihat, mengubah, dan menghapus).
- Tekan "Ubah" di daftar, formulirnya terbuka sendiri.

## 1. Project Supabase
Sudah dibuat: `buku-distributor` (Singapore), tabel dan aturan akses dua lapis sudah terpasang.
Aktifkan verifikasi dua langkah di akun Supabase.

## 2. Email konfirmasi lewat Gmail
Satu Gmail pengirim dipakai untuk semua perusahaan. Orang yang daftar boleh pakai email apa saja.
1. Di Gmail pengirim: aktifkan verifikasi 2 langkah, lalu buat "App password".
2. Supabase > Authentication > Emails > SMTP Settings: nyalakan custom SMTP.
   Host `smtp.gmail.com`, port `465`, Sender email dan Username = alamat Gmail itu, password = App password.
   App password hanya ditempel di Supabase, jangan di file aplikasi atau di chat.
3. Authentication > Sign In / Providers: Email nyala, "Allow new users to sign up" nyala,
   **"Confirm email" harus nyala**. Panjang kata sandi minimal 8.

## 3. Sambungkan aplikasi
Sudah diisi di `web/config.js` dan `web/vercel.json`.

## 4. Pasang di Vercel
    cd web
    npx vercel --prod
Salin alamat hasilnya ke Supabase > Authentication > URL Configuration (Site URL dan Redirect URLs).

## Login dengan Google (opsional, setelah langkah 4)
1. Buka https://console.cloud.google.com, buat project baru.
2. Menu "Google Auth Platform": isi nama aplikasi dan email, pilih audience **External**, lalu **Publish app**.
3. Clients > Create client > **Web application**.
   - Authorized JavaScript origins: alamat web dari Vercel.
   - Authorized redirect URIs: `https://khwqrmhjmlfprwvlyvia.supabase.co/auth/v1/callback`
4. Salin Client ID dan Client Secret ke Supabase > Authentication > Sign In / Providers > Google, lalu nyalakan.
   Client Secret hanya ditempel di Supabase.
5. Muat ulang web: tombol "Masuk dengan Google" muncul sendiri.

## Mengizinkan orang membuat perusahaan
Hanya email yang terdaftar yang bisa membuat perusahaan. Orang yang sekadar ditambahkan ke perusahaan tidak perlu ini.
Di SQL Editor Supabase (huruf kecil semua):

    insert into private.pembuat values ('email@gmail.com');

## Memulihkan data dari cadangan
Database menyimpan satu cadangan per hari ubah, 30 hari terakhir. Lihat dulu tanggalnya:

    select tanggal, versi from private.cadangan
    where usaha_id = (select id from public.usaha where nama = 'NAMA PERUSAHAAN') order by tanggal desc;

Lalu pulihkan (ganti nama dan tanggalnya), kemudian muat ulang aplikasi:

    update public.data d set isi = c.isi, versi = d.versi + 1, diubah_pada = now()
    from private.cadangan c, public.usaha u
    where u.nama = 'NAMA PERUSAHAAN' and c.usaha_id = u.id and d.usaha_id = u.id and c.tanggal = '2026-12-29';

Cadangan ini ada di database yang sama. Kalau akun Supabase hilang, cadangannya ikut hilang, jadi tetap ekspor Excel tiap minggu.

## 5. Uji coba
- [ ] Daftar akun pertama, klik tautan di email, lalu masuk.
- [ ] Buat perusahaan, isi kata sandi perusahaan dan jumlah orang.
- [ ] Di menu Keamanan, tambahkan email orang kedua. Orang itu daftar akun sendiri, lalu pilih perusahaan.
- [ ] Email yang tidak ditambahkan tidak melihat perusahaan itu.
- [ ] Data yang diisi di laptop muncul di HP.

## Sebelum dipakai dengan data asli
- Aktifkan verifikasi dua langkah di akun Google ortu, Supabase, Vercel, dan GitHub.
- Paket gratis: project bisa dijeda kalau sepi, dan cadangannya tidak bisa diunduh. Ekspor Excel tiap minggu, atau naik ke Pro.
- Vercel Hobby hanya untuk pemakaian non-komersial. Untuk dipakai usaha, pindah ke paket berbayar.

## Kalau lupa kata sandi
**Akun:** di halaman masuk, tekan **Lupa kata sandi?**, isi email, lalu buka tautan di email itu.

**Perusahaan (hanya pemilik):** pilih perusahaannya, tekan **Lupa kata sandi perusahaan?**, buka tautan di email, lalu pilih perusahaannya. Tautan berlaku untuk ini selama 30 menit setelah dibuka. Perlu migrasi `20261230_reset_sandi_usaha.sql`.

Kedua cara ini bergantung pada email, jadi email pemilik harus memakai verifikasi 2 langkah.

Cadangan kalau email pemilik juga tidak bisa dibuka:

Di SQL Editor (ganti nama dan sandi barunya, lalu ganti lagi dari menu Keamanan):

    update private.sandi_usaha set hash = extensions.crypt('sandi-sementara-baru', extensions.gen_salt('bf', 10))
    where usaha_id = (select id from public.usaha where nama = 'NAMA PERUSAHAAN');
    delete from private.percobaan;

Kalau ada dua perusahaan bernama sama, pakai id-nya dari tabel `usaha`.

## Cek anti-robot (Cloudflare Turnstile)
1. Buka https://dash.cloudflare.com > **Turnstile** > **Add widget**. Hostname: `ever-flow.my.id`. Mode: **Managed**.
2. Tempel **Site Key** ke `turnstile:''` di `web/config.js`, lalu push. Tunggu sampai situsnya selesai diperbarui.
3. Baru setelah itu: Supabase > Authentication > Attack Protection > nyalakan **CAPTCHA protection**, pilih Turnstile, tempel **Secret Key**.

Urutannya penting. Kalau Supabase dinyalakan sebelum Site Key terpasang, tidak ada yang bisa masuk. Untuk mematikan, matikan dulu di Supabase.

## Kalau HP autentikator hilang
Pastikan dulu yang meminta memang pemilik akunnya. Lalu di SQL Editor:

    delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'email@gmail.com');

## Kalau HP hilang atau akun dibobol
Ganti kata sandi akun dan perusahaan, lalu keluarkan sesi:

    delete from private.sesi where email = 'email@gmail.com';

## Daftar dan detail

- Klik judul kolom untuk mengurutkan (klik lagi untuk urutan sebaliknya). Di HP, pakai pilihan **Urutkan**.
- Klik baris, nama, atau nomor untuk melihat detailnya. Dari detail bisa diubah, dan bisa pindah ke data yang terkait.
- **Stok** menampilkan mutasi tiap barang: tanggal, sumber, masuk, keluar, dan saldo untuk rentang tanggal yang dipilih.

## Faktur, kode barang, dan retur

- Setiap barang punya **kode**. Barang baru diberi kode otomatis kalau dikosongkan.
- Di faktur dan pesanan, tekan **Tambah barang** atau klik barisnya untuk membuka **Rincian barang**. Tombol jam di samping harga menampilkan riwayat harga dan diskon.
- Diskon boleh bertingkat, misalnya `10+5+5`.
- Klik faktur untuk melihat **Rincian barang** dan **Informasi faktur** (pembayaran dan retur).
- Retur penjualan dan retur pembelian ada di menu terpisah. Pilih **Retur dari**: Faktur atau Tanpa faktur, pilih **Retur barang baik** atau **Retur barang rusak** (berlaku untuk semua barang di retur itu), lalu isi rincian barang.

## Hapus perusahaan

Pemilik bisa menghapus perusahaan di **Keamanan** → **Hapus perusahaan ini**: ketik nama perusahaan dan kata sandinya, lalu tekan tombol dua kali. Semua datanya terhapus permanen, jadi ekspor dulu kalau masih perlu.

## Data contoh

Di perusahaan yang masih kosong, buka **Impor Data** lalu tekan **Isi data contoh lengkap**. Semua menu terisi data karangan untuk uji coba. Jangan dipakai di perusahaan asli.

## Akun perkiraan

Menu **Akun Perkiraan** (di Lainnya) berisi akun bawaan dan akun buatan sendiri: tipe akun, kode, nama, sub akun, catatan, informasi bank, dan saldo awal.

- Akun tipe **Kas & Bank** muncul di pilihan "Lewat" saat menerima atau membayar uang, misalnya untuk memisahkan rekening BCA dan Mandiri.
- Akun tipe **Beban** dan **Beban Lain** muncul di kategori biaya.
- Saldo awal masuk ke Neraca dengan lawan akun Modal. Piutang, utang, dan persediaan tidak diisi di sini.
- Tipe lain tercatat di daftar dan laporan lewat saldo awalnya, belum bisa dipilih di transaksi.

## Penomoran transaksi

Menu **Penomoran** mengatur bentuk nomor tiap jenis transaksi: nama, tipe transaksi, kapan diulang (harian, bulanan, tahunan, atau tidak), jumlah digit, dan komponennya. Contoh: `SI.2026.12.00123`.

- Urutan komponen bisa diubah dengan digeser.
- Tanpa pengaturan, nomor tetap standar (PJ-001, PB-001, dan seterusnya).
- Kalau satu jenis punya lebih dari satu penomoran, pilih di kotak **Nomor** pada formulirnya.
- Untuk melanjutkan nomor dari aplikasi lama: tekan **Ubah** pada penomorannya, lalu isi **Nomor berikutnya** di "Counter per periode".
- Nomor transaksi yang sudah tersimpan tidak berubah.

## Log aktivitas

Menu **Log Aktivitas** menampilkan siapa melakukan apa dan kapan: simpan, ubah, hapus, impor, masuk ke perusahaan, salah kata sandi, tambah atau keluarkan orang. Catatan disimpan terpisah di server selama 2 tahun dan tidak bisa diubah atau dihapus dari aplikasi. Perubahan sebelum fitur ini dipasang tidak tercatat.

- Di **Kas & Bank**, kategori biaya bisa dipilih atau diketik sendiri. Kategori baru otomatis masuk Akun Perkiraan (tipe Beban).

## Cari cepat dan Beranda

- Tombol **Cari apa saja** (pojok kanan bawah, atau Ctrl+K) membuka menu, barang, toko, pemasok, dan nomor faktur.
- Kotak angka di Beranda bisa ditekan untuk membuka menunya.
- Grafik: pilih 3, 6, atau 12 bulan, lalu tekan satu bulan untuk melihat barang terlaris dan toko teratas.
- Jatuh tempo bisa disaring: sudah lewat, 7 hari ke depan, harus ditagih, atau harus dibayar.
