'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Input, PageHeader, Spinner } from '@/components/ui';
import { apiError, listOf, useApi } from '@/lib/use-api';
import api from '@/lib/api';

interface ClassroomItem {
  id: number;
  name: string;
  description: string | null;
  class_code: string;
  class_type: 'regular' | 'self_paced';
  passing_score: number;
  published_materials_count?: number;
  teachers?: { id: number; name: string }[];
}

export default function SiswaClassroomsPage() {
  const classesApi = useApi<unknown>('/classrooms');
  const rows = listOf<ClassroomItem>(classesApi.data);

  const [classCode, setClassCode] = useState('');
  const [inviteToken, setInviteToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function joinByCode(e: React.FormEvent) {
    e.preventDefault();
    if (!classCode.trim()) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await api.post<{ message: string }>('/classrooms/join', {
        class_code: classCode.trim().toUpperCase(),
      });
      setClassCode('');
      setNotice(res.data.message);
      await classesApi.reload();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  }

  async function acceptInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteToken.trim()) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await api.post<{ message: string }>(`/invitations/${encodeURIComponent(inviteToken.trim())}/accept`);
      setInviteToken('');
      setNotice(res.data.message);
      await classesApi.reload();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Kelas Saya"
        description="Gabung ke kelas baru dengan kode kelas atau token undangan, lalu buka ruang belajar Anda."
      />

      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      {notice && <div className="mb-4 rounded-[14px] bg-mint-soft px-4 py-3 text-sm font-bold text-mint-dark">{notice}</div>}

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Gabung via Kode Kelas" />
          <form onSubmit={joinByCode} className="flex items-end gap-2">
            <div className="flex-1">
              <Input label="Kode Kelas" value={classCode} onChange={(e) => setClassCode(e.target.value)} placeholder="CLS-XXXXXX" />
            </div>
            <Button type="submit" loading={busy}>Gabung</Button>
          </form>
        </Card>

        <Card>
          <CardHeader title="Terima Undangan Kelas" />
          <form onSubmit={acceptInvite} className="flex items-end gap-2">
            <div className="flex-1">
              <Input label="Token Undangan" value={inviteToken} onChange={(e) => setInviteToken(e.target.value)} placeholder="Tempel token undangan..." />
            </div>
            <Button type="submit" variant="outline" loading={busy}>Terima</Button>
          </form>
        </Card>
      </div>

      {classesApi.loading ? (
        <div className="flex justify-center py-8"><Spinner className="h-8 w-8 text-brand" /></div>
      ) : rows.length === 0 ? (
        <EmptyState title="Belum ada kelas" description="Gabung kelas menggunakan kode kelas dari Guru Anda." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((c) => (
            <Card key={c.id} className="flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="brand">{c.class_code}</Badge>
                  <Badge tone="info">{c.class_type === 'regular' ? 'Regular' : 'Self-Paced'}</Badge>
                </div>
                <h3 className="mt-2 font-display text-lg font-extrabold">{c.name}</h3>
                {c.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{c.description}</p>}
                <p className="mt-2 text-xs font-bold text-muted">
                  {c.published_materials_count ?? 0} materi · Guru: {c.teachers?.map((t) => t.name).join(', ') || '-'}
                </p>
              </div>
              <Link href={`/dashboard/siswa/classrooms/${c.id}`}>
                <Button size="sm" className="w-full">Masuk Kelas →</Button>
              </Link>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
