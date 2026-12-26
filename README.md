# Logbook & Piket Pengurus | HIMESBANG FEB Unsoed

Aplikasi React + Vite + Tailwind CSS HIMESBANG FEB Unsoed untuk pengisian logbook kegiatan, verifikasi bukti, evaluasi keaktifan, dan pengelolaan master data.

## Menjalankan aplikasi

Gunakan Node.js 18 atau lebih baru:

```bash
npm install
npm run dev
npm run build
```

Kamera dan GPS memerlukan izin browser serta HTTPS atau `localhost`. Bukti foto diambil langsung dari kamera perangkat, diperiksa dengan tiga sampel lokasi, lalu diberi watermark pada canvas.

## Akun demo

Halaman login menyediakan quick login:

| Peran | Username | Password |
| --- | --- | --- |
| Sekum / evaluator | `sekum` | `sekum123` |
| Personalia / evaluator | `personalia` | `personalia123` |
| Pengurus biasa | `pengurus01` | `pengurus123` |

Data awal berisi 60 akun simulasi. Pengurus biasa hanya menerima data logbook pribadinya pada konteks aplikasi; skor dan rekap hanya diberikan ke halaman evaluator.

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
- Pengiriman saat offline disimpan di IndexedDB (dengan fallback `localStorage`) dan antrean dicoba kembali saat koneksi pulih atau diminta dari halaman riwayat.
- Evaluator dapat membuat sertifikat Best Staff bulanan dan mengunduhnya sebagai PNG atau PDF.

Antrean offline saat ini hanya menyinkronkan data ke penyimpanan lokal browser. Tanpa backend, data tidak terkirim ke server, perangkat lain, atau evaluator secara daring; gunakan backend dengan autentikasi dan kontrol akses sebelum mengandalkan fitur ini untuk operasi lintas perangkat.

## Catatan keamanan

Aplikasi ini adalah prototipe sisi-klien: akun dan password, PIN, sesi persisten, serta data disimpan di browser (`localStorage` / `sessionStorage`). Fitur salin kredensial secara sengaja mengekspos password untuk distribusi organisasi dan sebaiknya hanya digunakan melalui kanal tepercaya. Kunci PIN dashboard mengurangi akses tanpa sengaja pada sesi browser, tetapi bukan pengganti autentikasi server dan dapat dilewati oleh pengguna yang mengubah kode atau penyimpanan browser. Pembatasan role mencegah skor muncul pada state/context dan halaman pengurus biasa, tetapi tidak memberi privasi kuat terhadap pemeriksaan penyimpanan browser. Antrean offline juga hanya menyimpan data lokal; tidak ada backend untuk sinkronisasi lintas perangkat. Untuk produksi, pindahkan autentikasi, validasi izin, dan penyimpanan ke backend dengan kontrol akses per peran.

Ekstraksi PDF/gambar KSM melalui Gemini Flash bersifat opsional dan hanya berjalan setelah operator menyetujui pengiriman file ke Google. `VITE_GEMINI_API_KEY` terpapar di bundle browser dan tidak aman sebagai secret produksi; gunakan backend proxy dengan pembatasan akses dan kuota. Teks KSM, jadwal, koordinat sekretariat, dan pengajuan tukar jadwal selain itu tersimpan lokal di browser.
