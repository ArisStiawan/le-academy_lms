'use client';

import Link from 'next/link';
import { Badge, Card, CardHeader, EmptyState, PageHeader, Spinner, StatCard } from '@/components/ui';
import { listOf, useApi } from '@/lib/use-api';

interface AiUsage {
  total_conversations: number;
  total_messages: number;
  total_tokens: number;
  today_queries: number;
  top_classrooms: { classroom_id: number; conversations_count: number; classroom?: { id: number; name: string } }[];
}

export default function AdminDashboard() {
  const users = useApi<unknown>('/users');
  const classrooms = useApi<unknown>('/classrooms');
  const certs = useApi<unknown>('/certificates?status=requested');
  const aiUsage = useApi<{ data: AiUsage }>('/admin/ai/usage');

  const userRows = listOf<{ id: number }>(users.data);
  const classRows = listOf<{ id: number; name: string; class_code: string; active_students_count?: number }>(classrooms.data);
  const pendingCerts = listOf<unknown>(certs.data);
  const ai = aiUsage.data?.data;

  return (
    <>
      <PageHeader title="Dasbor Administrator" description="Ringkasan platform Classroom & AI Learning Assistant LE Academy." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Pengguna" value={userRows.length} tone="brand" />
        <StatCard label="Total Kelas" value={classRows.length} tone="info" />
        <StatCard label="Sertifikat Menunggu" value={pendingCerts.length} tone="warning" />
        <StatCard label="Query AI Hari Ini" value={ai?.today_queries ?? 0} hint={`${ai?.total_tokens ?? 0} token total`} tone="success" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Kelas Terbaru"
            action={<Link href="/dashboard/admin/classrooms" className="text-sm font-extrabold text-brand hover:underline">Kelola Kelas →</Link>}
          />
          {classrooms.loading ? (
            <Spinner />
          ) : classRows.length === 0 ? (
            <EmptyState title="Belum ada kelas" />
          ) : (
            <ul className="space-y-2">
              {classRows.slice(0, 5).map((c) => (
                <li key={c.id} className="flex items-center justify-between rounded-[14px] border border-border px-3.5 py-2.5 text-sm">
                  <Link href={`/dashboard/admin/classrooms/${c.id}`} className="font-extrabold hover:text-brand">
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
            title="Penggunaan AI per Kelas"
            action={<Link href="/dashboard/admin/ai-settings" className="text-sm font-extrabold text-brand hover:underline">Pengaturan AI →</Link>}
          />
          {aiUsage.loading ? (
            <Spinner />
          ) : !ai || ai.top_classrooms.length === 0 ? (
            <EmptyState title="Belum ada aktivitas AI" />
          ) : (
            <ul className="space-y-2">
              {ai.top_classrooms.map((row) => (
                <li key={row.classroom_id} className="flex items-center justify-between rounded-[14px] border border-border px-3.5 py-2.5 text-sm">
                  <span className="font-extrabold">{row.classroom?.name ?? `Kelas #${row.classroom_id}`}</span>
                  <Badge tone="success">{row.conversations_count} sesi</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
