# DESAIN SISTEM
## LE Academy – AI-Powered Learning Management System

**Versi:** 2.0  
**Database:** PostgreSQL  
**Backend:** Laravel REST API  
**Frontend:** Next.js, React, TypeScript

---

## 1. System Architecture

### 1.1 Architectural Style

Sistem menggunakan pendekatan Modular Monolith pada backend dengan RESTful API dan decoupled frontend.

Setiap modul memiliki tanggung jawab tersendiri sehingga dapat dikembangkan dan diuji secara terpisah.

### 1.2 High-Level Architecture

```mermaid
flowchart TB
    subgraph CLIENT["Client Layer"]
        ADMIN[Administrator]
        GURU[Guru]
        SISWA[Siswa]
    end

    CDN[Cloudflare CDN / WAF]

    subgraph FRONTEND["Frontend Layer"]
        WEB[Next.js / React / TypeScript]
        DASH[Role Based Dashboard]
    end

    subgraph BACKEND["Laravel REST API"]
        AUTH[Authentication & RBAC]
        USER[User Management]
        CLASS[Classroom Management]
        LEARN[Learning Management]
        EVAL[Assessment & Grading]
        DISC[Discussion & Communication]
        PROG[Progress Tracking]
        GAME[Gamification]
        CERT[Certification]
        AI[AI Integration Module]
        NOTIF[Notification]
    end

    subgraph AI_LAYER["AI Services"]
        LLM[LLM Provider]
        RAG[Knowledge Retrieval / RAG]
        EMB[Embedding Service]
        VECTOR[(Vector Database)]
    end

    DB[(PostgreSQL)]
    REDIS[(Redis Cache / Queue)]
    STORAGE[(Object Storage)]

    ZOOM[Video Conference API]
    SMTP[Email Service]

    ADMIN --> CDN
    GURU --> CDN
    SISWA --> CDN
    CDN --> WEB
    WEB --> DASH
    DASH --> AUTH
    DASH --> CLASS

    AUTH --> DB
    USER --> DB
    CLASS --> DB
    LEARN --> DB
    EVAL --> DB
    DISC --> DB
    PROG --> DB
    GAME --> DB
    CERT --> DB
    NOTIF --> DB

    LEARN --> STORAGE
    EVAL --> STORAGE
    AI --> RAG
    AI --> LLM
    RAG --> EMB
    RAG --> VECTOR
    AI --> DB
    BACKEND --> REDIS
    CLASS --> ZOOM
    NOTIF --> SMTP
```

### 1.3 Architecture Components

**Frontend**
- Menampilkan dashboard berdasarkan role.
- Menyediakan halaman kelas, materi, tugas, dan ujian.
- Menampilkan interaksi AI Learning Assistant.
- Mengelola navigasi dan state aplikasi.

**Backend**
- Menyediakan REST API.
- Menangani autentikasi dan otorisasi.
- Memproses data kelas dan pembelajaran.
- Menangani penilaian, progres, dan gamifikasi.
- Menghubungkan aplikasi dengan layanan AI.

**Database**
- Menyimpan data pengguna.
- Menyimpan kelas dan aktivitas pembelajaran.
- Menyimpan nilai, progres, dan transaksi internal aktivitas.
- Menyimpan riwayat percakapan AI sesuai kebijakan retensi.

**AI Layer**
- Memproses pertanyaan siswa.
- Mengambil konteks materi kelas melalui RAG.
- Menghasilkan jawaban menggunakan LLM.
- Memberikan rekomendasi pembelajaran.

---

## 2. Role and Access Control

| Modul | Admin | Guru | Siswa |
|---|---|---|---|
| User Management | Full | Profil sendiri | Profil sendiri |
| Classroom | Full | Kelas yang dikelola | Kelas yang diikuti |
| Learning Materials | Full | CRUD kelas sendiri | Read |
| Assignment | Full | CRUD dan penilaian | Submit |
| Examination | Full | CRUD dan evaluasi | Mengerjakan |
| Discussion | Monitoring | Kelola kelas sendiri | Berpartisipasi |
| Schedule | Full | Kelola kelas sendiri | Read |
| AI Assistant | Konfigurasi | Monitoring terbatas | Menggunakan |
| Progress | Semua | Siswa di kelas sendiri | Progres sendiri |
| Gamification | Konfigurasi | Melihat progres kelas | Melihat milik sendiri |
| Certificate | Verifikasi | Melihat progres | Mengajukan |

Authorization wajib diterapkan di backend, bukan hanya dengan menyembunyikan menu di frontend.

---

## 3. Database Design – ERD

### 3.1 ERD Overview

```mermaid
erDiagram
    ROLES ||--o{ MODEL_HAS_ROLES : memiliki
    USERS ||--o{ MODEL_HAS_ROLES : memiliki
    ROLES ||--o{ ROLE_HAS_PERMISSIONS : punya
    PERMISSIONS ||--o{ ROLE_HAS_PERMISSIONS : diberikan
    USERS ||--o| PROFILES : mempunyai

    USERS ||--o{ CLASSROOMS : membuat
    CLASSROOMS ||--o{ CLASS_TEACHERS : memiliki
    USERS ||--o{ CLASS_TEACHERS : mengajar

    CLASSROOMS ||--o{ CLASS_ENROLLMENTS : mempunyai
    USERS ||--o{ CLASS_ENROLLMENTS : mengikuti

    CLASSROOMS ||--o{ INVITATIONS : menghasilkan

    CLASSROOMS ||--o{ MATERIALS : memiliki
    MATERIALS ||--o{ MATERIAL_ATTACHMENTS : mempunyai

    CLASSROOMS ||--o{ ASSIGNMENTS : memiliki
    ASSIGNMENTS ||--o{ SUBMISSIONS : menerima
    USERS ||--o{ SUBMISSIONS : mengumpulkan
    SUBMISSIONS ||--o| GRADES : dinilai

    CLASSROOMS ||--o{ EXAMS : memiliki
    EXAMS ||--o{ QUESTIONS : berisi
    QUESTIONS ||--o{ QUESTION_OPTIONS : mempunyai
    EXAMS ||--o{ EXAM_ATTEMPTS : menerima
    USERS ||--o{ EXAM_ATTEMPTS : mengerjakan
    EXAM_ATTEMPTS ||--o{ EXAM_ANSWERS : mempunyai

    CLASSROOMS ||--o{ DISCUSSIONS : mempunyai
    USERS ||--o{ DISCUSSIONS : membuat
    DISCUSSIONS ||--o{ COMMENTS : mempunyai

    CLASSROOMS ||--o{ SCHEDULES : mempunyai
    USERS ||--o{ SCHEDULES : membuat

    USERS ||--o{ AI_CONVERSATIONS : memiliki
    AI_CONVERSATIONS ||--o{ AI_MESSAGES : berisi
    CLASSROOMS o|--o{ AI_CONVERSATIONS : konteks
    MATERIALS ||--o{ KNOWLEDGE_CHUNKS : diindeks
    USERS ||--o{ AI_SETTINGS : konfigurasi

    USERS ||--o{ XP_LOGS : memperoleh
    LEVELS ||--o{ USER_LEVELS : digunakan
    USERS ||--o| USER_LEVELS : memiliki

    CLASS_ENROLLMENTS ||--o{ LEARNING_PROGRESS : mencatat
    CLASS_ENROLLMENTS ||--o{ CERTIFICATES : menghasilkan
    USERS ||--o{ NOTIFICATIONS : menerima
    USERS ||--o{ ACTIVITY_LOGS : tercatat
```

### 3.2 Entity Specifications

#### A. Authentication and User (Spatie RBAC)

Implementasi RBAC menggunakan `spatie/laravel-permission` dengan aturan 1 role aktif per user (`admin`, `guru`, atau `siswa`).

**roles**
- id (PK)
- name
- guard_name
- created_at
- updated_at

Data role: `admin`, `guru`, `siswa` (+ tabel standar Spatie: `permissions`, `role_has_permissions`, `model_has_roles`, `model_has_permissions`).

**users**
- id (PK)
- name
- email (unique)
- password
- is_active
- email_verified_at
- created_at
- updated_at

**profiles**
- id (PK)
- user_id (FK)
- phone
- photo_url
- bio
- created_at
- updated_at

#### B. Classroom Management

**classrooms**
- id (PK)
- created_by (FK users)
- name
- description
- class_code (unique)
- class_type (regular, self_paced)
- status (draft, active, archived)
- passing_score (default 70)
- start_date
- end_date
- created_at
- updated_at

**class_teachers**
- id (PK)
- classroom_id (FK)
- teacher_id (FK users)
- assigned_at

Semua Guru di `class_teachers` memiliki hak pengelolaan & penilaian yang setara pada kelas tersebut.

**class_enrollments**
- id (PK)
- classroom_id (FK)
- student_id (FK users)
- status (pending, active, completed, withdrawn)
- joined_at
- completed_at

Aktivasi enrollment melalui `class_code` valid atau token undangan berjalan instan (`active`).

**invitations**
- id (PK)
- classroom_id (FK)
- email
- token
- expires_at
- status
- created_at

#### C. Learning Materials

**materials**
- id (PK)
- classroom_id (FK)
- created_by (FK users)
- title
- description
- content_type (document, video, link, text)
- content_body (nullable, untuk `text`)
- content_url (nullable, untuk `video`/`link`)
- xp_reward (default 10)
- is_published
- created_at
- updated_at

**material_attachments**
- id (PK)
- material_id (FK)
- file_name
- storage_disk
- file_path
- mime_type
- file_size
- created_at

File privat tidak disimpan sebagai URL publik langsung; akses unduh/pratinjau wajib melalui endpoint backend terotorisasi.

#### D. Assignment and Grading

**assignments**
- id (PK)
- classroom_id (FK)
- created_by (FK users)
- title
- description
- due_at
- max_score
- xp_reward
- is_required (boolean, default true)
- status (draft, published, closed)
- created_at
- updated_at

**submissions**
- id (PK)
- assignment_id (FK)
- student_id (FK)
- submission_text
- submitted_at
- status (submitted, late, graded)
- created_at
- updated_at

**submission_files**
- id (PK)
- submission_id (FK)
- file_name
- storage_disk
- file_path
- mime_type
- file_size

**grades**
- id (PK)
- submission_id (FK)
- graded_by (FK users, nullable saat masih draft AI)
- score (nullable saat draft)
- feedback (nullable)
- ai_suggested_score (nullable)
- ai_feedback (nullable)
- status (draft, published)
- grading_type (manual, ai_assisted)
- graded_at (nullable)

AI-assisted grading dipicu *on-demand* oleh Guru, disimpan sebagai `draft` tersembunyi, dan hanya menjadi nilai resmi (`published`) serta memicu notifikasi/progres/XP setelah dikonfirmasi Guru.

#### E. Online Examination

**exams**
- id (PK)
- classroom_id (FK)
- created_by (FK users)
- title
- description
- start_at
- end_at
- duration_minutes
- max_attempts (default 1)
- max_score
- passing_score (nullable, fallback ke `classrooms.passing_score`)
- xp_reward (default 50)
- is_required (boolean, default true)
- status (draft, published, closed)

**questions**
- id (PK)
- exam_id (FK)
- question_text
- question_type (multiple_choice, essay)
- score
- sort_order

**question_options**
- id (PK)
- question_id (FK)
- option_text
- is_correct

Pilihan ganda bertipe 1 jawaban benar (*single-choice*).

**exam_attempts**
- id (PK)
- exam_id (FK)
- student_id (FK)
- started_at
- expires_at (`min(started_at + duration_minutes, exam.end_at)`)
- submitted_at
- total_score
- status (in_progress, submitted, pending_review, graded)

**exam_answers**
- id (PK)
- attempt_id (FK)
- question_id (FK)
- selected_option_id (FK, nullable)
- answer_text (nullable)
- is_correct (nullable)
- score (nullable)
- feedback (nullable)
- ai_suggested_score (nullable)
- ai_feedback (nullable)
- grading_type (auto, manual, ai_assisted)
- status (draft, published)

Pilihan ganda dinilai otomatis saat submit. Esai memerlukan penilaian Guru atau draf AI yang dikonfirmasi Guru; nilai akhir ujian baru berstatus `graded` setelah seluruh esai dikonfirmasi.

#### F. Discussion

**discussions**
- id (PK)
- classroom_id (FK)
- user_id (FK)
- title
- content
- created_at

**comments**
- id (PK)
- discussion_id (FK)
- user_id (FK)
- parent_id (FK, nullable)
- content
- created_at

#### G. Schedule and Video Conference

**schedules**
- id (PK)
- classroom_id (FK)
- created_by (FK)
- title
- description
- start_at
- end_at
- meeting_url
- meeting_provider (zoom, google_meet, other)
- created_at

Jadwal mendukung input tautan meeting secara langsung (`meeting_provider` + `meeting_url`), serta adapter opsional Zoom API jika kredensial dikonfigurasi Admin.

#### H. AI Learning Assistant

**ai_settings**
- id (PK)
- provider (openai_compatible)
- base_url
- chat_model
- embedding_model
- daily_quota_per_student
- retention_days
- updated_by (FK users, nullable)
- updated_at

API key provider AI disimpan eksklusif di server (`.env`/secret) dan tidak pernah disimpan plain-text atau dikirim ke frontend.

**ai_conversations**
- id (PK)
- user_id (FK)
- classroom_id (FK, nullable)
- title
- created_at
- updated_at

**ai_messages**
- id (PK)
- conversation_id (FK)
- sender_type (user, assistant, system)
- message
- references_json (nullable)
- model_name
- token_usage
- created_at

**knowledge_chunks**
- id (PK)
- material_id (FK)
- chunk_index
- chunk_content
- embedding (pgvector `vector`)
- metadata
- created_at

`knowledge_chunks` menyimpan potongan materi `text` dan dokumen (`PDF`, `DOCX`, `TXT`, `MD`) serta metadata untuk tipe `video`/`link` menggunakan ekstensi `pgvector` pada PostgreSQL.

#### I. Progress Tracking

**learning_progress**
- id (PK)
- enrollment_id (FK)
- material_id (FK)
- status (not_started, in_progress, completed)
- progress_percentage
- completed_at
- updated_at

#### J. Gamification

**xp_logs**
- id (PK)
- user_id (FK)
- points
- source
- reference_id
- created_at

**levels**
- id (PK)
- name
- min_xp
- created_at

**user_levels**
- id (PK)
- user_id (FK)
- level_id (FK)
- total_xp
- updated_at

Leaderboard dibuat dari agregasi XP pengguna, tidak perlu tabel terpisah pada tahap awal.

#### K. Certificate

**certificates**
- id (PK)
- enrollment_id (FK)
- student_id (FK)
- certificate_number
- status (requested, approved, rejected, issued)
- issued_at
- created_at

#### L. Notification and Audit

**notifications**
- id (PK)
- user_id (FK)
- title
- message
- type
- is_read
- created_at

**activity_logs**
- id (PK)
- user_id (FK)
- action
- entity_type
- entity_id
- metadata
- created_at

---

## 4. AI Learning Assistant Architecture

AI tidak dibuat sebagai role pengguna. AI merupakan service yang dipanggil melalui backend.

### 4.1 RAG Architecture

```mermaid
flowchart TD
    A[Guru mengunggah materi] --> B[File Processing]
    B --> C[Text Extraction]
    C --> D[Text Chunking]
    D --> E[Embedding Generation]
    E --> F[(Vector Storage)]

    G[Siswa mengajukan pertanyaan] --> H[Laravel AI Service]
    H --> I[Authentication & Authorization]
    I --> J[Retrieve Relevant Context]
    F --> J
    J --> K[LLM Provider]
    K --> L[Generated Answer]
    L --> M[Save Conversation]
    M --> N[Tampilkan Jawaban]
```

### 4.2 AI Interaction Flow

1. Siswa membuka AI Learning Assistant.
2. Siswa memilih konteks kelas jika ingin bertanya berdasarkan kelas tertentu.
3. Backend memverifikasi identitas dan hak akses siswa.
4. Pertanyaan dikirim ke AI Service.
5. Sistem mencari materi relevan melalui RAG.
6. Konteks materi diteruskan ke LLM.
7. AI menghasilkan jawaban.
8. Jawaban dan referensi materi disimpan.
9. Frontend menampilkan jawaban kepada siswa.

### 4.3 AI Guardrails

- AI tidak boleh membaca materi dari kelas yang tidak diikuti siswa.
- AI tidak boleh mengakses jawaban ujian atau kunci jawaban tersembunyi.
- AI tidak boleh memberikan nilai resmi.
- AI tidak boleh mengubah data pembelajaran.
- AI harus menyampaikan ketidakpastian jika sumber tidak mencukupi.
- Pertanyaan dan jawaban AI harus tunduk pada kebijakan privasi dan retensi data.

---

## 5. Use Case Diagram

```mermaid
flowchart LR
    A([Admin])
    G([Guru])
    S([Siswa])

    A --> A1[Kelola pengguna]
    A --> A2[Kelola seluruh kelas]
    A --> A3[Kelola konfigurasi AI]
    A --> A4[Monitoring dan laporan]
    A --> A5[Kelola gamifikasi]
    A --> A6[Verifikasi sertifikat]

    G --> G1[Buat dan kelola kelas]
    G --> G2[Kelola materi]
    G --> G3[Kelola tugas dan ujian]
    G --> G4[Nilai dan berikan feedback]
    G --> G5[Kelola diskusi dan jadwal]
    G --> G6[Monitor progres siswa]

    S --> S1[Bergabung ke kelas]
    S --> S2[Akses materi]
    S --> S3[Mengerjakan tugas]
    S --> S4[Mengikuti ujian]
    S --> S5[Diskusi]
    S --> S6[Gunakan AI Assistant]
    S --> S7[Lihat progres dan XP]
    S --> S8[Ajukan sertifikat]
```

Seluruh aktor wajib melalui autentikasi dan pemeriksaan otorisasi.

---

## 6. Activity Diagram

### 6.1 Classroom Enrollment

```mermaid
flowchart TD
    A([Mulai]) --> B[Siswa memilih bergabung kelas]
    B --> C{Kode atau undangan?}
    C --> D[Masukkan kode kelas]
    C --> E[Buka undangan]
    D --> F[Validasi kode]
    E --> G[Validasi token undangan]
    F --> H{Valid?}
    G --> H
    H -->|Tidak| I[Tampilkan pesan kesalahan]
    H -->|Ya| J[Buat enrollment]
    J --> K[Aktifkan akses kelas]
    K --> L[Kirim notifikasi]
    L --> M([Selesai])
```

### 6.2 Assignment Submission and Grading

```mermaid
flowchart TD
    A([Mulai]) --> B[Siswa membuka tugas]
    B --> C[Mengerjakan tugas]
    C --> D[Mengirim jawaban dan file]
    D --> E[Sistem menyimpan submission]
    E --> F[Guru membuka pengumpulan]
    F --> G[Guru melakukan penilaian]
    G --> H[Simpan nilai dan feedback]
    H --> I[Perbarui progres]
    I --> J[Hitung XP jika memenuhi syarat]
    J --> K[Kirim notifikasi]
    K --> L([Selesai])
```

### 6.3 AI Learning Assistant

```mermaid
flowchart TD
    A([Mulai]) --> B[Siswa bertanya kepada AI]
    B --> C[Validasi pengguna dan akses kelas]
    C --> D{Akses valid?}
    D -->|Tidak| E[Tolak permintaan]
    D -->|Ya| F[Cari materi relevan]
    F --> G{Konteks ditemukan?}
    G -->|Ya| H[Susun prompt dengan konteks]
    G -->|Tidak| I[Gunakan respons fallback]
    H --> J[LLM menghasilkan jawaban]
    I --> J
    J --> K[Simpan percakapan]
    K --> L[Tampilkan jawaban]
    L --> M([Selesai])
```

### 6.4 Certificate Issuance

```mermaid
flowchart TD
    A([Mulai]) --> B[Siswa mengajukan sertifikat]
    B --> C[Verifikasi persyaratan]
    C --> D{Persyaratan terpenuhi?}
    D -->|Tidak| E[Tolak pengajuan]
    D -->|Ya| F[Admin melakukan verifikasi]
    F --> G{Disetujui?}
    G -->|Tidak| H[Status ditolak]
    G -->|Ya| I[Buat nomor sertifikat]
    I --> J[Terbitkan sertifikat]
    J --> K[Kirim notifikasi]
    K --> L([Selesai])
```

---

## 7. Sequence Diagram

### 7.1 Authentication

```mermaid
sequenceDiagram
    actor U as User
    participant FE as Next.js
    participant API as Laravel API
    participant DB as PostgreSQL

    U->>FE: Masukkan email dan password
    FE->>API: POST /api/v1/auth/login
    API->>DB: Validasi kredensial dan role
    DB-->>API: Data pengguna
    API-->>FE: Token dan data pengguna
    FE-->>U: Dashboard berdasarkan role
```

### 7.2 AI Learning Assistant

```mermaid
sequenceDiagram
    actor S as Siswa
    participant FE as Frontend
    participant API as Laravel API
    participant RAG as Retrieval Service
    participant DB as PostgreSQL
    participant LLM as AI Provider

    S->>FE: Mengirim pertanyaan
    FE->>API: POST /api/v1/ai/chat
    API->>DB: Validasi enrollment dan hak akses
    DB-->>API: Data validasi
    API->>RAG: Cari konteks materi kelas
    RAG->>DB: Ambil referensi materi
    DB-->>RAG: Hasil pencarian
    RAG-->>API: Konteks relevan
    API->>LLM: Kirim pertanyaan dan konteks
    LLM-->>API: Jawaban AI
    API->>DB: Simpan percakapan
    API-->>FE: Jawaban dan referensi
    FE-->>S: Tampilkan respons
```

### 7.3 Assignment Grading

```mermaid
sequenceDiagram
    actor S as Siswa
    actor G as Guru
    participant FE as Frontend
    participant API as Laravel API
    participant DB as PostgreSQL

    S->>FE: Kirim tugas
    FE->>API: POST /api/v1/assignments/{id}/submissions
    API->>DB: Simpan submission
    DB-->>API: Submission berhasil
    API-->>FE: Konfirmasi pengumpulan

    G->>FE: Membuka submission
    FE->>API: GET /api/v1/submissions/{id}
    API->>DB: Ambil data submission
    DB-->>API: Data submission
    API-->>FE: Tampilkan submission

    G->>FE: Masukkan nilai dan feedback
    FE->>API: PATCH /api/v1/submissions/{id}/grade
    API->>DB: Simpan nilai
    API->>DB: Catat XP dan progres jika memenuhi syarat
    API-->>FE: Konfirmasi penilaian
```

---

## 8. API Design

Prefix API: `/api/v1`

### Authentication & Profile
- POST `/auth/register` (khusus pendaftaran mandiri `siswa`)
- POST `/auth/login`
- POST `/auth/logout`
- GET `/auth/me`
- GET `/profile`
- PATCH `/profile`
- PATCH `/profile/password`

### User Management (Admin)
- GET `/users`
- POST `/users`
- GET `/users/{id}`
- PATCH `/users/{id}`
- DELETE `/users/{id}`

### Classroom
- GET `/classrooms`
- POST `/classrooms`
- GET `/classrooms/{id}`
- PATCH `/classrooms/{id}`
- DELETE `/classrooms/{id}`
- POST `/classrooms/{id}/teachers`
- DELETE `/classrooms/{id}/teachers/{teacherId}`
- POST `/classrooms/join`
- POST `/classrooms/{id}/invitations`
- GET `/invitations/{token}`
- POST `/invitations/{token}/accept`
- GET `/classrooms/{id}/students`

### Materials & Private Files
- GET `/classrooms/{id}/materials`
- POST `/classrooms/{id}/materials`
- GET `/materials/{id}`
- PATCH `/materials/{id}`
- DELETE `/materials/{id}`
- POST `/materials/{id}/complete`
- GET `/files/materials/{attachmentId}/download`

### Assignments & Grading
- GET `/classrooms/{id}/assignments`
- POST `/classrooms/{id}/assignments`
- GET `/assignments/{id}`
- PATCH `/assignments/{id}`
- DELETE `/assignments/{id}`
- POST `/assignments/{id}/submissions`
- GET `/assignments/{id}/submissions`
- GET `/files/submissions/{fileId}/download`
- POST `/submissions/{id}/ai-grade-draft`
- PATCH `/submissions/{id}/grade`

### Examinations
- GET `/classrooms/{id}/exams`
- POST `/classrooms/{id}/exams`
- GET `/exams/{id}`
- PATCH `/exams/{id}`
- DELETE `/exams/{id}`
- POST `/exams/{id}/attempts`
- GET `/exams/{id}/attempts`
- PUT `/exam-attempts/{id}/answers`
- POST `/exam-attempts/{id}/submit`
- GET `/exam-attempts/{id}/result`
- POST `/exam-answers/{id}/ai-grade-draft`
- PATCH `/exam-answers/{id}/grade`

### Discussion
- GET `/classrooms/{id}/discussions`
- POST `/classrooms/{id}/discussions`
- GET `/discussions/{id}`
- POST `/discussions/{id}/comments`
- DELETE `/discussions/{id}`
- DELETE `/comments/{id}`

### Schedule
- GET `/classrooms/{id}/schedules`
- POST `/classrooms/{id}/schedules`
- PATCH `/schedules/{id}`
- DELETE `/schedules/{id}`

### AI Assistant & Analytics
- POST `/ai/conversations`
- GET `/ai/conversations`
- GET `/ai/conversations/{id}`
- POST `/ai/conversations/{id}/messages` (SSE streaming)
- DELETE `/ai/conversations/{id}`
- GET `/ai/recommendations`
- POST `/ai/progress-analysis`
- GET `/classrooms/{id}/ai-insights` (analitik agregat kelas untuk Guru, tanpa transkrip individu)
- GET `/admin/ai/settings`
- PATCH `/admin/ai/settings`
- GET `/admin/ai/usage`

### Progress and Gamification
- GET `/progress/me`
- GET `/classrooms/{id}/progress`
- GET `/gamification/me`
- GET `/leaderboard` (mendukung filter `?classroom_id=...`)
- GET `/admin/levels`
- POST `/admin/levels`
- PATCH `/admin/levels/{id}`
- DELETE `/admin/levels/{id}`

### Certificates
- GET `/classrooms/{id}/certificate-eligibility`
- POST `/certificates`
- GET `/certificates/me`
- GET `/certificates`
- GET `/certificates/verify/{certificateNumber}`
- PATCH `/certificates/{id}/approve`
- PATCH `/certificates/{id}/reject`

### Notifications & Audit
- GET `/notifications`
- PATCH `/notifications/{id}/read`
- PATCH `/notifications/read-all`
- DELETE `/notifications/{id}`
- GET `/admin/activity-logs`

---

## 9. Security Design

1. Autentikasi menggunakan Laravel Sanctum Bearer Token dengan token expiration dan pencabutan token saat logout.
2. Role dan permission divalidasi pada backend menggunakan `spatie/laravel-permission` (1 role aktif per user: `admin`, `guru`, `siswa`). `POST /auth/register` khusus pendaftaran mandiri `siswa`.
3. Setiap operasi kelas memeriksa kepemilikan atau penugasan Guru di `class_teachers` (hak pengelolaan & penilaian setara antar Guru dalam kelas yang sama).
4. Siswa hanya dapat mengakses kelas tempat mereka terdaftar (`active`).
5. File upload divalidasi berdasarkan ukuran, MIME type, dan ekstensi, serta disimpan menggunakan object key privat (`storage_disk`, `file_path`).
6. File privat tidak boleh diakses menggunakan URL publik langsung; seluruh unduh/pratinjau melewati endpoint backend terotorisasi (dengan *signed URL* berbatas waktu atau *stream*).
7. Endpoint AI memiliki rate limit dan kuota harian per siswa.
8. API key AI disimpan eksklusif di server (`.env`/secret) dan tidak dikirim ke frontend maupun disimpan plain-text di database.
9. Materi AI hanya diambil berdasarkan enrollment dan permission.
10. Kunci jawaban ujian tidak boleh masuk ke konteks AI.
11. Transkrip percakapan AI individu siswa bersifat privat; Guru hanya mengakses analitik teragregasi tingkat kelas.
12. Aktivitas penting dicatat dalam audit log (`activity_logs`).
13. Percakapan AI memiliki kebijakan retensi dan penghapusan data (`retention_days` di `ai_settings`).

---

## 10. Implementation Notes

### Database
- Gunakan foreign key untuk integritas relasi.
- Gunakan unique constraint untuk email, kode kelas, dan nomor sertifikat.
- Gunakan indeks pada foreign key dan kolom pencarian.
- Gunakan transaksi database untuk penilaian dan pemberian XP.
- Gunakan pgvector jika implementasi RAG membutuhkan pencarian embedding pada PostgreSQL.

### Backend
- Gunakan Laravel Form Request untuk validasi.
- Gunakan Policy dan Middleware untuk otorisasi.
- Pisahkan business logic melalui Service Layer.
- Gunakan Queue untuk proses berat seperti embedding materi dan email.
- Gunakan Events dan Listeners untuk notifikasi dan gamifikasi.

### Frontend
- Gunakan dashboard terpisah berdasarkan role.
- Gunakan komponen reusable.
- Gunakan validasi form.
- Terapkan loading, empty, success, dan error state.
- Batasi akses halaman berdasarkan role, dengan validasi akhir tetap di backend.

### AI
- Gunakan provider abstraction agar provider LLM dapat diganti.
- Terapkan RAG untuk pertanyaan berbasis materi.
- Simpan metadata sumber materi.
- Gunakan asynchronous processing untuk indexing dokumen.
- Terapkan token limit, rate limit, dan monitoring biaya penggunaan.

---

## 11. Testing Strategy

### Unit Testing
- Authentication.
- Classroom service.
- Enrollment service.
- Grading service.
- XP calculation.
- AI access validation.

### Feature Testing
- Login berdasarkan role.
- Pembuatan kelas.
- Bergabung ke kelas.
- Upload materi.
- Pengumpulan tugas.
- Penilaian.
- Ujian online.
- Pengajuan sertifikat.

### Integration Testing
- Laravel dengan PostgreSQL.
- Laravel dengan object storage.
- Laravel dengan AI provider.
- Laravel dengan email service.
- Integrasi video conference.

### Security Testing
- Unauthorized access.
- Privilege escalation.
- File upload validation.
- API rate limiting.
- Isolasi data antar kelas.
- AI prompt injection dan kebocoran materi.

### User Acceptance Testing
- Pengujian alur Admin.
- Pengujian alur Guru.
- Pengujian alur Siswa.
- Pengujian pengalaman AI Learning Assistant.

---

## 12. Deployment Architecture

Deployment menggunakan lingkungan cloud/VPS dengan komponen:

- Web server / reverse proxy.
- Next.js frontend.
- Laravel backend.
- PostgreSQL database.
- Redis.
- Object storage.
- Worker queue.
- AI provider eksternal.
- Cloudflare sebagai CDN dan WAF.

Pemisahan layanan dapat dilakukan secara bertahap berdasarkan kebutuhan trafik dan kapasitas infrastruktur.