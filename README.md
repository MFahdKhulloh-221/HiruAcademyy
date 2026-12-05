# HIRU Academy

HIRU Academy adalah aplikasi web untuk belajar bahasa Jepang. Siswa bisa mencari program, mengikuti tes penempatan, belajar dari materi per bab, mengerjakan latihan, dan melihat perkembangan belajar. Admin mengelola materi, soal, publikasi, serta akses siswa dari panel terpisah.

| Kalau kamu ingin… | Mulai dari… |
| --- | --- |
| Memahami produk tanpa membaca kode | [Cara kerja HIRU Academy](#cara-kerja-hiru-academy) |
| Menjalankan aplikasi di komputer sendiri | [Panduan lokal](#panduan-lokal) |
| Mengubah fitur atau mencari letak kode | [Arsitektur dan API](#arsitektur-dan-api) dan [Panduan kontributor dan agen AI](#panduan-kontributor-dan-agen-ai) |

## Cara kerja HIRU Academy

1. **Pengunjung** melihat katalog program dan artikel, bisa mengikuti *Placement Test* untuk mendapat rekomendasi level, lalu mendaftar sebagai siswa.
2. **Siswa** membuka dashboard untuk melanjutkan belajar. Tergantung program dan aksesnya, siswa dapat membuka video, modul, flashcard, latihan membaca atau menyimak, serta mengerjakan Checkpoint dan Try Out. Hasil dan progres bisa dilihat kembali di aplikasi.
3. **Admin** menyusun dan menerbitkan konten, mengelola program dan penawaran, serta memeriksa tagihan. Pembayaran diverifikasi secara manual; membuka WhatsApp atau menandai tagihan sudah dibayar tidak langsung mengaktifkan akses.

**Istilah yang sering muncul:** JLPT adalah ujian kemampuan bahasa Jepang dengan level N5 (pemula) sampai N1 (mahir). *Placement Test* membantu memilih level awal, *Checkpoint* menguji pemahaman materi, dan *Try Out* merupakan simulasi ujian, bukan hasil resmi JLPT. *Sensei* berarti pengajar; paket dengan Sensei bisa memberi akses ke jadwal kelas dan rekaman sesuai hak akses siswa.

Aplikasi punya dua peran akun: `student` dan `admin`. Free, LMS (Belajar Mandiri), dan LMS + Sensei adalah **paket akses**, bukan peran yang berbeda. Siswa memakai dashboard yang sama; konten yang tersedia mengikuti status, hak akses, dan publikasi. Katalog awal mencakup Dasar, JLPT N5–N1, SSW Pengolahan Makanan, dan Interview. Keberadaan program di katalog tidak berarti program tersebut bisa dibeli atau seluruh materinya tersedia.

| Area | Halaman utama | Yang tersedia |
| --- | --- | --- |
| Publik | `/`, `/program`, `/placement`, `/blog` | Informasi program dan penawaran, tes penempatan, artikel terbit. |
| Akun siswa | `/register`, `/login`, `/dashboard`, `/profile` | Pendaftaran, login, profil, dan ringkasan belajar. |
| Belajar dan latihan | `/journey`, `/library`, `/flashcards`, `/checkpoint`, `/tryout`, `/practice` | Materi dan latihan, riwayat pengerjaan, progres. |
| Pendamping belajar | `/schedule`, `/replay`, `/community`, `/notifications`, `/certificate` | Jadwal, rekaman, komunitas, notifikasi, serta sertifikat jika syarat terpenuhi. |
| Pembelian dan admin | `/checkout`, `/invoice`, `/admin` | Tagihan manual, pemeriksaan pembayaran, pengelolaan konten dan akses. |

## Panduan lokal

### 1. Siapkan perangkat lunak

- **Git** untuk menyalin repositori.
- **Node.js 22 dan npm** untuk menjalankan frontend. Node.js 22 juga dipakai oleh [image frontend](deploy-vps/Dockerfile.frontend).
- **PHP 8.2 atau lebih baru yang kompatibel dengan Composer**, dengan ekstensi `pdo_pgsql` dan ekstensi yang diminta Composer (misalnya `mbstring`, DOM/XML untuk PHPUnit). Image backend memakai PHP 8.4.
- **Composer 2** untuk memasang dependensi backend.
- **PostgreSQL lokal**. Buat database kosong bernama `hiru_academy` dan akun database lokal yang memiliki izin membuat tabel di dalamnya. Bisa lewat pgAdmin atau `psql`. Jangan pakai database produksi atau salinan berisi data pengguna.

Clone dari tombol **Code** di halaman GitHub, lalu buka folder repositori. Jika repositori privat, minta akses terlebih dahulu. Semua perintah di bawah mengasumsikan terminal dimulai dari folder repositori.

### 2. Jalankan backend

```bash
cd Backend
composer install
cp .env.example .env
```

Di PowerShell, ganti `cp .env.example .env` dengan `Copy-Item .env.example .env`. Lewati langkah salin jika `Backend/.env` sudah ada. Isi `DB_USERNAME` dan `DB_PASSWORD` dengan akun PostgreSQL lokal. Pertahankan `DB_CONNECTION=pgsql`, `DB_HOST=127.0.0.1`, dan `DB_DATABASE=hiru_academy`; sesuaikan `DB_PORT` bila perlu. Gunakan nilai URL lokal dari [template backend](Backend/.env.example).

```bash
php artisan key:generate
php artisan migrate
php artisan db:seed --class=ProgramSeeder
php artisan db:seed --class=ProgramOfferSeeder
php artisan storage:link
php artisan serve --host=localhost --port=8000
```

Jalankan `key:generate` hanya untuk konfigurasi baru tanpa `APP_KEY`. Migrasi membuat tabel; kedua *seeder* memasukkan katalog dan penawaran awal, bukan akun pengguna atau paket materi lengkap. `storage:link` membuat media publik lokal dapat dibuka dari browser. Jika tautan sudah ada, tidak perlu dibuat ulang.

Buka <http://localhost:8000/up> untuk mengecek apakah Laravel merespons. Buka <http://localhost:8000/api/public/programs> untuk mengecek respons JSON dari katalog. Biarkan terminal backend tetap berjalan.

### 3. Jalankan frontend

Di terminal kedua, dari folder repositori, buat `Frontend/.env.local` dengan isi:

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:8000
```

Jangan tambahkan `/api` pada URL tersebut; klien sudah menambahkan path lengkap. Jalankan:

```bash
cd Frontend
npm ci
npm run dev -- --hostname localhost --port 3000
```

Buka <http://localhost:3000>. Gunakan `localhost` secara konsisten untuk URL frontend dan backend di browser. Campuran `localhost` dan `127.0.0.1` pada URL web bisa memutus cookie login; `DB_HOST=127.0.0.1` tetap benar karena koneksi database terpisah.

### 4. Coba alur siswa dan admin

- **Siswa:** buka `/register`, daftar dengan data uji, lalu periksa `/dashboard` dan `/program`. Jika materi, jadwal, atau soal belum muncul di database baru, buat dan terbitkan konten terkait dari panel admin. Periksa juga akses paket akun uji.
- **Admin lokal:** dari `Backend/`, jalankan `php artisan hiru:admin:create` di terminal interaktif yang mendukung input tersembunyi. Isi data akun admin lokal yang berbeda dari akun siswa. Masuk lewat `/login`, lalu buka `/admin`. Seeder tidak menyediakan kata sandi bawaan.

## Arsitektur dan API

```text
Browser
  |-- halaman dan aset: Next.js
  `-- permintaan API dan cookie sesi: Laravel Sanctum
                                      |-- PostgreSQL
                                      `-- penyimpanan media (lokal atau S3-kompatibel)
```

| Bagian | Teknologi | Tanggung jawab |
| --- | --- | --- |
| Frontend | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS | Halaman publik, siswa, dan admin; komponen UI; klien API. |
| Backend | PHP, Laravel 12, Sanctum | Sesi login, validasi, otorisasi, hak akses, penilaian, batas waktu, dan aktivasi dari invoice. |
| Data dan media | PostgreSQL, disk lokal atau S3-kompatibel | Data aplikasi dan berkas media. Browser tidak terhubung langsung ke database. |
| Pengujian | PHPUnit dan Playwright | Tes unit, integrasi backend, dan alur browser. |

### Peta repositori

| Lokasi | Isi |
| --- | --- |
| [`Frontend/src/app/`](Frontend/src/app/) | Halaman dan *layout*. Path halaman mengikuti struktur folder App Router. |
| [`Frontend/src/components/`](Frontend/src/components/) dan [`Frontend/src/lib/`](Frontend/src/lib/) | Komponen UI, klien API, serta kontrak data per fitur. |
| [`Backend/routes/web.php`](Backend/routes/web.php) | Definisi route JSON `/api/...`, termasuk middleware publik, siswa, dan admin. |
| [`Backend/app/Http/Controllers/`](Backend/app/Http/Controllers/), [`Backend/app/Services/`](Backend/app/Services/), [`Backend/app/Models/`](Backend/app/Models/) | Penanganan HTTP, logika fitur, dan model data. |
| [`Backend/database/migrations/`](Backend/database/migrations/) dan [`Backend/database/seeders/`](Backend/database/seeders/) | Perubahan struktur database dan data awal. |
| [`Backend/tests/`](Backend/tests/) dan [`Frontend/tests/`](Frontend/tests/) | Pengujian backend dan browser, termasuk fixture API. |
| [`Docs/`](Docs/) dan [`assets/`](assets/) | Referensi produk, desain, dan aset. Bukan bukti bahwa semua fitur di dokumen sudah aktif. |
| [`deploy-vps/`](deploy-vps/) dan [`netlify.toml`](netlify.toml) | Konfigurasi deployment; bukan prasyarat untuk menjalankan aplikasi lokal. |

### Kontrak HTTP

| Contoh | Akses | Fungsi |
| --- | --- | --- |
| `GET /api/public/programs` | Publik | Membaca katalog program. |
| `GET /sanctum/csrf-cookie`, `POST /api/auth/login` | Publik | Menyiapkan proteksi CSRF lalu membuat sesi login. |
| `GET /api/me` | Akun aktif | Membaca identitas dan peran akun yang sedang login. |
| `GET /api/student/dashboard` | Siswa aktif | Membaca data dashboard berdasarkan akses siswa. |
| `GET /api/admin/programs` | Admin aktif | Membaca katalog untuk pengelolaan admin. |

Frontend memakai [klien API bersama](Frontend/src/lib/api.ts) untuk mengirim cookie sesi dan token CSRF pada operasi yang perlu. Menyembunyikan tombol di frontend bukan pengganti otorisasi di Laravel. Lihat daftar route dari `Backend/` dengan `php artisan route:list --path=api`. Untuk bentuk request dan respons, baca controller, klien fitur, serta pengujian terkait.

### Konfigurasi yang penting

| Lokasi | Variabel | Kegunaan |
| --- | --- | --- |
| `Frontend/.env.local` | `NEXT_PUBLIC_API_URL` | URL Laravel yang bisa dibuka browser. `NEXT_PUBLIC_*` bersifat publik dan dapat tertanam saat build. |
| Frontend, server saja | `API_INTERNAL_URL` | Opsional, URL backend terpisah untuk pengambilan artikel di server Next.js. Jika tidak disetel, kode memakai `NEXT_PUBLIC_API_URL`. |
| `Backend/.env` | `APP_URL`, `FRONTEND_URL`, `SANCTUM_STATEFUL_DOMAINS`, `CORS_ALLOWED_ORIGINS` | URL di aplikasi, asal frontend yang diizinkan, dan domain sesi. Jika port frontend berubah, sesuaikan konfigurasi terkait. Origin CORS menggunakan skema dan port; host Sanctum tidak memakai skema. |
| `Backend/.env` | `DB_*`, `APP_KEY`, `SESSION_*` | Koneksi database, enkripsi aplikasi, dan cookie sesi. Jangan masukkan nilai rahasia ke frontend. |
| `Backend/.env` | `MAIL_*`, `FILESYSTEM_DISK`, `AWS_*` | Email dan penyimpanan. Default lokal `MAIL_MAILER=log` tidak mengirim email sungguhan. Kredensial S3 tidak diperlukan untuk setup dengan penyimpanan lokal. |

## Pengujian

Jalankan pemeriksaan yang sesuai perubahan. Dari `Frontend/`:

```bash
npm run lint
npm run typecheck
npm run build
```

Contoh tes browser terfokus dengan fixture HTTP Playwright yang mencegat panggilan API untuk skenario hero halaman utama. Tes ini bukan pengujian terhadap Laravel sungguhan. Jalankan dari `Frontend/`:

```bash
npx playwright install chromium
npx playwright test tests/hero-landing.spec.ts
```

Untuk backend, ikuti [panduan pengujian PostgreSQL terisolasi](Backend/tests/README.md) sebelum menjalankan tes. Gunakan `hiru_academy_test` dan schema khusus tes; jangan arahkan tes ke database pengembangan biasa atau produksi. Setelah penyiapan schema berhasil, contoh tes terfokus dari `Backend/`:

```bash
php artisan test --filter=InvoiceTest
```

Konfigurasi Playwright standar memakai Chromium, locale `id-ID`, dan zona waktu `Asia/Jakarta`. Suite yang memakai Laravel sungguhan memiliki [konfigurasi khusus](Frontend/playwright.laravel.config.ts) dan [runner fixture/schema terpisah](Frontend/tests/laravel-browser-server.ts). Periksa konfigurasi suite sebelum menjalankannya; jangan mengarahkan runner ke layanan produksi.

## Jika setup gagal

| Gejala | Yang diperiksa |
| --- | --- |
| `could not find driver` | Jalankan `php --ini` dan `php -m`. Aktifkan `pdo_pgsql` di konfigurasi PHP CLI yang dipakai terminal. |
| Operasi database dibatalkan oleh pemeriksaan target | Pastikan PostgreSQL lokal aktif, nama database cocok (`hiru_academy` untuk lokal, `hiru_academy_test` untuk tes), dan tidak ada konfigurasi cache atau URL database lama. Jangan nonaktifkan pengaman. |
| Browser tidak bisa mengambil API | Periksa `/up`, port `8000`, `Frontend/.env.local`, dan origin CORS. Mulai ulang server Next.js setelah mengubah konfigurasi lingkungan. |
| Login berulang atau HTTP `419` | Periksa URL `localhost`, pengaturan Sanctum/CORS, dan respons `/sanctum/csrf-cookie`. Cookie `Secure` memerlukan HTTPS; template lokal memakai HTTP. Jangan mematikan cookie aman di produksi untuk mengatasi masalah ini. |
| Email pemulihan tidak masuk | Default lokal menulis email ke log Laravel. Untuk pengiriman sungguhan, atur mailer dan kredensial server yang sesuai. |
| Media tidak muncul | Periksa URL media, akses berkas, dan `php artisan storage:link` jika media disimpan di disk `public` lokal. |

## Panduan kontributor dan agen AI

1. Baca [`AGENTS.md`](AGENTS.md). Untuk perubahan frontend, baca juga [`Frontend/AGENTS.md`](Frontend/AGENTS.md) dan panduan versi Next.js yang terpasang sebelum mengubah kode frontend.
2. Mulai dari fitur yang diubah: halaman atau komponen, klien API, route Laravel, controller/service, lalu migration dan tes yang terkait. Manifest, konfigurasi, dan pengujian aktif adalah rujukan operasional. Untuk keputusan produk, ikuti urutan sumber di `AGENTS.md`: revisi terbaru, [kontrak Figma](Docs/figma-contracts/README.md), lalu dokumen produk. [`PROJECT_CONTRACT.md`](PROJECT_CONTRACT.md) menyimpan referensi kontrak; jika berbeda dengan revisi terbaru, jangan menganggap aturan lama masih berlaku atau menebak keputusan yang belum dikunci.
3. Pertahankan otorisasi, kepemilikan data, hak akses, penilaian, dan timer di backend. Jangan kirim kunci jawaban sebelum tahap tinjauan yang diizinkan. Submit assessment dan verifikasi invoice harus idempoten: mengulang permintaan tidak boleh menggandakan hasil atau akses. Jika mengubah Mini Checkpoint, ikuti aturan akses dan struktur di `AGENTS.md`, bukan salinan aturan di kontrak lama. Jangan terbitkan draft lewat API publik atau render konten kaya tanpa sanitasi.
4. Cakup perubahan dengan validasi terfokus, pertahankan aksesibilitas keyboard, dan gunakan fixture yang sudah ada. Perubahan penyimpanan atau konkurensi assessment butuh tes kondisi balapan: autosave lama, submit ganda, tabrakan submit manual dan otomatis, refresh timer, serta kerahasiaan kunci jawaban.
5. Untuk usulan perubahan GitHub, jelaskan tujuan, cara menguji, dan dampak terhadap kontrak API atau database. Format commit: `<type>(<scope>): <description>`, misalnya `docs(readme): document local setup`. Jangan commit, push, atau deploy tanpa instruksi eksplisit.

Referensi lanjutan: [PRD](Docs/ai/01-PRD-HIRU-ACADEMY.md), [Design Brief](Docs/ai/02-UI-UX-DESIGN-BRIEF.md), [Debug Playbook](Docs/ai/04-DEBUG-PLAYBOOK.md), dan [panduan VPS](deploy-vps/README.md). Panduan VPS perlu dicocokkan dengan target, branch, dan konfigurasi saat ini sebelum digunakan.

## Publikasi dan lisensi

Sebelum membuat repositori publik, periksa file yang sudah terlacak dan riwayat Git, bukan hanya `.gitignore`. Jangan unggah `.env` nyata, kredensial, cookie, berkas autentikasi Playwright, trace, dump database, atau data siswa. Pastikan hak publikasi aset media dan dokumen produk. Untuk deployment, gunakan HTTPS, simpan rahasia di sisi server, dan cadangkan database serta media sebelum migrasi.

Repositori belum menyertakan file `LICENSE` di root. Visibilitas publik di GitHub bukan izin otomatis untuk menggunakan ulang proyek atau asetnya. Penetapan lisensi dan izin publikasi perlu diputuskan oleh pemilik proyek.
