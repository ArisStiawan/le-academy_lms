'use client';

import { useState } from 'react';
import { Badge, Card, CardHeader, EmptyState, PageHeader, Spinner } from '@/components/ui';
import { listOf, objOf, useApi } from '@/lib/use-api';

interface LeaderboardRow {
  rank: number;
  user: { id: number; name: string };
  total_xp: number;
  level: string | null;
}

interface GamificationData {
  total_xp: number;
  level: { id: number; name: string; min_xp: number } | null;
  recent_xp_logs: { id: number; source_type: string; points: number; classroom?: { name: string } | null }[];
}

interface ClassroomOption {
  id: number;
  name: string;
}

export default function LeaderboardPage() {
  const [classroomId, setClassroomId] = useState('');
  const classesApi = useApi<unknown>('/classrooms');
  const gamifApi = useApi<{ data: GamificationData }>('/gamification/me');
  const lbApi = useApi<unknown>(
    `/leaderboard?limit=50${classroomId ? `&classroom_id=${classroomId}` : ''}`,
    [classroomId]
  );

  const classes = listOf<ClassroomOption>(classesApi.data);
  const gamif = objOf<GamificationData>(gamifApi.data);
  const rows = listOf<LeaderboardRow>(lbApi.data);

  return (
    <>
      <PageHeader title="Leaderboard XP" description="Peringkat siswa berdasarkan total XP global atau per kelas." />

      {gamif && (
        <Card className="mb-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <p className="text-xs font-bold uppercase text-muted">Total XP Anda</p>
              <p className="font-display text-2xl font-extrabold text-brand">{gamif.total_xp} XP</p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase text-muted">Level Saat Ini</p>
              <p className="font-display text-2xl font-extrabold">{gamif.level?.name ?? 'Pemula'}</p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase text-muted">Filter Ruang Kelas</p>
              <select
                value={classroomId}
                onChange={(e) => setClassroomId(e.target.value)}
                className="mt-1 h-10 w-full rounded-[12px] border-2 border-border bg-background px-3 text-sm font-semibold"
              >
                <option value="">Global (Semua Kelas)</option>
                {classes.map((c) => (
                  <option key={c.id} value={String(c.id)}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>
        </Card>
      )}

      <Card>
        <CardHeader title={classroomId ? 'Peringkat Kelas' : '50 Teratas Global'} />
        {lbApi.loading ? (
          <div className="flex justify-center py-8"><Spinner className="h-8 w-8 text-brand" /></div>
        ) : rows.length === 0 ? (
          <EmptyState title="Belum ada data XP" description="Selesaikan materi, tugas, atau ujian untuk meraih XP." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted">
                  <th className="w-16 py-2">Rank</th>
                  <th className="py-2">Nama</th>
                  <th className="py-2">Level</th>
                  <th className="py-2 text-right">XP</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.rank} className="border-b border-border last:border-0">
                    <td className="py-2.5 font-extrabold text-muted">#{row.rank}</td>
                    <td className="py-2.5 font-bold">{row.user.name}</td>
                    <td className="py-2.5"><Badge tone="brand">{row.level ?? 'Pemula'}</Badge></td>
                    <td className="py-2.5 text-right font-extrabold">{row.total_xp} XP</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
