'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Badge, Button, Card, ErrorNote, Input } from '@/components/ui';
import { Ic } from '@/components/icons';
import { Mascot } from '@/components/mascot';
import api from '@/lib/api';
import { apiError, tanggalSaja } from '@/lib/use-api';

const HIGHLIGHTS = [
  {
    icon: Ic.sparkle,
    title: 'AI Learning Assistant',
    desc: 'Tanya jawab interaktif berbasis materi kelas dengan rujukan sumber otomatis.',
    tone: 'bg-brand-soft text-brand-dark',
  },
  {
    icon: Ic.book,
    title: 'Ruang Kelas Kolaboratif',
    desc: 'Materi, tugas, ujian berwaktu, forum diskusi, dan jadwal live dalam satu tempat.',
    tone: 'bg-sky-soft text-sky-dark',
  },
  {
    icon: Ic.bolt,
    title: 'Gamifikasi XP & Level',
    desc: 'Kumpulkan XP dari setiap materi, tugas, dan ujian untuk naik peringkat.',
    tone: 'bg-sun-soft text-sun-dark',
  },
  {
    icon: Ic.award,
    title: 'Sertifikat Terverifikasi',
    desc: 'Kelulusan dicek otomatis dari progres & nilai, lalu diverifikasi Admin.',
    tone: 'bg-mint-soft text-mint-dark',
  },
];

const ROLES_PREVIEW = [
  {
    title: 'Untuk Siswa',
    badge: 'Belajar Terarah',
    tone: 'brand' as const,
    points: [
      'Gabung kelas mudah dengan kode kelas atau tautan undangan',
      'AI Assistant pribadi yang membimbing pemahaman tanpa memberi contekan',
      'Ujian interaktif dengan timer & autosave otomatis',
      'Pantau progres, XP, leaderboard, dan klaim sertifikat kelulusan',
    ],
  },
  {
    title: 'Untuk Guru',
    badge: 'Mengajar Cerdas',
    tone: 'info' as const,
    points: [
      'Kelola materi, lampiran PDF/DOCX, tugas, ujian PG/Esai, & jadwal live',
      'Draf penilaian esai berbantuan AI (wajib konfirmasi Guru sebelum terbit)',
      'Analitik AI agregat untuk melihat topik yang paling sering ditanyakan siswa',
      'Undang co-teacher dan pantau progres setiap siswa di kelas',
    ],
  },
  {
    title: 'Untuk Administrator',
    badge: 'Kontrol Penuh',
    tone: 'success' as const,
    points: [
      'Manajemen akun Admin, Guru, dan Siswa serta audit log aktivitas',
      'Konfigurasi model AI, kuota harian siswa, dan retensi percakapan',
      'Atur tingkatan level XP gamifikasi platform',
      'Verifikasi dan terbitkan nomor sertifikat resmi kelulusan',
    ],
  },
];

export default function HomePage() {
  const [certCode, setCertCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyErr, setVerifyErr] = useState<string | null>(null);
  const [verified, setVerified] = useState<{
    certificate_number: string;
    student_name: string;
    classroom_name: string;
    issued_at: string;
  } | null>(null);

  async function onVerify(e: React.FormEvent) {
    e.preventDefault();
    if (!certCode.trim()) return;
    setVerifyErr(null);
    setVerified(null);
    setVerifying(true);
    try {
      const res = await api.get<{
        data: { certificate_number: string; student_name: string; classroom_name: string; issued_at: string };
      }>(`/certificates/verify/${encodeURIComponent(certCode.trim())}`);
      setVerified(res.data.data);
    } catch (err) {
      setVerifyErr(apiError(err));
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div className="min-h-screen">
      {/* Navbar */}
      <header className="sticky top-0 z-20 border-b border-border bg-card/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <div className="grid h-10 w-10 place-items-center rounded-[14px] bg-brand font-display text-lg font-extrabold text-brand-fg shadow-[0_3px_0_var(--brand-dark)]">
              LE
            </div>
            <span className="font-display text-lg font-extrabold">LE Academy</span>
          </div>
          <nav className="hidden items-center gap-6 text-sm font-extrabold text-muted md:flex">
            <a href="#fitur" className="transition hover:text-brand-dark">Fitur Utama</a>
            <a href="#peran" className="transition hover:text-brand-dark">Peran Pengguna</a>
            <a href="#verifikasi" className="transition hover:text-brand-dark">Verifikasi Sertifikat</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/login">
              <Button variant="outline" size="sm">Masuk</Button>
            </Link>
            <Link href="/register">
              <Button size="sm">Daftar Siswa</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-brand-soft" />
        <div className="pointer-events-none absolute -right-20 top-10 h-56 w-56 rounded-[48px] bg-sun-soft" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 lg:grid-cols-2 lg:py-24">
          <div className="text-center lg:text-left">
            <Badge tone="brand" className="mb-4">
              <Ic.sparkle className="h-4 w-4" /> Classroom + AI Learning Assistant v2.0
            </Badge>
            <h1 className="font-display text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl">
              Ruang kelas modern dengan <span className="text-brand">Asisten AI cerdas</span>
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-base font-semibold text-muted lg:mx-0">
              Platform pembelajaran kolaboratif lengkap: materi terindeks RAG, tugas &amp; ujian interaktif,
              diskusi kelas, jadwal sesi live, gamifikasi XP, dan sertifikat terverifikasi.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3 lg:justify-start">
              <Link href="/register">
                <Button size="lg">
                  Daftar sebagai Siswa <Ic.rocket className="h-5 w-5" />
                </Button>
              </Link>
              <Link href="/login">
                <Button size="lg" variant="outline">Masuk ke Ruang Kelas</Button>
              </Link>
            </div>
          </div>

          <div className="relative flex justify-center">
            <div className="relative grid h-64 w-64 place-items-center rounded-[48px] bg-brand-soft sm:h-80 sm:w-80">
              <div className="pointer-events-none absolute -left-4 top-6 h-14 w-14 rounded-2xl bg-sun/70" />
              <div className="pointer-events-none absolute -right-2 bottom-8 h-10 w-10 rounded-full bg-mint" />
              <div className="pointer-events-none absolute right-6 top-2 h-8 w-8 rounded-xl bg-coral" />
              <Mascot className="h-44 w-44 sm:h-56 sm:w-56" />
            </div>
          </div>
        </div>
      </section>

      {/* Fitur */}
      <section id="fitur" className="mx-auto max-w-6xl px-4 py-12">
        <div className="mb-6 text-center">
          <h2 className="font-display text-2xl font-extrabold sm:text-3xl">Semua kebutuhan belajar dalam satu ruang</h2>
          <p className="mt-1 text-sm font-semibold text-muted">Dirancang untuk pengalaman belajar yang aktif, terukur, dan menyenangkan.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {HIGHLIGHTS.map((h) => (
            <Card key={h.title} className="flex flex-col gap-3">
              <span className={`grid h-12 w-12 place-items-center rounded-2xl ${h.tone}`}>
                <h.icon className="h-6 w-6" />
              </span>
              <div>
                <h3 className="font-display text-base font-extrabold">{h.title}</h3>
                <p className="mt-0.5 text-sm font-semibold text-muted">{h.desc}</p>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* Peran */}
      <section id="peran" className="mx-auto max-w-6xl px-4 py-12">
        <div className="mb-8 text-center">
          <h2 className="font-display text-2xl font-extrabold sm:text-3xl">Alur terpadu untuk 3 peran utama</h2>
        </div>
        <div className="grid gap-5 lg:grid-cols-3">
          {ROLES_PREVIEW.map((r) => (
            <Card key={r.title} className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-extrabold">{r.title}</h3>
                <Badge tone={r.tone}>{r.badge}</Badge>
              </div>
              <ul className="space-y-2 text-sm font-semibold text-muted">
                {r.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2">
                    <Ic.check className="mt-0.5 h-4 w-4 shrink-0 text-mint" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      </section>

      {/* Verifikasi Sertifikat Publik */}
      <section id="verifikasi" className="mx-auto max-w-3xl px-4 py-12">
        <Card>
          <div className="text-center">
            <Badge tone="success" className="mb-2"><Ic.award className="h-4 w-4" /> Verifikasi Publik</Badge>
            <h2 className="font-display text-xl font-extrabold">Cek Keaslian Sertifikat LE Academy</h2>
            <p className="mt-1 text-sm font-semibold text-muted">
              Masukkan nomor sertifikat (contoh: LEA-202612-XXXXXX) untuk memverifikasi kelulusan resmi.
            </p>
          </div>
          <form onSubmit={onVerify} className="mt-4 flex flex-wrap gap-2">
            <div className="min-w-56 flex-1">
              <Input
                value={certCode}
                onChange={(e) => setCertCode(e.target.value)}
                placeholder="Masukkan nomor sertifikat..."
              />
            </div>
            <Button type="submit" loading={verifying}>Verifikasi</Button>
          </form>
          {verifyErr && <div className="mt-3"><ErrorNote>{verifyErr}</ErrorNote></div>}
          {verified && (
            <div className="mt-4 rounded-[14px] border border-mint/40 bg-mint-soft p-4 text-sm">
              <p className="font-extrabold text-mint-dark">Sertifikat Valid &amp; Resmi Terdaftar</p>
              <p className="mt-1 font-semibold">
                Nomor: <strong>{verified.certificate_number}</strong> · Penerima: <strong>{verified.student_name}</strong>
              </p>
              <p className="text-xs font-semibold text-muted">
                Kelas: {verified.classroom_name} · Diterbitkan: {tanggalSaja(verified.issued_at)}
              </p>
            </div>
          )}
        </Card>
      </section>

      <footer className="border-t border-border py-8 text-center text-sm font-semibold text-muted">
        © {new Date().getFullYear()} LE Academy — Classroom &amp; AI Learning Assistant
      </footer>
    </div>
  );
}
