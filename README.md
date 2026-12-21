# LE Academy — AI-Powered Learning Management System (v2.0)

**LE Academy** adalah platform Learning Management System (LMS) berbasis web dengan model pengelolaan kelas ala Google Classroom yang dipadukan dengan evaluasi pembelajaran, gamifikasi (XP, level, streak, leaderboard), sertifikasi otomatis, dan **AI Learning Assistant** berbasis *Retrieval-Augmented Generation (RAG)*.

---

## Ringkasan Fitur & Peran Pengguna

Sistem menggunakan **3 peran utama** dengan kontrol akses berbasis peran (RBAC) via Laravel Sanctum + Spatie Permission:

| Peran | Kemampuan Utama |
| :--- | :--- |
| **Admin** | Mengelola akun pengguna (`admin`, `guru`, `siswa`) dan status aktif/nonaktif, membuat/mengelola semua kelas & penugasan guru, mengatur level gamifikasi, meninjau & menyetujui penerbitan sertifikat, mengonfigurasi provider/model/kuota AI, serta memantau audit log aktivitas. |
| **Guru** | Membuat dan mengelola kelas (Regular maupun Self-Paced), mengundang siswa lewat kode kelas atau link undangan, mengunggah materi pembelajaran ke private storage, membuat tugas & ujian berwaktu (pilihan ganda & esai), melihat *AI grading draft* lalu mengonfirmasi nilai final, mengelola diskusi & jadwal kelas, serta melihat *AI class insights*. |
| **Siswa** | Mendaftar mandiri (registrasi publik khusus `siswa`), bergabung ke kelas lewat kode/undangan, mempelajari materi & mengakses lampiran privat, mengumpulkan tugas, mengerjakan ujian berwaktu dengan *autosave*, berdiskusi di forum kelas, mengumpulkan XP & menjaga *streak* di leaderboard, mengajukan sertifikat saat syarat kelulusan terpenuhi, dan bertanya ke AI Learning Assistant. |

### Fitur Unggulan
- **Classroom Workspace Terpadu**: Materi, tugas, ujian, forum diskusi berulir, jadwal sinkron/tatap muka, progres belajar, dan status kelayakan sertifikat dalam satu ruang kelas.
- **AI Learning Assistant & RAG (`pgvector`)**:
  - Materi yang dipublikasikan diindeks secara asinkron melalui antrean Redis (`IndexMaterialForRagJob`) menjadi *knowledge chunks* bervektor di PostgreSQL (`pgvector`).
  - Chat AI menggunakan **Server-Sent Events (SSE)** dengan rujukan sumber materi dari kelas yang diikuti siswa saja (isolasi akses & kunci jawaban ujian tidak pernah diindeks).
  - *AI Grading Draft* membantu guru memberi draf skor/umpan balik untuk tugas maupun jawaban esai ujian—tetap tersembunyi dari siswa sampai guru mengonfirmasi & mempublikasikan nilai.
  - Dilengkapi mode *fallback* lokal bila `AI_API_KEY` belum diisi.
- **Private Object Storage**: Lampiran materi dan file pengumpulan tugas disimpan di S3-compatible storage (`private` visibility) dan diunduh melalui endpoint backend terotorisasi.
- **Sertifikasi & Verifikasi Publik**: Kelayakan dihitung otomatis (100% materi selesai + seluruh tugas & ujian wajib lulus *passing score*). Setelah disetujui Admin, nomor sertifikat dapat diverifikasi publik melalui `/api/v1/certificates/verify/{certificateNumber}`.

---

## Arsitektur & Tech Stack

- **Backend (`lms-backend/`)**: PHP 8.2+, Laravel 11, Laravel Sanctum (Bearer Token), Spatie Laravel Permission, `smalot/pdfparser`, `league/flysystem-aws-s3-v3`, `predis/predis`.
- **Frontend (`lms-frontend/`)**: Next.js 16.5.3 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, Axios, streaming SSE via `fetch`.
- **Infrastruktur (`docker-compose.yml`)**:
  - **PostgreSQL 16 + `pgvector`** (`pgvector/pgvector:pg16`) — database utama & penyimpanan vektor RAG.
  - **Redis 7** (`redis:7-alpine`) — cache & queue worker.
  - **RustFS** (`rustfs/rustfs:latest`) — S3-compatible private object storage untuk file materi dan tugas.

---

## Struktur Direktori

```text
.
├── docker-compose.yml          # Layanan PostgreSQL (pgvector), Redis, dan S3 (RustFS)
├── newdesignsystem/
│   ├── PRD.md                  # Spesifikasi kebutuhan produk v2.0
│   └── DesignSystem.md         # Arsitektur, ERD, aturan keamanan, dan kontrak API v2.0
├── lms-backend/                # Laravel 11 REST API (/api/v1)
└── lms-frontend/               # Next.js 16 Web Application
```

---

## Cara Menjalankan di Lokal

### 1. Jalankan Infrastruktur Docker
```powershell
docker compose up -d
```
Layanan aktif di:
- PostgreSQL (`pgvector`): `127.0.0.1:5433` (user `postgres`, password `postgres`, db `lms_learn`; bisa diubah via `POSTGRES_HOST_PORT`)
- Redis: `127.0.0.1:6379`
- S3 / RustFS API: `127.0.0.1:9000` (Console: `127.0.0.1:9001`, kredensial default `minioadmin` / `minioadmin`)

### 2. Siapkan Backend (`lms-backend`)
```powershell
cd lms-backend
composer install
copy .env.example .env
php artisan key:generate
```
Sesuaikan nilai berikut pada `lms-backend/.env` agar cocok dengan container Docker:
```env
DB_CONNECTION=pgsql
DB_HOST=127.0.0.1
DB_PORT=5433
DB_DATABASE=lms_learn
DB_USERNAME=postgres
DB_PASSWORD=postgres

FILESYSTEM_DISK=s3
QUEUE_CONNECTION=redis
CACHE_STORE=redis
REDIS_CLIENT=predis

AWS_ACCESS_KEY_ID=minioadmin
AWS_SECRET_ACCESS_KEY=minioadmin
AWS_DEFAULT_REGION=us-east-1
AWS_BUCKET=le-academy-private
AWS_ENDPOINT=http://127.0.0.1:9000
AWS_USE_PATH_STYLE_ENDPOINT=true
```
Lalu jalankan migrasi & seeder awal (roles, levels, default AI settings):
```powershell
php artisan migrate --seed
```
> **Catatan:** Pastikan bucket `le-academy-private` sudah dibuat di S3/RustFS jika menggunakan `FILESYSTEM_DISK=s3`, dan tambahkan `AI_API_KEY` (opsional) bila ingin menghubungkan ke provider OpenAI-compatible eksternal.

### 3. Siapkan Frontend (`lms-frontend`)
```powershell
cd lms-frontend
npm install
```
Pastikan `lms-frontend/.env.local` berisi:
```env
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000/api/v1
```

### 4. Jalankan Aplikasi (3 Terminal)
1. **Backend API**:
   ```powershell
   cd lms-backend
   php artisan serve --host=127.0.0.1 --port=8000
   ```
2. **Queue Worker (indexing RAG AI)**:
   ```powershell
   cd lms-backend
   php artisan queue:work redis
   ```
3. **Frontend Web**:
   ```powershell
   cd lms-frontend
   npm run dev
   ```
Buka `http://127.0.0.1:3000`. Registrasi di `/register` membuat akun `siswa`; akun `guru` dan `admin` dibuat oleh Admin melalui `/dashboard/admin/users` (atau via `php artisan tinker` untuk akun Admin pertama).

---

## Pengujian

- **Backend (PHPUnit)**:
  ```powershell
  cd lms-backend
  php artisan test
  ```
- **Frontend (Lint & Production Build)**:
  ```powershell
  cd lms-frontend
  npm run lint
  npm run build
  ```
