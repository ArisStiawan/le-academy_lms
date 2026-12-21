'use client';

import { useState } from 'react';
import {
  Badge, Button, Card, CardHeader, EmptyState, ErrorNote, PageHeader, Spinner,
} from '@/components/ui';
import { apiError, listOf, tanggal, useApi } from '@/lib/use-api';
import api from '@/lib/api';

interface Cert {
  id: number;
  status: 'requested' | 'issued' | 'rejected';
  certificate_number: string | null;
  issued_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  student?: { id: number; name: string; email: string };
  classroom?: { id: number; name: string; class_code: string };
}

type Filter = '' | 'requested' | 'issued' | 'rejected';

const STATUS_TONE: Record<string, 'warning' | 'success' | 'danger' | 'neutral'> = {
  requested: 'warning',
  issued: 'success',
  rejected: 'danger',
};

const STATUS_LABEL: Record<string, string> = {
  requested: 'Menunggu Verifikasi',
  issued: 'Terbit',
  rejected: 'Ditolak',
};

/** Daftar pengajuan sertifikat + verifikasi Admin. */
export function CertificateReview({ showHeader = true }: { showHeader?: boolean }) {
  const [filter, setFilter] = useState<Filter>('requested');
  const certs = useApi<unknown>(`/certificates${filter ? `?status=${filter}` : ''}`, [filter]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  const rows = listOf<Cert>(certs.data);

  async function approve(c: Cert) {
    setError(null);
    setBusy(c.id);
    try {
      await api.patch(`/certificates/${c.id}/approve`);
      await certs.reload();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(null);
    }
  }

  async function reject(c: Cert) {
    const reason = prompt('Alasan penolakan (wajib diisi):');
    if (!reason || !reason.trim()) return;
    setError(null);
    setBusy(c.id);
    try {
      await api.patch(`/certificates/${c.id}/reject`, { rejection_reason: reason.trim() });
      await certs.reload();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {showHeader && (
        <PageHeader
          title="Verifikasi Sertifikat"
          description="Setujui atau tolak pengajuan sertifikat dari siswa yang telah memenuhi syarat kelas."
        />
      )}

      <div className="mb-4 flex flex-wrap gap-2">
        {(['requested', 'issued', 'rejected', ''] as Filter[]).map((f) => (
          <button
            key={f || 'all'}
            onClick={() => setFilter(f)}
            className={`rounded-full px-3.5 py-1.5 text-sm font-extrabold transition ${
              filter === f ? 'bg-brand text-brand-fg' : 'border border-border bg-card hover:bg-brand-soft'
            }`}
          >
            {f === '' ? 'Semua' : STATUS_LABEL[f]}
          </button>
        ))}
      </div>

      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}

      <Card>
        <CardHeader title="Daftar Pengajuan Sertifikat" subtitle={`${rows.length} data ditemukan`} />
        {certs.loading ? (
          <div className="flex justify-center py-8"><Spinner className="h-8 w-8 text-brand" /></div>
        ) : rows.length === 0 ? (
          <EmptyState title="Tidak ada pengajuan sertifikat" description="Belum ada sertifikat pada filter ini." />
        ) : (
          <div className="space-y-3">
            {rows.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-border p-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-base font-extrabold">{c.student?.name ?? 'Siswa'}</span>
                    <Badge tone={STATUS_TONE[c.status] ?? 'neutral'}>{STATUS_LABEL[c.status] ?? c.status}</Badge>
                    {c.certificate_number && <Badge tone="info">{c.certificate_number}</Badge>}
                  </div>
                  <p className="mt-1 text-sm font-semibold text-muted">
                    Kelas: <strong className="text-foreground">{c.classroom?.name ?? '-'}</strong> · {c.student?.email}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    Diajukan: {tanggal(c.created_at)} {c.issued_at ? `· Terbit: ${tanggal(c.issued_at)}` : ''}
                  </p>
                  {c.rejection_reason && (
                    <p className="mt-1 text-xs font-semibold text-coral-dark">Alasan ditolak: {c.rejection_reason}</p>
                  )}
                </div>
                {c.status !== 'issued' && (
                  <div className="flex shrink-0 gap-2">
                    <Button size="sm" variant="success" loading={busy === c.id} onClick={() => approve(c)}>
                      Terbitkan
                    </Button>
                    {c.status === 'requested' && (
                      <Button size="sm" variant="danger" loading={busy === c.id} onClick={() => reject(c)}>
                        Tolak
                      </Button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}
