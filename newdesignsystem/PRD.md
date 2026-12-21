# PRODUCT REQUIREMENTS DOCUMENT (PRD)
## LE Academy – AI-Powered Learning Management System

**Versi:** 2.0  
**Status:** Draft  
**Platform:** Web Application  
**Metode Pengembangan:** Agile Scrum dan User-Centered Design (UCD)

---

## 1. Executive Summary

LE Academy merupakan platform Learning Management System (LMS) berbasis web yang dirancang untuk memfasilitasi kegiatan pembelajaran digital secara terpusat.

Sistem mengadopsi konsep pengelolaan kelas seperti Google Classroom, dengan pengembangan fitur tambahan berupa evaluasi pembelajaran, pemantauan progres, gamifikasi, dan AI Learning Assistant.

Platform memiliki tiga role utama, yaitu Administrator, Guru, dan Siswa. Setiap role mempunyai hak akses dan antarmuka sesuai tanggung jawabnya.

Selain itu, sistem mengintegrasikan AI Learning Assistant sebagai pendamping belajar virtual yang dapat membantu siswa memahami materi, menjawab pertanyaan, memberikan petunjuk penyelesaian soal, serta memberikan rekomendasi pembelajaran.

## 2. Product Vision dan Objectives

### 2.1 Product Vision

Membangun platform pembelajaran digital yang interaktif, terstruktur, dan adaptif dengan dukungan kecerdasan buatan untuk meningkatkan efektivitas proses belajar mengajar.

### 2.2 Product Objectives

1. Menyediakan pengelolaan kelas digital dalam satu platform.
2. Memudahkan Guru mengelola materi, tugas, ujian, dan penilaian.
3. Memfasilitasi Siswa dalam mengikuti pembelajaran secara daring.
4. Menyediakan pendampingan belajar melalui AI Learning Assistant.
5. Memantau perkembangan belajar siswa secara terukur.
6. Meningkatkan motivasi belajar melalui gamifikasi.
7. Menyediakan sistem sertifikasi berdasarkan penyelesaian pembelajaran.

## 3. Scope dan Limitations

### 3.1 In Scope

- Authentication dan Role-Based Access Control.
- Manajemen pengguna.
- Manajemen kelas.
- Sistem bergabung kelas menggunakan kode atau undangan.
- Kelas reguler dan kelas mandiri.
- Pengelolaan materi pembelajaran.
- Tugas dan pengumpulan file.
- Ujian online.
- Penilaian otomatis dan manual.
- Komentar dan diskusi kelas.
- Jadwal dan kalender pembelajaran.
- Integrasi video conference.
- Monitoring progres belajar.
- AI Learning Assistant.
- Gamifikasi XP, level, dan leaderboard.
- Pengajuan dan penerbitan sertifikat.
- Notifikasi.
- Dashboard dan laporan aktivitas.

### 3.2 Out of Scope

- Aplikasi mobile native Android dan iOS.
- Sistem pembayaran dan marketplace kursus.
- Integrasi transaksi komersial.
- Sistem penerimaan siswa baru.
- Pengawasan ujian menggunakan face recognition atau proctoring AI.
- AI yang secara otomatis menetapkan nilai akademik resmi.
- AI yang menggantikan kewenangan Guru dalam pengambilan keputusan akademik.

## 4. Target Users dan Functional Requirements

### 4.1 Administrator

Administrator bertanggung jawab mengelola keseluruhan platform.

**Functional Requirements:**

- FR-ADM-01: Admin dapat login dan logout.
- FR-ADM-02: Admin dapat membuat, melihat, mengubah, dan menonaktifkan akun pengguna.
- FR-ADM-03: Admin dapat mengatur role dan hak akses pengguna.
- FR-ADM-04: Admin dapat membuat dan mengelola kelas.
- FR-ADM-05: Admin dapat menetapkan Guru pada kelas.
- FR-ADM-06: Admin dapat memantau aktivitas pembelajaran.
- FR-ADM-07: Admin dapat melihat laporan dan statistik platform.
- FR-ADM-08: Admin dapat mengelola konfigurasi AI Learning Assistant.
- FR-ADM-09: Admin dapat mengelola sistem XP dan level.
- FR-ADM-10: Admin dapat memverifikasi dan menerbitkan sertifikat.
- FR-ADM-11: Admin dapat mengelola pengaturan platform dan integrasi eksternal.

### 4.2 Guru

Guru bertanggung jawab terhadap penyelenggaraan pembelajaran.

**Functional Requirements:**

- FR-GRU-01: Guru dapat membuat kelas secara mandiri.
- FR-GRU-02: Guru dapat mengelola kelas yang dimiliki atau ditugaskan.
- FR-GRU-03: Guru dapat mengundang siswa melalui kode kelas atau undangan langsung.
- FR-GRU-04: Guru dapat membuat dan mengelola materi pembelajaran.
- FR-GRU-05: Guru dapat mengunggah dokumen, video, tautan, dan file pembelajaran.
- FR-GRU-06: Guru dapat membuat tugas dan menentukan tenggat waktu.
- FR-GRU-07: Guru dapat melihat dan mengunduh pengumpulan tugas.
- FR-GRU-08: Guru dapat membuat ujian online.
- FR-GRU-09: Guru dapat mengatur soal pilihan ganda dan esai.
- FR-GRU-10: Guru dapat memberikan nilai dan feedback.
- FR-GRU-11: Guru dapat mengelola diskusi kelas.
- FR-GRU-12: Guru dapat mengatur jadwal pembelajaran dan webinar.
- FR-GRU-13: Guru dapat melihat progres siswa.
- FR-GRU-14: Guru dapat memantau analitik penggunaan AI Learning Assistant teragregasi pada kelas yang dikelolanya (topik/materi yang sering ditanyakan, jumlah penggunaan), tanpa mengakses transkrip percakapan individu siswa sesuai kebijakan privasi.
- FR-GRU-15: Guru dapat mengelola profil dan keamanan akun.

### 4.3 Siswa

Siswa merupakan peserta kegiatan pembelajaran.

**Functional Requirements:**

- FR-SIS-01: Siswa dapat login dan logout.
- FR-SIS-02: Siswa dapat bergabung ke kelas menggunakan kode atau undangan.
- FR-SIS-03: Siswa dapat melihat daftar kelas yang diikuti.
- FR-SIS-04: Siswa dapat mengakses materi pembelajaran.
- FR-SIS-05: Siswa dapat mengerjakan dan mengumpulkan tugas.
- FR-SIS-06: Siswa dapat mengikuti ujian online.
- FR-SIS-07: Siswa dapat melihat nilai dan feedback.
- FR-SIS-08: Siswa dapat berpartisipasi dalam diskusi kelas.
- FR-SIS-09: Siswa dapat melihat jadwal pembelajaran.
- FR-SIS-10: Siswa dapat mengikuti video conference.
- FR-SIS-11: Siswa dapat melihat progres pembelajaran.
- FR-SIS-12: Siswa dapat menggunakan AI Learning Assistant.
- FR-SIS-13: Siswa dapat melihat XP, level, dan leaderboard.
- FR-SIS-14: Siswa dapat mengajukan sertifikat setelah memenuhi persyaratan.
- FR-SIS-15: Siswa dapat mengelola profil dan keamanan akun.

## 5. AI Learning Assistant Requirements

AI Learning Assistant merupakan modul pendamping belajar berbasis kecerdasan buatan.

### 5.1 AI Tutor

- AI dapat menjelaskan materi pembelajaran.
- AI dapat menyederhanakan penjelasan berdasarkan tingkat pemahaman siswa.
- AI dapat memberikan contoh tambahan.

### 5.2 AI Question Answering

- AI dapat menjawab pertanyaan siswa.
- AI memprioritaskan materi dan referensi yang tersedia dalam kelas.
- AI memberikan referensi materi yang digunakan untuk menyusun jawaban jika tersedia.
- AI memberikan informasi apabila jawaban tidak ditemukan dalam sumber pembelajaran.

### 5.3 AI Study Assistant

- AI dapat memberikan petunjuk pengerjaan tugas.
- AI dapat membantu memahami konsep soal.
- AI dapat membuat latihan tambahan.
- AI tidak boleh mengerjakan dan mengirimkan tugas atas nama siswa.

### 5.4 AI Progress Analysis

- AI dapat menganalisis riwayat aktivitas pembelajaran.
- AI dapat mengidentifikasi materi yang belum diselesaikan.
- AI dapat memberikan rekomendasi topik yang perlu dipelajari kembali.

### 5.5 AI Study Recommendation

- AI dapat memberikan rekomendasi materi dan latihan.
- Rekomendasi didasarkan pada progres dan aktivitas belajar yang tersedia.
- Guru tetap memiliki kewenangan menentukan materi dan evaluasi resmi.

### 5.6 AI Security and Limitations

- AI hanya boleh mengakses data sesuai hak akses siswa.
- AI tidak boleh mengakses data siswa lain tanpa otorisasi.
- AI tidak boleh mengubah nilai, progres resmi, atau status sertifikat.
- Percakapan AI harus mengikuti kebijakan penyimpanan dan privasi data.
- AI harus membedakan informasi dari materi kelas dan pengetahuan umum.
- Admin dapat mengatur provider, model, batas penggunaan, dan konfigurasi AI.

## 6. Core Business Rules

1. Setiap pengguna hanya dapat mengakses fitur sesuai role.
2. Guru dapat membuat beberapa kelas.
3. Admin dapat membuat kelas dan menetapkan Guru.
4. Satu kelas dapat memiliki lebih dari satu Guru jika diperlukan.
5. Siswa dapat mengikuti lebih dari satu kelas.
6. Kelas dapat diikuti melalui kode kelas atau undangan.
7. Kode kelas dapat dinonaktifkan atau diperbarui oleh Guru atau Admin yang berwenang.
8. Kelas reguler memiliki jadwal pembelajaran.
9. Kelas mandiri memungkinkan siswa mempelajari materi secara fleksibel.
10. Tugas memiliki tenggat waktu dan status pengumpulan.
11. Penilaian pilihan ganda dapat dilakukan otomatis.
12. Penilaian esai dilakukan oleh Guru atau melalui bantuan AI dengan hasil yang harus diverifikasi Guru.
13. Nilai resmi hanya dapat ditetapkan oleh Guru atau pihak yang diberi kewenangan.
14. XP diberikan secara idempoten pada aktivitas inti terverifikasi: penyelesaian materi (`material_completed`), tugas lulus/diterima (`assignment_graded`), dan ujian lulus (`exam_passed`).
15. Sertifikat hanya dapat diajukan setelah seluruh persyaratan kelas terpenuhi secara otomatis (100% materi *published* diselesaikan serta seluruh tugas dan ujian wajib terkumpul dengan nilai memenuhi batas kelulusan kelas, default 70), lalu masuk verifikasi Admin.
16. AI Learning Assistant hanya berfungsi sebagai pendamping belajar, bukan pengambil keputusan akademik; draf penilaian esai berbantuan AI dipicu *on-demand* oleh Guru dan harus dikonfirmasi Guru sebelum menjadi nilai resmi.

## 7. Non-Functional Requirements

### Usability
- UI sederhana, intuitif, dan responsif.
- Navigasi menyesuaikan role.
- Proses pembelajaran mudah dipahami pengguna baru.

### Performance
- API memiliki waktu respons yang optimal.
- Dashboard menggunakan pagination untuk data berjumlah besar.
- Pemrosesan file dan pekerjaan berat dilakukan secara asynchronous jika diperlukan.

### Security
- Password disimpan menggunakan hashing yang aman.
- Autentikasi menggunakan mekanisme token atau session yang aman.
- Authorization diterapkan pada backend.
- Validasi file upload.
- Proteksi terhadap SQL Injection, XSS, CSRF, dan akses tidak sah.
- Aktivitas penting dicatat dalam audit log.

### Scalability
- Sistem mendukung pertumbuhan jumlah pengguna dan kelas.
- Modul AI dapat menggunakan provider yang dapat diganti.
- Infrastruktur dapat dikembangkan secara bertahap.

### Reliability
- Backup database terjadwal.
- Penanganan error dan logging.
- Monitoring layanan backend dan database.

### Compatibility
- Mendukung desktop, tablet, dan smartphone melalui browser.
- Mendukung browser modern.

## 8. Technical Requirements

| Komponen | Teknologi |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Backend | Laravel REST API |
| Database | PostgreSQL |
| Authentication | Laravel Sanctum |
| Authorization | Role-Based Access Control |
| AI Integration | LLM API dengan pendekatan provider abstraction |
| AI Knowledge Retrieval | RAG (Retrieval-Augmented Generation) |
| File Storage | S3-compatible object storage |
| Cache / Queue | Redis |
| Real-time | Server-Sent Events (SSE) untuk streaming AI, polling untuk notifikasi (arsitektur Event/Listener siap WebSocket) |
| Video Conference | Input tautan langsung (Zoom / Google Meet / lainnya) + adapter Zoom API opsional |
| UI/UX Design | Figma |
| Deployment | VPS / Cloud Hosting |
| CDN / Security | Cloudflare |
| Email | SMTP |

## 9. Development Roadmap

### Phase 1 – Foundation
- Setup project.
- Authentication.
- Role dan permission.
- Manajemen pengguna.
- Database foundation.

### Phase 2 – Classroom Management
- Pembuatan kelas.
- Pengelolaan anggota.
- Kode kelas dan undangan.
- Dashboard Guru dan Siswa.

### Phase 3 – Learning Management
- Materi pembelajaran.
- Tugas dan pengumpulan.
- Ujian online.
- Penilaian dan feedback.

### Phase 4 – Communication and Scheduling
- Diskusi.
- Komentar.
- Kalender.
- Integrasi video conference.
- Notifikasi.

### Phase 5 – AI Learning Assistant
- Integrasi LLM.
- Knowledge retrieval berbasis materi kelas.
- AI Tutor dan Q&A.
- AI Study Assistant.
- AI Progress Analysis.

### Phase 6 – Gamification and Certification
- XP dan level.
- Leaderboard.
- Progress tracking.
- Sertifikat.

### Phase 7 – Quality Assurance and Deployment
- Testing.
- Security review.
- Performance testing.
- User acceptance testing.
- Deployment.
- Dokumentasi.

## 10. Success Metrics

- Tingkat keberhasilan pengguna dalam mengakses kelas.
- Jumlah tugas yang berhasil dikumpulkan.
- Persentase penyelesaian materi.
- Tingkat partisipasi siswa.
- Waktu respons aplikasi.
- Tingkat keberhasilan AI menjawab berdasarkan sumber pembelajaran.
- Tingkat penggunaan AI Learning Assistant.
- Persentase penyelesaian kelas.

## 11. Acceptance Criteria

Sistem dianggap memenuhi kebutuhan minimum apabila:

1. Ketiga role dapat login dan mengakses dashboard masing-masing.
2. Guru dan Admin dapat membuat serta mengelola kelas sesuai kewenangan.
3. Siswa dapat bergabung ke kelas melalui kode atau undangan.
4. Materi dapat diakses oleh anggota kelas.
5. Tugas dapat dibuat, dikumpulkan, dan dinilai.
6. Ujian online dapat dilaksanakan.
7. Nilai dan feedback dapat dilihat siswa.
8. AI dapat membantu siswa memahami materi.
9. Progres belajar dapat dipantau.
10. XP dan leaderboard dapat berfungsi.
11. Sertifikat dapat diajukan dan diverifikasi.
12. Seluruh fitur terlindungi oleh authorization backend.