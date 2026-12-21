'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Input, PageHeader, Spinner, StatCard } from '@/components/ui';
import { useAuth } from '@/lib/auth-context';
import api from '@/lib/api';
import { apiError, listOf, objOf, useApi } from '@/lib/use-api';

interface ProgressItem {
  enrollment_id: number;
  classroom: { id: number; name: string; class_code: string; class_type: string; passing_score: number };
  status: string;
  total_materials: number;
  completed_materials: number;
  material_progress_pct: number;
}

interface GamificationData {
  total_xp: number;
  level: { id: number; name: string; min_xp: number } | null;
}

interface LeaderboardRow {
  rank: number;
  user: { id: number; name: string };
  total_xp: number;
  level: string | null;
}

interface RecommendationItem {
  classroom: { id: number; name: string };
  reason: string;
  suggested_materials: { id: number; title: string; content_type: string }[];
}

export default function SiswaDashboard() {
  const { user } = useAuth();
  const progressApi = useApi<unknown>('/progress/me');
  const gamifApi = useApi<{ data: GamificationData }>('/gamification/me');
  const lbApi = useApi<unknown>('/leaderboard?limit=5');
  const certsApi = useApi<unknown>('/certificates/me');
  const recsApi = useApi<unknown>('/ai/recommendations');

  const [classCode, setClassCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinErr, setJoinErr] = useState<string | null>(null);
  const [joinMsg, setJoinMsg] = useState<string | null>(null);

  const myProgress = listOf<ProgressItem>(progressApi.data);
  const gamif = objOf<GamificationData>(gamifApi.data);
  const leaderboard = listOf<LeaderboardRow>(lbApi.data);
  const myCerts = listOf<{ id: number; status: string; certificate_number: string | null; classroom?: { name: string } }>(certsApi.data);
  const recs = listOf<RecommendationItem>(recsApi.data);

  const avgProgress =
    myProgress.length > 0
      ? Math.round(myProgress.reduce((sum, p) => sum + p.material_progress_pct, 0) / myProgress.length)
      : 0;

  async function joinClass(e: React.FormEvent) {
    e.preventDefault();
    if (!classCode.trim()) return;
    setJoinErr(null);
    setJoinMsg(null);
    setJoining(true);
    try {
      const res = await api.post<{ message: string }>('/classrooms/join', {
        class_code: classCode.trim().toUpperCase(),
      });
      setClassCode('');
      setJoinMsg(res.data.message);
      await Promise.all([progressApi.reload(), recsApi.reload()]);
    } catch (err) {
      setJoinErr(apiError(err));
    } finally {
      setJoining(false);
    }
  }

  return (
    <>
      <PageHeader
        title={`Halo, ${user?.name ?? 'Siswa'}`}
        description="Pantau progres belajar, tanya AI Assistant, kumpulkan XP, dan raih sertifikat."
        action={
          <Link href="/dashboard/siswa/ai-assistant">
            <Button size="sm">Tanya AI Assistant →</Button>
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Kelas Diikuti" value={myProgress.length} tone="brand" />
        <StatCard label="Rata-rata Progres" value={`${avgProgress}%`} tone="info" />
        <StatCard label="Total XP" value={gamif?.total_xp ?? 0} tone="success" hint={gamif?.level?.name ?? 'Pemula'} />
        <StatCard label="Sertifikat Terbit" value={myCerts.filter((c) => c.status === 'issued').length} tone="warning" />
      </div>

      {/* Gabung kelas cepat */}
      <Card className="mt-6">
        <CardHeader title="Gabung Kelas Baru" subtitle="Masukkan kode kelas yang dibagikan oleh Guru." />
        <form onSubmit={joinClass} className="flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1">
            <Input
              label="Kode Kelas"
              value={classCode}
              onChange={(e) => setClassCode(e.target.value)}
              placeholder="Contoh: CLS-AB12CD"
            />
          </div>
          <Button type="submit" loading={joining}>Gabung Kelas</Button>
        </form>
        {joinErr && <div className="mt-3"><ErrorNote>{joinErr}</ErrorNote></div>}
        {joinMsg && <div className="mt-3 rounded-[14px] bg-mint-soft px-4 py-2.5 text-sm font-bold text-mint-dark">{joinMsg}</div>}
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Kelas Saya"
            action={<Link href="/dashboard/siswa/classrooms" className="text-sm font-extrabold text-brand hover:underline">Lihat semua →</Link>}
          />
          {progressApi.loading ? (
            <Spinner />
          ) : myProgress.length === 0 ? (
            <EmptyState title="Belum tergabung di kelas" description="Masukkan kode kelas di atas untuk mulai belajar." />
          ) : (
            <ul className="space-y-3">
              {myProgress.slice(0, 4).map((p) => (
                <li key={p.enrollment_id} className="rounded-[14px] border border-border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Link href={`/dashboard/siswa/classrooms/${p.classroom.id}`} className="font-extrabold hover:text-brand">
                      {p.classroom.name}
                    </Link>
                    <Badge tone={p.material_progress_pct >= 100 ? 'success' : 'info'}>{p.material_progress_pct}%</Badge>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-brand-soft">
                    <div className="h-full rounded-full bg-brand" style={{ width: `${p.material_progress_pct}%` }} />
                  </div>
                  <p className="mt-1 text-xs font-semibold text-muted">
                    {p.completed_materials}/{p.total_materials} materi selesai · Kode {p.classroom.class_code}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Leaderboard Global"
            action={<Link href="/dashboard/siswa/leaderboard" className="text-sm font-extrabold text-brand hover:underline">Selengkapnya →</Link>}
          />
          {lbApi.loading ? (
            <Spinner />
          ) : leaderboard.length === 0 ? (
            <EmptyState title="Belum ada data XP" />
          ) : (
            <ul className="space-y-2">
              {leaderboard.map((row) => (
                <li key={row.rank} className="flex items-center justify-between rounded-[14px] border border-border px-3 py-2 text-sm">
                  <span className="flex items-center gap-3">
                    <span className="w-6 font-extrabold text-muted">#{row.rank}</span>
                    <span className="font-bold">{row.user.name}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <Badge tone="brand">{row.level ?? 'Pemula'}</Badge>
                    <span className="font-extrabold">{row.total_xp} XP</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Rekomendasi Belajar AI */}
      <Card className="mt-6">
        <CardHeader
          title="Rekomendasi Langkah Belajar Berikutnya"
          action={<Link href="/dashboard/siswa/ai-assistant" className="text-sm font-extrabold text-brand hover:underline">Analisis Progres AI →</Link>}
        />
        {recsApi.loading ? (
          <Spinner />
        ) : recs.length === 0 ? (
          <p className="text-sm font-semibold text-muted">Semua materi kelas yang Anda ikuti sudah diselesaikan atau belum ada materi baru.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {recs.map((r) => (
              <div key={r.classroom.id} className="rounded-[14px] border border-border p-3 text-sm">
                <Link href={`/dashboard/siswa/classrooms/${r.classroom.id}`} className="font-extrabold text-brand hover:underline">
                  {r.classroom.name}
                </Link>
                <ul className="mt-2 space-y-1 text-xs font-semibold text-muted">
                  {r.suggested_materials.map((m) => (
                    <li key={m.id}>• {m.title} ({m.content_type})</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}
