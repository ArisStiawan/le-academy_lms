'use client';

import Link from 'next/link';
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader, Spinner } from '@/components/ui';
import { listOf, tanggal, useApi } from '@/lib/use-api';

interface ScheduleItem {
  id: number;
  title: string;
  description: string | null;
  start_at: string;
  end_at: string;
  meeting_provider: string;
  meeting_url: string | null;
  classroom?: { id: number; name: string; class_code: string };
}

export default function GuruSchedulesPage() {
  const schedApi = useApi<unknown>('/schedules/me');
  const rows = listOf<ScheduleItem>(schedApi.data);

  return (
    <>
      <PageHeader
        title="Jadwal Sesi Mengajar"
        description="Daftar seluruh jadwal live session dari kelas yang Anda ampu."
      />

      <Card>
        <CardHeader title="Agenda Mengajar" subtitle={`${rows.length} jadwal ditemukan`} />
        {schedApi.loading ? (
          <div className="flex justify-center py-8"><Spinner className="h-8 w-8 text-brand" /></div>
        ) : rows.length === 0 ? (
          <EmptyState
            title="Belum ada jadwal sesi"
            description="Buka tab Jadwal di dalam ruang kelas untuk membuat sesi Zoom atau Google Meet."
          />
        ) : (
          <div className="space-y-3">
            {rows.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-border p-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-base font-extrabold">{s.title}</span>
                    <Badge tone="info">{s.meeting_provider}</Badge>
                    {s.classroom && <Badge tone="brand">{s.classroom.name}</Badge>}
                  </div>
                  <p className="mt-1 text-xs font-bold text-muted">
                    {tanggal(s.start_at)} – {tanggal(s.end_at)}
                  </p>
                  {s.description && <p className="mt-1 text-sm text-muted">{s.description}</p>}
                </div>
                <div className="flex gap-2">
                  {s.classroom && (
                    <Link href={`/dashboard/guru/classrooms/${s.classroom.id}`}>
                      <Button size="sm" variant="outline">Buka Kelas</Button>
                    </Link>
                  )}
                  {s.meeting_url && (
                    <a href={s.meeting_url} target="_blank" rel="noreferrer">
                      <Button size="sm" variant="success">Mulai Meeting →</Button>
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}
