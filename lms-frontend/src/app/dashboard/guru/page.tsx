'use client';

import Link from 'next/link';
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader, Spinner, StatCard } from '@/components/ui';
import { useAuth } from '@/lib/auth-context';
import { listOf, tanggal, useApi } from '@/lib/use-api';

interface ClassroomItem {
  id: number;
  name: string;
  class_code: string;
  class_type: string;
  active_students_count?: number;
  published_materials_count?: number;
}

interface ScheduleItem {
  id: number;
  title: string;
  start_at: string;
  meeting_provider: string;
  meeting_url: string | null;
  classroom?: { id: number; name: string };
}

export default function GuruDashboard() {
  const { user } = useAuth();
  const classesApi = useApi<unknown>('/classrooms');
  const schedulesApi = useApi<unknown>('/schedules/me');

  const classes = listOf<ClassroomItem>(classesApi.data);
  const schedules = listOf<ScheduleItem>(schedulesApi.data);
  const totalStudents = classes.reduce((s, c) => s + (c.active_students_count ?? 0), 0);
  const totalMaterials = classes.reduce((s, c) => s + (c.published_materials_count ?? 0), 0);

  return (
    <>
      <PageHeader
        title={`Halo, ${user?.name ?? 'Guru'}`}
        description="Kelola kelas, materi, penilaian berbantuan AI, dan jadwal sesi mengajar."
        action={
          <Link href="/dashboard/guru/classrooms">
            <Button size="sm">Kelola Kelas</Button>
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Kelas Diampu" value={classes.length} tone="brand" />
        <StatCard label="Total Siswa Aktif" value={totalStudents} tone="info" />
        <StatCard label="Materi Dipublikasi" value={totalMaterials} tone="success" />
        <StatCard label="Jadwal Mendatang" value={schedules.length} tone="warning" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Kelas Saya"
            action={<Link href="/dashboard/guru/classrooms" className="text-sm font-extrabold text-brand hover:underline">Lihat semua →</Link>}
          />
          {classesApi.loading ? (
            <Spinner />
          ) : classes.length === 0 ? (
            <EmptyState title="Belum ada kelas" description="Buat kelas pertama Anda di menu Kelas Saya." />
          ) : (
            <ul className="space-y-2.5">
              {classes.slice(0, 5).map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 rounded-[14px] border border-border px-3.5 py-2.5 text-sm">
                  <Link href={`/dashboard/guru/classrooms/${c.id}`} className="font-extrabold hover:text-brand">
                    {c.name}
                  </Link>
                  <div className="flex items-center gap-2">
                    <Badge tone="brand">{c.class_code}</Badge>
                    <Badge tone="info">{c.active_students_count ?? 0} siswa</Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Jadwal Mengajar Terdekat"
            action={<Link href="/dashboard/guru/schedules" className="text-sm font-extrabold text-brand hover:underline">Lihat semua →</Link>}
          />
          {schedulesApi.loading ? (
            <Spinner />
          ) : schedules.length === 0 ? (
            <EmptyState title="Belum ada jadwal sesi" description="Tambahkan jadwal live meeting dari dalam halaman kelas." />
          ) : (
            <ul className="space-y-2.5">
              {schedules.slice(0, 5).map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 rounded-[14px] border border-border px-3.5 py-2.5 text-sm">
                  <div>
                    <p className="font-extrabold">{s.title}</p>
                    <p className="text-xs text-muted">
                      {s.classroom?.name} · {tanggal(s.start_at)}
                    </p>
                  </div>
                  <Badge tone="info">{s.meeting_provider}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
