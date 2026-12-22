'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Badge, Button, Card, EmptyState, ErrorNote, Input, PageHeader, Spinner } from '@/components/ui';
import { useApi } from '@/lib/use-api';

interface StudentRow {
  student: { id: number; name: string; email: string; is_active: boolean };
  classrooms: { id: number; name: string }[];
  classrooms_count: number;
  joined_at: string | null;
  summary: {
    total_materials: number;
    completed_materials: number;
    material_progress_pct: number;
    total_assignments: number;
    submitted_assignments: number;
    average_score: number | null;
    pending_reviews: number;
  };
}

interface StudentsPayload {
  data: {
    data: StudentRow[];
    current_page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
  meta: { classrooms: { id: number; name: string }[] };
}

function pctTone(pct: number): 'success' | 'warning' | 'danger' {
  if (pct >= 75) return 'success';
  if (pct >= 40) return 'warning';
  return 'danger';
}

export default function GuruStudentsPage() {
  const [search, setSearch] = useState('');
  const [classroomId, setClassroomId] = useState<string>('');
  const [page, setPage] = useState(1);

  const qs = useMemo(() => {
    const p = new URLSearchParams();
    if (search.trim()) p.set('search', search.trim());
    if (classroomId) p.set('classroom_id', classroomId);
    if (page > 1) p.set('page', String(page));
    const s = p.toString();
    return s ? `/teacher/students?${s}` : '/teacher/students';
  }, [search, classroomId, page]);

  const api = useApi<StudentsPayload>(qs, [qs]);
  const rows = useMemo(() => api.data?.data?.data ?? [], [api.data]);
  const metaClassrooms = api.data?.meta?.classrooms ?? [];
  const total = api.data?.data?.total ?? 0;
  const lastPage = api.data?.data?.last_page ?? 1;

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, r) => {
        acc.pending += r.summary.pending_reviews ?? 0;
        acc.students += 1;
        return acc;
      },
      { students: 0, pending: 0 },
    );
  }, [rows]);

  function applySearch(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
    void api.reload();
  }

  return (
    <>
      <PageHeader
        title="Daftar Siswa"
        description="Pantau perkembangan dan hasil belajar siswa dari semua kelas yang Anda ajar."
      />

      {/* Ringkasan */}
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs font-extrabold uppercase tracking-wide text-muted">Total Siswa</p>
          <p className="mt-1 font-display text-2xl font-extrabold">{total}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-extrabold uppercase tracking-wide text-muted">Siswa (halaman ini)</p>
          <p className="mt-1 font-display text-2xl font-extrabold">{totals.students}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-extrabold uppercase tracking-wide text-muted">Menunggu Penilaian</p>
          <p className="mt-1 font-display text-2xl font-extrabold">{totals.pending}</p>
        </Card>
      </div>

      {/* Filter */}
      <Card className="mb-4">
        <form onSubmit={applySearch} className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Input
              label="Cari Nama atau Email"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari siswa..."
            />
          </div>
          <label className="block">
            <span className="mb-1.5 block text-sm font-extrabold">Kelas</span>
            <select
              value={classroomId}
              onChange={(e) => {
                setClassroomId(e.target.value);
                setPage(1);
              }}
              className="h-12 w-full rounded-[14px] border-2 border-border bg-background px-3 text-sm font-semibold"
            >
              <option value="">Semua Kelas</option>
              {metaClassrooms.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        </form>
      </Card>

      {api.error && <div className="mb-4"><ErrorNote>{api.error}</ErrorNote></div>}

      {api.loading ? (
        <div className="flex justify-center py-8"><Spinner className="h-8 w-8 text-brand" /></div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="Belum ada siswa"
          description="Siswa akan muncul di sini setelah bergabung ke kelas yang Anda ajar."
        />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-extrabold uppercase tracking-wide text-muted">
                <th className="py-2 pr-3">Siswa</th>
                <th className="py-2 pr-3">Kelas</th>
                <th className="py-2 pr-3">Progres Materi</th>
                <th className="py-2 pr-3">Tugas</th>
                <th className="py-2 pr-3">Rata-rata</th>
                <th className="py-2 pr-3">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.student.id} className="border-b border-border last:border-0">
                  <td className="py-3 pr-3">
                    <p className="font-extrabold">{r.student.name}</p>
                    <p className="text-xs text-muted">{r.student.email}</p>
                    {!r.student.is_active && (
                      <Badge tone="danger" className="mt-1">Nonaktif</Badge>
                    )}
                  </td>
                  <td className="py-3 pr-3">
                    <div className="flex flex-wrap gap-1">
                      {r.classrooms.slice(0, 2).map((c) => (
                        <Badge key={c.id} tone="info">{c.name}</Badge>
                      ))}
                      {r.classrooms.length > 2 && (
                        <Badge tone="neutral">+{r.classrooms.length - 2}</Badge>
                      )}
                    </div>
                  </td>
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-24 rounded-full bg-border">
                        <div
                          className="h-full rounded-full bg-brand"
                          style={{ width: `${r.summary.material_progress_pct}%` }}
                        />
                      </div>
                      <Badge tone={pctTone(r.summary.material_progress_pct)}>
                        {r.summary.material_progress_pct}%
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {r.summary.completed_materials}/{r.summary.total_materials} materi
                    </p>
                  </td>
                  <td className="py-3 pr-3">
                    <p className="font-bold">
                      {r.summary.submitted_assignments}/{r.summary.total_assignments}
                    </p>
                    {r.summary.pending_reviews > 0 && (
                      <Badge tone="warning" className="mt-1">
                        {r.summary.pending_reviews} menunggu
                      </Badge>
                    )}
                  </td>
                  <td className="py-3 pr-3">
                    {r.summary.average_score !== null ? (
                      <Badge tone={pctTone(r.summary.average_score)}>{r.summary.average_score}</Badge>
                    ) : (
                      <span className="text-muted">-</span>
                    )}
                  </td>
                  <td className="py-3 pr-3">
                    <Link href={`/dashboard/guru/students/${r.student.id}`}>
                      <Button size="sm">Review</Button>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {lastPage > 1 && (
            <div className="mt-4 flex items-center justify-between">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                ← Sebelumnya
              </Button>
              <span className="text-xs font-bold text-muted">
                Halaman {page} dari {lastPage}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= lastPage}
                onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
              >
                Berikutnya →
              </Button>
            </div>
          )}
        </Card>
      )}
    </>
  );
}
