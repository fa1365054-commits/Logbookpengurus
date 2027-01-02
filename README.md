# Sistem Informasi HIMESBANG | FEB Unsoed

Aplikasi React + Vite + Tailwind CSS HIMESBANG FEB Unsoed untuk pengisian logbook kegiatan, verifikasi bukti, evaluasi keaktifan, dan pengelolaan master data.

## Menjalankan aplikasi

Gunakan Node.js 18 atau lebih baru:

```bash
npm install
npm run dev
npm run build
```

Kamera dan GPS memerlukan izin browser serta HTTPS atau `localhost`. Bukti foto diambil langsung dari kamera perangkat, diperiksa dengan tiga sampel lokasi, lalu diberi watermark pada canvas.

## Supabase (opsional)

Untuk memakai akun dan data cloud, isi `.env.local` dan environment Vercel dengan `VITE_SUPABASE_URL` serta `VITE_SUPABASE_ANON_KEY`. `VITE_SUPABASE_URL` sebaiknya URL root proyek; klien juga menghapus suffix `/rest/v1` atau `/functions/v1` agar endpoint Edge Function dibentuk dari root. Jangan pernah menaruh service-role key pada variabel `VITE_*`.

Sebelum mengaktifkan koneksi:

1. Terapkan `supabase/migrations/20261226000000_himesbang_cloud_security.sql`, `supabase/migrations/20261231000000_konfigurasi_piket_single_row.sql`, lalu `supabase/migrations/20270101000000_profile_avatars.sql` melalui SQL Editor Supabase. Migration pertama mengaktifkan RLS dan memastikan `id` pada tabel logbook dan pengajuan tukar jadwal bertipe UUID. ID lama yang bukan UUID valid atau memiliki foreign key penghalang akan membuat migration berhenti; backup dan migrasikan relasi tersebut terlebih dahulu. Migration kedua menggabungkan konfigurasi ke satu baris `konfigurasi_piket` dengan `id = 'default'`. Migration ketiga menambahkan URL avatar serta bucket `avatars` dan kebijakan upload milik pengguna.
2. Buat bucket Storage bernama `bukti-piket` dan tandai sebagai public agar bukti memiliki URL publik. Bucket `avatars` disiapkan oleh migration profil dan juga bersifat public.
3. Deploy Edge Function `himesbang-auth` dari `supabase/functions/himesbang-auth`. Pastikan environment function berisi `SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY`; service-role key hanya boleh berada di server.
4. Pastikan akun awal sudah tersedia di `pengurus_accounts`. Hash SHA-256 lama akan ditingkatkan menjadi PBKDF2 server-side saat login pertama yang berhasil.

Jika Supabase tidak tersedia, aplikasi tetap memakai penyimpanan lokal browser. Data lokal bukan salinan lintas perangkat dan tidak dapat disinkronkan sebelum pengguna berhasil login ke cloud. Foto di bucket public dapat diakses siapa pun yang memiliki URL.

## Akun admin awal

Pada inisialisasi lokal tersedia dua akun admin:

| Peran | Username/NIM | Password awal |
| --- | --- | --- |
| Sekretaris Umum | `sekum` | `sekum2027` |
| Personalia | `personalia` | `personalia2027` |

Ganti password awal setelah login. Admin dapat menambahkan atau mengimpor daftar pengurus melalui Master Data.

## Import pengurus

CSV dapat menggunakan delimiter koma atau titik koma. Kolom yang didukung:

```text
nama;username;password;bidang;jabatan;status
```

Nama bidang dan jabatan harus sama dengan master data. Status `Nonaktif` membuat akun tidak dapat login dan tetap mempertahankan riwayatnya.

## Fitur operasional

- Evaluator dapat membuat, menutup, dan memperpanjang sesi kegiatan. Pengurus hanya dapat memilih sesi yang masih terbuka dan belum melewati deadline.
- Dashboard evaluator memiliki empat menu internal. Menu Jadwal Piket menyatukan pengelolaan manual, Auto-Schedule KSM, dan Reminder PNG Kabinet; Master Data tetap tersedia sebagai menu utama.
- Dashboard evaluator meminta PIN enam digit per sesi browser, dapat dikunci kembali dari sub-tab Atur Sekre, dan PIN dapat diubah di sana. Akun pengurus memiliki halaman Absen Piket dengan GPS radius sekretariat, foto masuk/pulang ber-watermark, timer durasi minimum, pengajuan izin dengan pengganti, dan bukti di antrean offline.
- Personalia dan Sekum dapat mengkalibrasi koordinat sekretariat serta mengelola radius geofence. Roster aktif dapat dilihat semua pengurus di tab Jadwal Piket, sementara formulir pertukaran jadwal tersedia di bawah tab Absen Piket untuk ditinjau Personalia/Sekum.
- Absen piket mendukung mode Piket Biasa sesuai roster dan Piket Pengganti dengan nama pengurus yang digantikan; mode pengganti tetap memerlukan foto kamera, GPS, dan radius sekretariat.
- Login mendukung sesi perangkat persisten, ubah password sendiri, dan widget jadwal hari ini sebelum login. Personalia/Sekum dapat membuat akun massal dari NIM serta mereset password pengurus ke NIM melalui Dashboard > Atur Sekre.
- Fitur Auto-Schedule KSM dan Reminder PNG di dalam menu Dashboard > Jadwal Piket hanya dapat diakses role Admin, Sekum, atau Personalia. Pengguna tersebut dapat mengelola KSM dan merender poster reminder 1080×1350 untuk dibagikan, disalin, atau diunduh.
- Widget On-Duty menampilkan shift piket aktif, hitung mundur durasi minimum, bukti foto masuk, dan ringkasan roster hari ini.
- Pengurus dapat mengajukan izin atau sakit dengan lampiran bukti; evaluator dapat meninjau pengajuan dan rekap kehadiran membedakan izin dari alfa.
- Pengurus dapat mengganti atau menghapus foto profil; foto dipotong persegi dan dikompres di browser, lalu disimpan ke bucket avatar atau sebagai fallback lokal/cloud.
- Pengiriman saat offline disimpan di IndexedDB (dengan fallback `localStorage`) dan antrean dicoba kembali saat koneksi pulih atau diminta dari halaman riwayat.
- Evaluator dapat membuat sertifikat Best Staff bulanan dan mengunduhnya sebagai PNG atau PDF.

## Catatan keamanan

Akun cloud diverifikasi oleh Edge Function; RLS membatasi pembacaan dan perubahan data berdasarkan akun. Data yang dibuat offline tetap berada di perangkat sampai koneksi cloud tersedia. PIN dashboard tetap hanya perlindungan UI, bukan pengganti role server. Jika memakai mode lokal, akun dan data tetap berada di browser (`localStorage` / `sessionStorage`), sehingga perlindungan lintas perangkat tidak tersedia. Fitur salin/reset kredensial mengekspos password awal dan hanya boleh digunakan melalui kanal tepercaya.

Ekstraksi PDF/gambar KSM melalui Gemini Flash bersifat opsional dan hanya berjalan setelah operator menyetujui pengiriman file ke Google. `VITE_GEMINI_API_KEY` terpapar di bundle browser dan tidak aman sebagai secret produksi; gunakan backend proxy dengan pembatasan akses dan kuota. Teks KSM, jadwal, koordinat sekretariat, dan pengajuan tukar jadwal selain itu tersimpan lokal di browser.
