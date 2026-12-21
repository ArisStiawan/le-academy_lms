# Desain Sistem LMS Multi-Segmen — LE Academy

Dokumen ini merupakan turunan teknis dari *Product Requirement Document* (PRD), mencakup spesifikasi Arsitektur Sistem, *Entity Relationship Diagram* (ERD) PostgreSQL, serta pemodelan UML (*Use Case*, *Activity*, dan *Sequence Diagram*).

## 1. Arsitektur Sistem

Sistem mengadopsi pendekatan arsitektur modular dengan *decoupled front-end* dan RESTful API, dengan alur interaksi antarkomponen sebagai berikut:

```mermaid
flowchart TB
  subgraph Client["Client (Browser Responsif)"]
    U1[Admin] & U2[Mentor] & U3[Siswa] & U4[Karyawan] & U5[Lembaga Bimbingan]
  end
  CF[Cloudflare CDN + WAF]
  subgraph FE["Front-end: Next.js / React + TypeScript"]
    RT[Role-based Routing & Dashboard per Segmen]
  end
  subgraph BE["Back-end: Laravel REST API"]
    AUTH[Auth + RBAC]
    CORE[Modul: User, Kurikulum, Konten, Tugas/Ujian]
    GAM[Gamifikasi: XP, Level, Leaderboard]
    COM[Commerce: Paket, Voucher, Order]
    CERT[Sertifikat]
    RPT[Laporan & Analitik]
    NTF[Notifikasi]
  end
  DB[(PostgreSQL)]
  FS[(File Storage: Video & Materi)]
  subgraph EXT["Integrasi Eksternal"]
    ZOOM[Zoom API]
    MID[Midtrans API - Prototype]
    SMTP[SMTP Email]
  end
  Client --> CF --> FE -->|HTTPS / JSON| BE
  BE --> DB
  BE --> FS
  CORE --> ZOOM
  COM --> MID
  NTF --> SMTP
  AUTH --- CORE
  CORE --- GAM
  COM --- CERT
  CORE --- RPT
```

> **Catatan Integrasi:**
> Dalam ruang lingkup PRD saat ini, integrasi Midtrans dibatasi pada tahap prototipe antarmuka (*UI prototype*). Titik integrasi API dan skema pendukung telah disiapkan untuk implementasi penuh (*production-ready*) pada fase mendatang.

## 2. ERD (PostgreSQL)

Skema relasional basis data PostgreSQL berikut mencakup manajemen pengguna berbasis RBAC, pengelolaan kurikulum modular, transaksi pembelian paket belajar, gamifikasi, hingga penerbitan sertifikat:

```mermaid
erDiagram
  ROLES ||--o{ USERS : memiliki
  ROLES ||--o{ ROLE_PERMISSIONS : punya
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : diberikan
  INSTITUTIONS ||--o{ USERS : menaungi
  USERS ||--o| PROFILES : detail
  USERS ||--o{ CURRICULA : membuat
  INSTITUTIONS ||--o{ CURRICULA : memiliki
  CURRICULA ||--o{ MODULES : berisi
  MODULES ||--o{ CONTENTS : berisi
  MODULES ||--o{ ASSESSMENTS : memiliki
  ASSESSMENTS ||--o{ SUBMISSIONS : dikerjakan
  USERS ||--o{ SUBMISSIONS : mengumpulkan
  CURRICULA ||--o{ PACKAGES : dijual_sebagai
  PACKAGES ||--o{ ORDERS : dipesan
  USERS ||--o{ ORDERS : membeli
  VOUCHERS ||--o{ ORDERS : dipakai
  ORDERS ||--o| PAYMENTS : dibayar
  ORDERS ||--o{ ENROLLMENTS : menghasilkan
  USERS ||--o{ ENROLLMENTS : terdaftar
  PACKAGES ||--o{ ENROLLMENTS : mencakup
  USERS ||--o{ SCHEDULES : mentor_mengampu
  CURRICULA ||--o{ SCHEDULES : dijadwalkan
  SCHEDULES ||--o| WEBINARS : zoom
  CURRICULA ||--o{ FORUM_THREADS : diskusi
  FORUM_THREADS ||--o{ FORUM_POSTS : balasan
  USERS ||--o{ FORUM_POSTS : menulis
  CURRICULA ||--o{ REVIEWS : diulas
  USERS ||--o{ REVIEWS : menulis
  USERS ||--o{ XP_LOGS : memperoleh
  LEVELS ||--o{ USERS_LEVEL : tingkat
  USERS ||--o| USERS_LEVEL : status
  ENROLLMENTS ||--o{ CERTIFICATES : terbit
  USERS ||--o{ CERTIFICATES : dimiliki
  USERS ||--o{ NOTIFICATIONS : menerima
  USERS ||--o{ ACTIVITY_LOGS : tercatat

  ROLES { bigint id PK
    varchar name "admin, mentor, siswa, karyawan, lembaga" }
  PERMISSIONS { bigint id PK
    varchar code }
  ROLE_PERMISSIONS { bigint role_id FK
    bigint permission_id FK }
  INSTITUTIONS { bigint id PK
    varchar name
    varchar status
    timestamp created_at }
  USERS { bigint id PK
    bigint role_id FK
    bigint institution_id FK
    varchar name
    varchar email
    varchar password_hash
    boolean is_active
    timestamp created_at }
  PROFILES { bigint id PK
    bigint user_id FK
    varchar phone
    varchar photo_url
    varchar company_name "karyawan"
    varchar school_name "siswa"
    text bio "mentor" }
  CURRICULA { bigint id PK
    bigint owner_id FK
    bigint institution_id FK
    varchar title
    text description
    varchar status }
  MODULES { bigint id PK
    bigint curriculum_id FK
    varchar title
    int sort_order }
  CONTENTS { bigint id PK
    bigint module_id FK
    varchar type "video, dokumen, link"
    varchar title
    varchar file_url }
  ASSESSMENTS { bigint id PK
    bigint module_id FK
    varchar type "tugas, ujian"
    varchar title
    int max_score
    int xp_reward
    timestamp due_at }
  SUBMISSIONS { bigint id PK
    bigint assessment_id FK
    bigint user_id FK
    int score
    text feedback
    timestamp submitted_at }
  PACKAGES { bigint id PK
    bigint curriculum_id FK
    bigint seller_institution_id FK
    varchar name
    numeric price
    boolean is_active }
  VOUCHERS { bigint id PK
    bigint institution_id FK
    varchar code
    numeric discount_value
    varchar discount_type
    date expired_at }
  ORDERS { bigint id PK
    bigint user_id FK
    bigint package_id FK
    bigint voucher_id FK
    numeric total
    varchar status }
  PAYMENTS { bigint id PK
    bigint order_id FK
    varchar method
    varchar midtrans_ref
    varchar status
    timestamp paid_at }
  ENROLLMENTS { bigint id PK
    bigint user_id FK
    bigint package_id FK
    bigint order_id FK
    numeric progress_pct
    varchar status }
  SCHEDULES { bigint id PK
    bigint curriculum_id FK
    bigint mentor_id FK
    timestamp start_at
    timestamp end_at
    varchar type "bimbingan, webinar" }
  WEBINARS { bigint id PK
    bigint schedule_id FK
    varchar zoom_meeting_id
    varchar join_url }
  FORUM_THREADS { bigint id PK
    bigint curriculum_id FK
    bigint author_id FK
    varchar title }
  FORUM_POSTS { bigint id PK
    bigint thread_id FK
    bigint user_id FK
    text body
    timestamp created_at }
  REVIEWS { bigint id PK
    bigint curriculum_id FK
    bigint user_id FK
    int rating
    text comment }
  XP_LOGS { bigint id PK
    bigint user_id FK
    int points
    varchar source
    timestamp created_at }
  LEVELS { bigint id PK
    varchar name
    int min_xp }
  USERS_LEVEL { bigint user_id FK
    bigint level_id FK
    int total_xp }
  CERTIFICATES { bigint id PK
    bigint user_id FK
    bigint enrollment_id FK
    varchar status "diajukan, disetujui, terbit"
    varchar certificate_no
    timestamp issued_at }
  NOTIFICATIONS { bigint id PK
    bigint user_id FK
    varchar channel "app, email"
    text message
    boolean is_read }
  ACTIVITY_LOGS { bigint id PK
    bigint user_id FK
    varchar action
    timestamp created_at }
```

**Catatan Implementasi Basis Data:**
- **Leaderboard:** Dihasilkan melalui `VIEW` atau `MATERIALIZED VIEW` dari agregasi data `users_level.total_xp` (tidak memerlukan tabel terpisah).
- **Rekomendasi Indeks:**
  - `users(email)`: Indeks unik (*unique index*) untuk percepatan otentikasi.
  - `enrollments(user_id, package_id)`: Indeks komposit untuk mempercepat verifikasi kepemilikan kursus.
  - `xp_logs(user_id, created_at)`: Indeks komposit untuk mempermudah kalkulasi riwayat poin dan laporan keaktifan.

## 3. Pemodelan UML

### 3.1 Use Case Diagram

Diagram *use case* berikut memetakan batasan fungsionalitas dan interaksi antraktor dalam ekosistem LMS:

```mermaid
flowchart LR
  AD([Administrator]) --- A1(Kelola pengguna, role, dan permission)
  AD --- A2(Kelola kurikulum, konten, dan gamifikasi)
  AD --- A3(Kelola voucher dan terbitkan sertifikat)
  AD --- A4(Pantau aktivitas, analitik, dan penjualan)

  MT([Mentor]) --- M1(Kelola modul, video, tugas, dan ujian)
  MT --- M2(Atur jadwal bimbingan)
  MT --- M3(Kelola forum diskusi dan ulasan)
  MT --- M4(Pantau laporan perkembangan peserta)

  SW([Siswa]) --- S1(Akses materi, tugas, ujian, dan jadwal)
  SW --- S2(Kerjakan evaluasi dan terima umpan balik)
  SW --- S3(Pantau perolehan XP dan peringkat leaderboard)

  KR([Karyawan]) --- K1(Ikuti pelatihan mandiri dan webinar)
  KR --- K2(Ajukan penerbitan sertifikat)
  KR --- K3(Pantau riwayat dan progres pelatihan)

  LB([Lembaga Bimbingan]) --- L1(Daftarkan dan kelola data siswa)
  LB --- L2(Kelola kurikulum dan materi internal)
  LB --- L3(Atur harga paket dan distribusikan voucher)
  LB --- L4(Pantau dasbor pendapatan dan progres siswa)

  A1 -. include .-> LG(Login & RBAC)
  M1 -. include .-> LG
  S1 -. include .-> LG
  K1 -. include .-> LG
  L1 -. include .-> LG
  S2 -. include .-> PR(Pembaruan XP)
  K2 -. include .-> A3
```

> **Catatan Aktor:** Setiap aktor secara bawaan memiliki akses ke use case umum **Kelola Profil & Keamanan Akun** (pembaruan identitas diri dan perubahan kata sandi).

### 3.2 Activity Diagram — Alur Pembelian Paket hingga Penerbitan Sertifikat

Diagram ini menggambarkan alur menyeluruh (*end-to-end*) peserta mulai dari pemilihan paket belajar, validasi voucher, pembayaran, proses belajar, hingga perolehan sertifikat kelulusan:

```mermaid
flowchart TD
  S((Mulai)) --> A[Pengguna memilih paket belajar]
  A --> B{Memiliki voucher diskon?}
  B -- Ya --> C[Masukkan kode voucher & sistem memvalidasi]
  C --> D{Voucher valid?}
  D -- Tidak --> C
  D -- Ya --> E[Hitung total potongan harga]
  B -- Tidak --> E
  E --> F[Buat pesanan & bayar via Midtrans]
  F --> G{Pembayaran berhasil?}
  G -- Tidak --> H[Pesanan dibatalkan / kedaluwarsa] --> X((Selesai))
  G -- Ya --> I[Aktivasi enrollment & kirim notifikasi email]
  I --> J[Proses belajar: akses materi, tugas, dan ujian]
  J --> K[Pemberian nilai & umpan balik; penambahan XP]
  K --> L{Progres belajar 100%?}
  L -- Tidak --> J
  L -- Ya --> M[Ajukan penerbitan sertifikat]
  M --> N{Disetujui admin?}
  N -- Tidak --> O[Permintaan revisi / pengajuan ditolak] --> X
  N -- Ya --> P[Sertifikat resmi diterbitkan] --> X
```

### 3.3 Activity Diagram — Pengerjaan Evaluasi & Mekanisme Gamifikasi

Diagram ini menjelaskan alur evaluasi belajar peserta serta mekanika otomatisasi penambahan poin XP dan peningkatan level:

```mermaid
flowchart TD
  S((Mulai)) --> A[Siswa membuka tugas atau ujian]
  A --> B[Mengerjakan dan mengumpulkan jawaban]
  B --> C[Mentor atau sistem melakukan penilaian]
  C --> D[Umpan balik dan nilai tersimpan]
  D --> E[Penambahan poin XP dicatat ke xp_logs]
  E --> F{Total XP melampaui ambang level?}
  F -- Ya --> G[Tingkat level naik] --> H[Pembaruan peringkat leaderboard]
  F -- Tidak --> H
  H --> Z((Selesai))
```

### 3.4 Sequence Diagram — Otentikasi & Otorisasi (RBAC)

Diagram interaksi otentikasi saat pengguna masuk ke sistem hingga validasi hak akses per rute sumber daya (*endpoint*):

```mermaid
sequenceDiagram
  actor U as Pengguna
  participant FE as Next.js
  participant API as Laravel API
  participant DB as PostgreSQL
  U->>FE: Masukkan email & kata sandi
  FE->>API: POST /auth/login
  API->>DB: Validasi kredensial, role, dan permission
  DB-->>API: Data pengguna terverifikasi
  API-->>FE: Kembalikan JWT Token & data role
  FE-->>U: Arahkan ke dasbor sesuai role
  U->>FE: Mengakses rute tertentu
  FE->>API: GET /resource (Bearer token)
  API->>API: Validasi otorisasi (RBAC)
  API-->>FE: 200 OK (Data diberikan) / 403 Forbidden (Akses ditolak)
```

### 3.5 Sequence Diagram — Transaksi Pembayaran Paket

Diagram alur transaksi pesanan antara pengguna, antarmuka front-end, API backend, payment gateway Midtrans, dan notifikasi email:

```mermaid
sequenceDiagram
  actor S as Siswa/Karyawan
  participant FE as Next.js
  participant API as Laravel API
  participant DB as PostgreSQL
  participant MID as Midtrans
  participant MAIL as SMTP
  S->>FE: Checkout paket (opsional kode voucher)
  FE->>API: POST /orders
  API->>DB: Validasi voucher & buat pesanan (status: pending)
  API->>MID: Permintaan pembuatan transaksi
  MID-->>API: Kembalikan Snap Token
  API-->>FE: Teruskan Snap Token
  S->>MID: Selesaikan pembayaran
  MID-->>API: Kirim notifikasi webhook status pembayaran
  API->>DB: Perbarui status pembayaran & aktivasi enrollment
  API->>MAIL: Kirim email konfirmasi pembayaran
  API-->>FE: Konfirmasi transaksi berhasil
  FE-->>S: Hak akses kelas aktif
```

### 3.6 Sequence Diagram — Pengajuan dan Verifikasi Sertifikat

Diagram alur pengajuan sertifikat oleh peserta setelah menyelesaikan kurikulum, dilanjutkan verifikasi administratif hingga penerbitan nomor sertifikat:

```mermaid
sequenceDiagram
  actor K as Karyawan
  participant API as Laravel API
  participant DB as PostgreSQL
  actor AD as Administrator
  K->>API: POST /certificates (enrollment_id)
  API->>DB: Verifikasi kelengkapan progres belajar (100%)
  DB-->>API: Status progres memenuhi syarat
  API->>DB: Simpan pengajuan sertifikat (status: diajukan)
  AD->>API: PATCH /certificates/{id} (approve)
  API->>DB: Perbarui status menjadi "terbit" & buat nomor sertifikat
  API-->>K: Notifikasi sertifikat siap diunduh
```