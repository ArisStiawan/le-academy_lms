'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, PageHeader, Spinner } from '@/components/ui';
import { apiError, listOf, tanggal, useApi } from '@/lib/use-api';
import api from '@/lib/api';

interface ProgressItem {
  enrollment_id: number;
  classroom: { id: number; name: string; class_code: string };
  material_progress_pct: number;
}

interface CertItem {
  id: number;
  classroom_id: number;
  status: 'requested' | 'issued' | 'rejected';
  certificate_number: string | null;
  rejection_reason: string | null;
  issued_at: string | null;
  classroom?: { id: number; name: string; class_code: string };
}

const STATUS_TONE: Record<string, 'warning' | 'success' | 'danger'> = {
  requested: 'warning',
  issued: 'success',
  rejected: 'danger',
};

const STATUS_LABEL: Record<string, string> = {
  requested: 'Menunggu Verifikasi Admin',
  issued: 'Terbit',
  rejected: 'Ditolak',
};

export default function SiswaCertificatesPage() {
  const progressApi = useApi<unknown>('/progress/me');
  const certsApi = useApi<unknown>('/certificates/me');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const progressRows = listOf<ProgressItem>(progressApi.data);
  const certs = listOf<CertItem>(certsApi.data);
  const certByClass = new Map(certs.map((c) => [c.classroom_id, c]));

  async function requestCert(classroomId: number) {
    setError(null);
    setNotice(null);
    setBusyId(classroomId);
    try {
      await api.post('/certificates', { classroom_id: classroomId });
      setNotice('Pengajuan sertifikat berhasil dikirim dan menunggu verifikasi Admin.');
      await certsApi.reload();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Sertifikat Saya"
        description="Ajukan sertifikat kelulusan setelah menyelesaikan 100% materi dan lulus tugas/ujian wajib kelas."
      />

      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      {notice && <div className="mb-4 rounded-[14px] bg-mint-soft px-4 py-3 text-sm font-bold text-mint-dark">{notice}</div>}

      <Card className="mb-6">
        <CardHeader title="Sertifikat yang Diajukan / Terbit" />
        {certsApi.loading ? (
          <div className="flex justify-center py-6"><Spinner /></div>
        ) : certs.length === 0 ? (
          <EmptyState title="Belum ada sertifikat" description="Selesaikan seluruh syarat kelas untuk mengajukan sertifikat." />
        ) : (
          <div className="space-y-3">
            {certs.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-border p-3.5 text-sm">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold">{c.classroom?.name ?? `Kelas #${c.classroom_id}`}</span>
                    <Badge tone={STATUS_TONE[c.status] ?? 'warning'}>{STATUS_LABEL[c.status] ?? c.status}</Badge>
                    {c.certificate_number && <Badge tone="info">{c.certificate_number}</Badge>}
                  </div>
                  {c.issued_at && <p className="mt-1 text-xs text-muted">Diterbitkan: {tanggal(c.issued_at)}</p>}
                  {c.rejection_reason && <p className="mt-1 text-xs font-bold text-coral-dark">Alasan ditolak: {c.rejection_reason}</p>}
                </div>
                {c.status === 'issued' && (
                  <Link href="/#verifikasi">
                    <Button size="sm" variant="outline">Verifikasi Publik</Button>
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <CardHeader title="Status Kelayakan per Kelas" subtitle="Pemeriksaan kelayakan otomatis dilakukan di tab Sertifikat masing-masing kelas atau tombol Ajukan." />
        {progressApi.loading ? (
          <Spinner />
        ) : progressRows.length === 0 ? (
          <EmptyState title="Belum tergabung di kelas manapun" />
        ) : (
          <div className="space-y-2.5">
            {progressRows.map((p) => {
              const existing = certByClass.get(p.classroom.id);
              return (
                <div key={p.enrollment_id} className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-border p-3 text-sm">
                  <div>
                    <Link href={`/dashboard/siswa/classrooms/${p.classroom.id}`} className="font-extrabold hover:text-brand">
                      {p.classroom.name}
                    </Link>
                    <p className="text-xs text-muted">Progres materi: {p.material_progress_pct}%</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link href={`/dashboard/siswa/classrooms/${p.classroom.id}`}>
                      <Button size="sm" variant="outline">Detail Syarat</Button>
                    </Link>
                    <Button
                      size="sm"
                      disabled={!!existing && existing.status !== 'rejected'}
                      loading={busyId === p.classroom.id}
                      onClick={() => requestCert(p.classroom.id)}
                    >
                      {existing && existing.status !== 'rejected' ? 'Sudah Diajukan' : 'Ajukan Sertifikat'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </>
  );
}
