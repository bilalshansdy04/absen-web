# Admin presensi

Next.js API dan portal admin untuk aplikasi presensi. Database tetap Turso/libSQL; foto dapat disimpan di Telegram, Cloudflare R2, atau penyimpanan kompatibel S3.

## Menjalankan

Salin `.env.example` ke `.env.local`, lalu isi URL/token Turso dan `JWT_SECRET`. Jalankan `npm ci` dan `npm run dev`. Untuk produksi, masukkan environment variable yang sama ke Vercel dan hubungkan repo ini sebagai project web.

## Pengaturan global

Masuk sebagai Super Admin, buka **Pengaturan**:

- **Tampilan aplikasi:** nama, warna utama, warna latar, dan logo. Nama/warna/logo di dalam web dan mobile dibaca melalui `/api/v1/branding`. Logo disajikan lewat proxy API sehingga referensi penyimpanan tidak terlihat di klien. Ikon launcher dan nama aplikasi di home screen HP tetap memerlukan build mobile baru.
- **Penyimpanan foto:** Telegram adalah pilihan awal. R2 membutuhkan `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, dan `R2_SECRET_ACCESS_KEY` (opsional `R2_REGION`, bawaan `auto`). Layanan S3 kompatibel membutuhkan `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, dan `S3_SECRET_ACCESS_KEY`. Semua kredensial R2/S3 hanya berada di environment Vercel. Klik **Uji penyimpanan**, lalu **Aktifkan pilihan**. Uji cloud mengunggah, membaca, dan menghapus objek sementara.
- **Telegram:** token bot dan channel tetap dikonfigurasi pada bagian Telegram yang sudah ada. Kredensial tidak dikirim ke mobile.

Pergantian penyimpanan berlaku untuk unggahan berikutnya. Referensi foto baru menyertakan prefix penyedia di kolom referensi foto yang sudah ada. Referensi lama tanpa prefix tetap dibaca dari Telegram, termasuk setelah pindah ke R2/S3. Jangan hapus kredensial penyedia lama selama masih ada foto di sana. Mobile selalu mengirim foto ke API Vercel; mobile tidak mengakses Telegram/R2/S3 langsung.

## Pemeriksaan

`npm run test:storage` memeriksa pemilihan penyedia dari referensi foto. `npx tsc --noEmit` dan `npm run build` memeriksa aplikasi web. Tes unggah nyata memerlukan kredensial penyimpanan yang sesuai dan dapat dijalankan melalui tombol uji di Pengaturan.
