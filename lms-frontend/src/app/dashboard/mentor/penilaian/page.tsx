'use client';

import { useState } from 'react';
import { Badge, Button, Card, EmptyState, ErrorNote, Input, PageHeader, Spinner, StatCard } from '@/components/ui';
import { Ic } from '@/components/icons';
import { apiError, listOf, tanggal, useApi } from '@/lib/use-api';
import api from '@/lib/api';

interface AssessmentRow {
  id: number;
  type: 'tugas' | 'ujian' | string;
  title: string;
  max_score: number;
  passing_score: number | null;
  xp_reward: number;
  due_at: string | null;
  module: { id: number; title: string } | null;
  submissions_count: number;
  pending_count: number;
  graded_count: number;
}

interface SubmissionRow {
  id: number;
  answer_text: string | null;
  file_url: string | null;
  submitted_at: string | null;
  score: number | null;
  feedback: string | null;
  user: { id: number; name: string; email: string } | null;
}

export default function MentorPenilaianPage() {
  const list = useApi<unknown>('/assessments');
  const [openId, setOpenId] = useState<number | null>(null);

  const rows = listOf<AssessmentRow>(list.data);

  const pendingTotal = rows.reduce((s, r) => s + (r.pending_count ?? 0), 0);
  const gradedTotal = rows.reduce((s, r) => s + (r.graded_count ?? 0), 0);

  return (
    <>
      <PageHeader
        title="Penilaian"
        description="Periksa jawaban siswa, beri nilai, dan tulis umpan balik."
      />

      {list.error && (
        <div className="mb-4">
          <ErrorNote>{list.error}</ErrorNote>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Tugas & Ujian" value={rows.length} icon={<Ic.clipboard className="h-6 w-6" />} />
        <StatCard label="Menunggu Dinilai" value={pendingTotal} tone="warning" icon={<Ic.sparkle className="h-6 w-6" />} />
        <StatCard label="Sudah Dinilai" value={gradedTotal} tone="success" icon={<Ic.check className="h-6 w-6" />} />
        <StatCard label="Total Pengumpulan" value={pendingTotal + gradedTotal} tone="info" icon={<Ic.users className="h-6 w-6" />} />
      </div>

      <div className="mt-6 space-y-3">
        {list.loading ? (
          <div className="flex justify-center py-10">
            <Spinner className="h-8 w-8 text-brand" />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            title="Belum ada tugas atau ujian"
            description="Tambahkan tugas/ujian pada modul kurikulum Anda terlebih dahulu."
          />
        ) : (
          rows.map((a) => (
            <Card key={a.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-lg font-extrabold">{a.title}</h3>
                    <Badge tone={a.type === 'ujian' ? 'danger' : 'brand'}>
                      {a.type === 'ujian' ? 'Ujian' : 'Tugas'}
                    </Badge>
                    {a.pending_count > 0 && <Badge tone="warning">{a.pending_count} menunggu</Badge>}
                  </div>
                  <p className="mt-1 text-sm font-semibold text-muted">
                    {a.module?.title ?? 'Tanpa modul'}
                    {a.due_at ? ` · Deadline ${tanggal(a.due_at)}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="neutral">
                    {a.graded_count}/{a.submissions_count} dinilai
                  </Badge>
                  <Button
                    size="sm"
                    variant={a.pending_count > 0 ? 'primary' : 'outline'}
                    onClick={() => setOpenId(openId === a.id ? null : a.id)}
                  >
                    {openId === a.id ? 'Tutup' : a.pending_count > 0 ? 'Nilai Sekarang' : 'Lihat Jawaban'}
                  </Button>
                </div>
              </div>

              {openId === a.id && <SubmissionPanel assessment={a} onGraded={list.reload} />}
            </Card>
          ))
        )}
      </div>
    </>
  );
}

function SubmissionPanel({ assessment, onGraded }: { assessment: AssessmentRow; onGraded: () => void }) {
  const subs = useApi<unknown>(`/assessments/${assessment.id}/submissions`);
  const maxScore = Math.round(Number(assessment.max_score) || 0);
  const [rows, setRows] = useState<SubmissionRow[] | null>(null);
  const [draft, setDraft] = useState<Record<number, { score: string; feedback: string }>>({});
  const [saving, setSaving] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const data = rows ?? listOf<SubmissionRow>(subs.data);

  async function save(s: SubmissionRow) {
    const d = draft[s.id] ?? { score: s.score != null ? String(s.score) : '', feedback: s.feedback ?? '' };
    setErr(null);
    setNotice(null);
    setSaving(s.id);
    try {
      await api.patch(`/submissions/${s.id}/grade`, {
        score: Number(d.score),
        feedback: d.feedback || null,
      });
      setNotice(`Nilai untuk ${s.user?.name ?? 'siswa'} tersimpan.`);
      const res = await api.get<unknown>(`/assessments/${assessment.id}/submissions`);
      setRows(listOf<SubmissionRow>(res.data));
      onGraded();
    } catch (e) {
      setErr(apiError(e));
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="mt-4 border-t border-border pt-4">
      {err && (
        <div className="mb-3">
          <ErrorNote>{err}</ErrorNote>
        </div>
      )}
      {notice && (
        <div className="mb-3 rounded-[14px] border-2 border-mint/30 bg-mint-soft px-4 py-3 text-sm font-bold text-mint-dark">
          {notice}
        </div>
      )}

      {subs.loading && rows === null ? (
        <div className="flex justify-center py-6">
          <Spinner className="h-6 w-6 text-brand" />
        </div>
      ) : data.length === 0 ? (
        <p className="rounded-[14px] border-2 border-dashed border-border px-4 py-4 text-sm font-semibold text-muted">
          Belum ada siswa yang mengumpulkan.
        </p>
      ) : (
        <ul className="space-y-3">
          {data.map((s) => {
            const d = draft[s.id] ?? { score: s.score != null ? String(s.score) : '', feedback: s.feedback ?? '' };
            return (
              <li key={s.id} className="rounded-[16px] border border-border p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-extrabold">{s.user?.name ?? 'Siswa'}</p>
                    <p className="text-xs font-semibold text-muted">
                      {s.user?.email} · dikumpulkan {tanggal(s.submitted_at)}
                    </p>
                  </div>
                  {s.score != null ? (
                    <Badge tone="success">
                      Nilai {Math.round(Number(s.score))} / {maxScore}
                    </Badge>
                  ) : (
                    <Badge tone="warning">Belum dinilai</Badge>
                  )}
                </div>

                {s.answer_text && (
                  <p className="mt-2 whitespace-pre-wrap rounded-[12px] bg-background px-3 py-2 text-sm font-semibold text-foreground/90">
                    {s.answer_text}
                  </p>
                )}
                {s.file_url && (
                  <a href={s.file_url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-extrabold text-brand hover:underline">
                    Lihat lampiran →
                  </a>
                )}

                <div className="mt-3 grid gap-3 sm:grid-cols-[120px_1fr_auto] sm:items-end">
                  <Input
                    label={`Nilai (0–${maxScore})`}
                    type="number"
                    min={0}
                    max={maxScore}
                    value={d.score}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, [s.id]: { ...d, score: e.target.value } }))
                    }
                  />
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-extrabold">Umpan balik</span>
                    <input
                      className="h-12 w-full rounded-[14px] border-2 border-border bg-background px-4 text-sm font-semibold outline-none transition placeholder:text-muted/70 focus:border-brand focus:bg-card focus:ring-4 focus:ring-brand-soft"
                      placeholder="Contoh: Analisis sudah tepat, perbaiki bagian kesimpulan."
                      value={d.feedback}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, [s.id]: { ...d, feedback: e.target.value } }))
                      }
                    />
                  </label>
                  <Button loading={saving === s.id} disabled={d.score === ''} onClick={() => save(s)}>
                    Simpan Nilai
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
