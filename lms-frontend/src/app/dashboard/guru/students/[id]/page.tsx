'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Input, PageHeader, Spinner } from '@/components/ui';
import { apiError, tanggal, useApi } from '@/lib/use-api';
import api, { downloadPrivateFile } from '@/lib/api';

/* ───────────────────────── Tipe data dari /teacher/students/{id}/detail ───────────────────────── */

interface StudentDetail {
  student: { id: number; name: string; email: string; is_active: boolean };
  classes: ClassDetail[];
}

interface ClassDetail {
  classroom: { id: number; name: string; class_code: string; passing_score: number };
  enrollment: { id: number; status: string; joined_at: string | null; completed_at: string | null };
  summary: {
    total_materials: number;
    completed_materials: number;
    material_progress_pct: number;
    total_assignments: number;
    submitted_assignments: number;
    total_exams: number;
    completed_exams: number;
    average_score: number | null;
    passing_score: number;
    pending_reviews: number;
  };
  materials: { id: number; title: string; completed: boolean }[];
  assignments: AssignmentItem[];
  exams: ExamItem[];
  certificate: { status: string; certificate_number: string | null } | null;
}

interface AssignmentItem {
  assignment_id: number;
  title: string;
  description: string | null;
  due_at: string | null;
  max_score: number;
  xp_reward: number;
  is_required: boolean;
  submission_id: number | null;
  status: string;
  submitted_at: string | null;
  submission_text: string | null;
  files: { id: number; file_name: string }[];
  score: number | null;
  grade_status: string | null;
  feedback: string | null;
  ai_suggested_score: number | null;
  ai_feedback: string | null;
}

interface ExamAnswerItem {
  id: number;
  question_id: number;
  question_text: string | null;
  question_type: string | null;
  question_score: number | null;
  has_image: boolean;
  rubric: string | null;
  selected_option_id: number | null;
  selected_option_text: string | null;
  answer_text: string | null;
  is_correct: boolean | null;
  score: number | null;
  feedback: string | null;
  ai_suggested_score: number | null;
  ai_feedback: string | null;
  grading_type: string | null;
  status: string | null;
}

interface ExamItem {
  exam_id: number;
  title: string;
  duration_minutes: number;
  duration_mode: string;
  max_score: number;
  passing_score: number;
  is_required: boolean;
  attempts_count: number;
  latest_attempt_id: number | null;
  latest_status: string | null;
  best_score: number | null;
  passed: boolean;
  latest_attempt: {
    id: number;
    status: string;
    total_score: number;
    started_at: string | null;
    submitted_at: string | null;
    answers: ExamAnswerItem[];
  } | null;
}

const ASSIGN_STATUS: Record<string, { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }> = {
  not_submitted: { label: 'Belum dikumpulkan', tone: 'danger' },
  submitted: { label: 'Menunggu penilaian', tone: 'warning' },
  late: { label: 'Terlambat', tone: 'warning' },
  graded: { label: 'Sudah dinilai', tone: 'success' },
};

export default function GuruStudentDetailPage() {
  const params = useParams<{ id: string }>();
  const studentId = Number(params.id);

  const detailApi = useApi<{ data: StudentDetail }>(`/teacher/students/${studentId}/detail`, [studentId]);
  const detail = detailApi.data?.data ?? null;

  const [classIdx, setClassIdx] = useState(0);
  const [tab, setTab] = useState<'overview' | 'materials' | 'assignments' | 'exams' | 'certificate'>('overview');

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cls: ClassDetail | null = detail?.classes?.[classIdx] ?? detail?.classes?.[0] ?? null;

  // State modal review tugas
  const [reviewAssignment, setReviewAssignment] = useState<AssignmentItem | null>(null);
  // State modal review ujian
  const [reviewExam, setReviewExam] = useState<ExamItem | null>(null);

  function reload() {
    return detailApi.reload();
  }

  /** Ambil ulang satu kartu ujian (attempt terbaru) langsung dari API agar modal selalu segar. */
  async function fetchExamItem(examId: number): Promise<ExamItem | null> {
    try {
      const res = await api.get<{ data: StudentDetail }>(`/teacher/students/${studentId}/detail`);
      const fresh = res.data.data;
      for (const c of fresh.classes) {
        const found = c.exams.find((e) => e.exam_id === examId);
        if (found) return found;
      }
      return null;
    } catch {
      return null;
    }
  }

  if (detailApi.loading) {
    return (
      <div className="flex justify-center py-12"><Spinner className="h-8 w-8 text-brand" /></div>
    );
  }

  if (!detail || !cls) {
    return (
      <>
        <PageHeader title="Detail Siswa" />
        <ErrorNote>{detailApi.error ?? 'Detail siswa tidak dapat dimuat.'}</ErrorNote>
      </>
    );
  }

  const s = cls.summary;

  return (
    <>
      <PageHeader
        title={detail.student.name}
        description={detail.student.email}
        action={
          <Link href="/dashboard/guru/students">
            <Button size="sm" variant="outline">← Kembali ke Daftar Siswa</Button>
          </Link>
        }
      />

      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      {notice && (
        <div className="mb-4 rounded-[14px] bg-mint-soft px-4 py-3 text-sm font-bold text-mint-dark">
          {notice}
        </div>
      )}

      {/* Pilih kelas (bila siswa di >1 kelas) */}
      {detail.classes.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {detail.classes.map((c, i) => (
            <button
              key={c.classroom.id}
              type="button"
              onClick={() => {
                setClassIdx(i);
                setTab('overview');
              }}
              className={`rounded-[12px] px-4 py-2 text-sm font-extrabold transition ${
                i === classIdx
                  ? 'bg-brand text-brand-fg shadow-[0_3px_0_var(--brand-dark)]'
                  : 'border border-border bg-card text-muted hover:bg-brand-soft hover:text-brand-dark'
              }`}
            >
              {c.classroom.name}
            </button>
          ))}
        </div>
      )}

      {/* Ringkasan kelas */}
      <Card className="mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="brand">{cls.classroom.class_code}</Badge>
          <Badge tone="info">Passing {cls.classroom.passing_score}%</Badge>
          {!detail.student.is_active && <Badge tone="danger">Nonaktif</Badge>}
          <Badge tone={cls.enrollment.status === 'completed' ? 'success' : 'neutral'}>
            {cls.enrollment.status === 'completed' ? 'Selesai' : 'Aktif'}
          </Badge>
          {s.pending_reviews > 0 && <Badge tone="warning">{s.pending_reviews} menunggu penilaian</Badge>}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-background p-3">
            <p className="text-xs font-bold text-muted">Progres Materi</p>
            <p className="font-display text-xl font-extrabold">{s.material_progress_pct}%</p>
            <div className="mt-1 h-2 w-full rounded-full bg-border">
              <div className="h-full rounded-full bg-brand" style={{ width: `${s.material_progress_pct}%` }} />
            </div>
            <p className="mt-1 text-xs font-semibold text-muted">
              {s.completed_materials}/{s.total_materials} materi
            </p>
          </div>
          <div className="rounded-xl bg-background p-3">
            <p className="text-xs font-bold text-muted">Tugas Dikumpulkan</p>
            <p className="font-display text-xl font-extrabold">{s.submitted_assignments}/{s.total_assignments}</p>
          </div>
          <div className="rounded-xl bg-background p-3">
            <p className="text-xs font-bold text-muted">Ujian Dikerjakan</p>
            <p className="font-display text-xl font-extrabold">{s.completed_exams}/{s.total_exams}</p>
          </div>
          <div className="rounded-xl bg-background p-3">
            <p className="text-xs font-bold text-muted">Rata-rata Nilai</p>
            <p className="font-display text-xl font-extrabold">{s.average_score !== null ? s.average_score : '-'}</p>
            <p className="text-xs font-semibold text-muted">Passing {s.passing_score}%</p>
          </div>
        </div>
      </Card>

      {/* Tab */}
      <div className="mb-5 flex flex-wrap gap-2 border-b border-border pb-3">
        {([
          ['overview', 'Ringkasan'],
          ['materials', 'Materi'],
          ['assignments', 'Tugas'],
          ['exams', 'Ujian'],
          ['certificate', 'Sertifikat'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-[12px] px-4 py-2 text-sm font-extrabold transition ${
              tab === id
                ? 'bg-brand text-brand-fg shadow-[0_3px_0_var(--brand-dark)]'
                : 'border border-border bg-card text-muted hover:bg-brand-soft hover:text-brand-dark'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <Card>
          <CardHeader title="Ringkasan Belajar" />
          <ul className="space-y-2 text-sm font-semibold">
            <li>Kelas: <b>{cls.classroom.name}</b> ({cls.classroom.class_code})</li>
            <li>Bergabung: <b>{tanggal(cls.enrollment.joined_at)}</b></li>
            <li>Status: <b>{cls.enrollment.status}</b></li>
            <li>Materi selesai: <b>{s.completed_materials}/{s.total_materials}</b></li>
            <li>Tugas dikumpulkan: <b>{s.submitted_assignments}/{s.total_assignments}</b></li>
            <li>Ujian dikerjakan: <b>{s.completed_exams}/{s.total_exams}</b></li>
            <li>Rata-rata nilai: <b>{s.average_score !== null ? s.average_score : '-'}</b></li>
            <li>Menunggu penilaian: <b>{s.pending_reviews}</b></li>
          </ul>
        </Card>
      )}

      {tab === 'materials' && (
        <Card>
          <CardHeader title="Progres Materi" subtitle={`${s.completed_materials}/${s.total_materials} materi selesai`} />
          {cls.materials.length === 0 ? (
            <EmptyState title="Belum ada materi" />
          ) : (
            <div className="space-y-2">
              {cls.materials.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-[14px] border border-border px-4 py-2.5 text-sm"
                >
                  <span className="font-bold">{m.title}</span>
                  <Badge tone={m.completed ? 'success' : 'neutral'}>
                    {m.completed ? '✓ Selesai' : '○ Belum selesai'}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === 'assignments' && (
        <Card>
          <CardHeader title="Tugas" subtitle="Klik Review untuk menilai pengumpulan siswa." />
          {cls.assignments.length === 0 ? (
            <EmptyState title="Belum ada tugas" />
          ) : (
            <div className="space-y-2">
              {cls.assignments.map((a) => {
                const st = ASSIGN_STATUS[a.status] ?? ASSIGN_STATUS.not_submitted;
                const canReview = !!a.submission_id;
                return (
                  <div
                    key={a.assignment_id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-border px-4 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-extrabold">{a.title}</p>
                      <p className="text-xs text-muted">
                        {a.submitted_at ? `Dikumpulkan ${tanggal(a.submitted_at)}` : 'Belum dikumpulkan'}
                        {a.due_at ? ` · Tenggat ${tanggal(a.due_at)}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={st.tone}>{st.label}</Badge>
                      {a.score !== null && <Badge tone="success">{a.score}/{a.max_score}</Badge>}
                      {canReview ? (
                        <Button size="sm" variant={a.score === null ? 'primary' : 'outline'} onClick={() => setReviewAssignment(a)}>
                          {a.score === null ? 'Review' : 'Lihat'}
                        </Button>
                      ) : (
                        <span className="text-xs font-semibold text-muted">—</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {tab === 'exams' && (
        <Card>
          <CardHeader title="Ujian" subtitle="Klik Review untuk melihat jawaban & menilai esai." />
          {cls.exams.length === 0 ? (
            <EmptyState title="Belum ada ujian" />
          ) : (
            <div className="space-y-2">
              {cls.exams.map((e) => (
                <div
                  key={e.exam_id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-border px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-extrabold">{e.title}</p>
                    <p className="text-xs text-muted">{e.attempts_count} percobaan</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {e.best_score !== null && (
                      <Badge tone={e.passed ? 'success' : 'warning'}>
                        Nilai terbaik: {e.best_score}/{e.max_score}
                      </Badge>
                    )}
                    {e.latest_status && (
                      <Badge tone={e.latest_status === 'graded' ? 'success' : 'warning'}>
                        {e.latest_status}
                      </Badge>
                    )}
                    {e.latest_attempt && (
                      <Button
                        size="sm"
                        variant={e.latest_status === 'pending_review' ? 'primary' : 'outline'}
                        onClick={() => setReviewExam(e)}
                      >
                        {e.latest_status === 'pending_review' ? 'Review' : 'Lihat'}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === 'certificate' && (
        <Card>
          <CardHeader title="Sertifikat" />
          {cls.certificate ? (
            <div className="space-y-2 text-sm font-semibold">
              <p>Status: <Badge tone="brand">{cls.certificate.status}</Badge></p>
              {cls.certificate.certificate_number && (
                <p>Nomor: <b>{cls.certificate.certificate_number}</b></p>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted">Belum ada sertifikat untuk siswa ini di kelas ini.</p>
          )}
        </Card>
      )}

      {/* Modal review tugas */}
      {reviewAssignment && (
        <AssignmentReviewModal
          assignment={reviewAssignment}
          onClose={() => setReviewAssignment(null)}
          onError={setError}
          onSuccess={async (msg) => {
            setNotice(msg);
            setError(null);
            setReviewAssignment(null);
            await reload();
          }}
        />
      )}

      {/* Modal review ujian */}
      {reviewExam && (
        <ExamReviewModal
          exam={reviewExam}
          onClose={() => setReviewExam(null)}
          onError={setError}
          onSuccess={async (msg) => {
            setNotice(msg);
            setError(null);
          }}
          reloadExam={async () => {
            await reload();
            const fresh = await fetchExamItem(reviewExam.exam_id);
            return fresh;
          }}
        />
      )}
    </>
  );
}

/* ───────────────────────── Modal Review Tugas ───────────────────────── */

function AssignmentReviewModal({
  assignment,
  onClose,
  onError,
  onSuccess,
}: {
  assignment: AssignmentItem;
  onClose: () => void;
  onError: (s: string | null) => void;
  onSuccess: (msg: string) => Promise<void>;
}) {
  const [score, setScore] = useState<string>(String(assignment.score ?? assignment.ai_suggested_score ?? ''));
  const [feedback, setFeedback] = useState<string>(assignment.feedback ?? assignment.ai_feedback ?? '');
  const [aiBusy, setAiBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  async function triggerAi() {
    if (!assignment.submission_id) return;
    setAiBusy(true);
    onError(null);
    try {
      const res = await api.post<{ data: { ai_suggested_score?: number | null; ai_feedback?: string | null } }>(
        `/submissions/${assignment.submission_id}/ai-grade-draft`,
      );
      const g = res.data.data;
      setScore(String(g.ai_suggested_score ?? ''));
      setFeedback(g.ai_feedback ?? '');
    } catch (err) {
      onError(apiError(err));
    } finally {
      setAiBusy(false);
    }
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    if (!assignment.submission_id || score === '') return;
    setSaving(true);
    onError(null);
    try {
      await api.patch(`/submissions/${assignment.submission_id}/grade`, {
        score: Number(score),
        feedback: feedback || null,
        grading_type: 'ai_assisted',
      });
      await onSuccess('Nilai tugas berhasil dikonfirmasi dan dipublikasikan.');
    } catch (err) {
      onError(apiError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4">
      <div className="my-8 w-full max-w-2xl rounded-[22px] border border-border bg-card p-5 shadow-xl">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-extrabold">Review Tugas</h3>
            <p className="text-xs font-semibold text-muted">{assignment.title}</p>
          </div>
          <button type="button" onClick={onClose} className="text-lg font-black text-muted" aria-label="Tutup">×</button>
        </div>

        <div className="space-y-1 text-sm font-semibold">
          <p>Dikumpulkan: <b>{tanggal(assignment.submitted_at)}</b></p>
          {assignment.description && (
            <p className="text-xs text-muted">Instruksi: {assignment.description}</p>
          )}
        </div>

        {assignment.submission_text && (
          <div className="mt-3 rounded-xl bg-background p-3 text-sm">
            <p className="mb-1 text-xs font-extrabold uppercase tracking-wide text-muted">Jawaban Siswa</p>
            <p className="whitespace-pre-wrap">{assignment.submission_text}</p>
          </div>
        )}

        {assignment.files && assignment.files.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {assignment.files.map((f) => (
              <Button
                key={f.id}
                size="sm"
                variant="outline"
                onClick={() => downloadPrivateFile(`/files/submissions/${f.id}/download`, f.file_name)}
              >
                📄 {f.file_name}
              </Button>
            ))}
          </div>
        )}

        <form onSubmit={confirm} className="mt-4 space-y-3 border-t border-border pt-4">
          <div className="flex flex-wrap items-end gap-2">
            <Button type="button" size="sm" variant="outline" loading={aiBusy} onClick={triggerAi}>
              ✨ Saran Nilai AI
            </Button>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <Input
              label={`Nilai (maks ${assignment.max_score})`}
              type="number"
              min={0}
              max={assignment.max_score}
              value={score}
              onChange={(e) => setScore(e.target.value)}
              className="w-32"
            />
            <div className="min-w-48 flex-1">
              <Input
                label="Feedback Guru"
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="outline" onClick={onClose}>Batal</Button>
            <Button type="submit" size="sm" variant="success" loading={saving}>Konfirmasi Nilai</Button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ───────────────────────── Modal Review Ujian ───────────────────────── */

function ExamReviewModal({
  exam: examInitial,
  onClose,
  onError,
  onSuccess,
  reloadExam,
}: {
  exam: ExamItem;
  onClose: () => void;
  onError: (s: string | null) => void;
  onSuccess: (msg: string) => Promise<void>;
  /** Ambil ulang data ujian siswa ini dari server (untuk sinkronisasi setelah menilai). */
  reloadExam: () => Promise<ExamItem | null>;
}) {
  const [exam, setExam] = useState<ExamItem>(examInitial);
  const attempt = exam.latest_attempt;

  if (!attempt) {
    return (
      <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4">
        <div className="my-8 w-full max-w-2xl rounded-[22px] border border-border bg-card p-5">
          <p className="text-sm font-semibold text-muted">Belum ada jawaban untuk ujian ini.</p>
          <div className="mt-3 flex justify-end">
            <Button size="sm" variant="outline" onClick={onClose}>Tutup</Button>
          </div>
        </div>
      </div>
    );
  }

  const essayAnswers = attempt.answers.filter((a) => a.question_type === 'essay');
  const pendingEssays = essayAnswers.filter((a) => a.status !== 'published');

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4">
      <div className="my-8 w-full max-w-3xl rounded-[22px] border border-border bg-card p-5 shadow-xl">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-extrabold">Review Ujian — {exam.title}</h3>
            <p className="text-xs font-semibold text-muted">
              Total: {attempt.total_score}/{exam.max_score} · {pendingEssays.length} esai menunggu
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-lg font-black text-muted" aria-label="Tutup">×</button>
        </div>

        <div className="space-y-3">
          {attempt.answers.map((ans, idx) => (
            <div key={ans.id} className="rounded-[14px] border border-border p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <p className="font-extrabold">Soal {idx + 1} · {ans.question_type === 'essay' ? 'Esai' : 'Pilihan Ganda'}</p>
                <Badge tone="info">{ans.question_score} poin</Badge>
              </div>
              <p className="mt-1 font-semibold">{ans.question_text}</p>

              {ans.question_type === 'essay' ? (
                <EssayReviewBlock
                  answer={ans}
                  onError={onError}
                  onSuccess={onSuccess}
                  isLastPending={pendingEssays.length === 1 && ans.status !== 'published'}
                  onAfterConfirm={async () => {
                    const fresh = await reloadExam();
                    if (fresh) setExam(fresh);
                    // Tutup panel setelah tidak ada esai yang menunggu koreksi.
                    const freshPending = (fresh?.latest_attempt?.answers ?? []).filter(
                      (a) => a.question_type === 'essay' && a.status !== 'published',
                    );
                    if (fresh && freshPending.length === 0) {
                      onClose();
                    }
                  }}
                />
              ) : (
                <div className="mt-2 space-y-1 text-xs font-semibold">
                  <p>
                    Jawaban siswa: <b>{ans.selected_option_text ?? '-'}</b>
                    {ans.is_correct ? ' ✅ Benar' : ' ❌ Salah'}
                  </p>
                  <p>Skor: <b>{ans.score ?? 0}/{ans.question_score}</b></p>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="mt-4 flex justify-end">
          <Button size="sm" variant="outline" onClick={onClose}>Tutup</Button>
        </div>
      </div>
    </div>
  );
}

function EssayReviewBlock({
  answer,
  onError,
  onSuccess,
  onAfterConfirm,
  isLastPending,
}: {
  answer: ExamAnswerItem;
  onError: (s: string | null) => void;
  onSuccess: (msg: string) => Promise<void>;
  onAfterConfirm: () => Promise<void>;
  isLastPending: boolean;
}) {
  const [score, setScore] = useState<string>(String(answer.score ?? answer.ai_suggested_score ?? ''));
  const [feedback, setFeedback] = useState<string>(answer.feedback ?? answer.ai_feedback ?? '');
  const [aiBusy, setAiBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  const published = answer.status === 'published';

  async function triggerAi() {
    setAiBusy(true);
    onError(null);
    try {
      const res = await api.post<{ data: { ai_suggested_score?: number | null; ai_feedback?: string | null } }>(
        `/exam-answers/${answer.id}/ai-grade-draft`,
      );
      const a = res.data.data;
      setScore(String(a.ai_suggested_score ?? ''));
      setFeedback(a.ai_feedback ?? '');
    } catch (err) {
      onError(apiError(err));
    } finally {
      setAiBusy(false);
    }
  }

  async function confirm() {
    if (score === '') return;
    setSaving(true);
    onError(null);
    try {
      await api.patch(`/exam-answers/${answer.id}/grade`, {
        score: Number(score),
        feedback: feedback || null,
        grading_type: 'ai_assisted',
      });
      await onSuccess(
        isLastPending
          ? 'Nilai esai terakhir dikonfirmasi — panel review ditutup.'
          : 'Nilai esai berhasil dikonfirmasi.',
      );
      await onAfterConfirm();
    } catch (err) {
      onError(apiError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-2 space-y-2">
      {answer.rubric && (
        <p className="rounded-lg bg-sun-soft px-2 py-1 text-xs font-semibold text-[#8a6200]">
          Rubrik: {answer.rubric}
        </p>
      )}
      <div className="rounded-lg bg-background p-2 text-sm">
        <p className="text-xs font-extrabold uppercase tracking-wide text-muted">Jawaban Siswa</p>
        <p className="whitespace-pre-wrap">{answer.answer_text ?? '-'}</p>
      </div>

      {published ? (
        <p className="text-xs font-bold text-mint-dark">Sudah dinilai: {answer.score}/{answer.question_score}</p>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <Button type="button" size="sm" variant="outline" loading={aiBusy} onClick={triggerAi}>
            ✨ Saran AI
          </Button>
          <Input
            label={`Skor (maks ${answer.question_score})`}
            type="number"
            min={0}
            max={answer.question_score ?? undefined}
            value={score}
            onChange={(e) => setScore(e.target.value)}
            className="w-28"
          />
          <div className="min-w-40 flex-1">
            <Input label="Feedback" value={feedback} onChange={(e) => setFeedback(e.target.value)} />
          </div>
          <Button type="button" size="sm" variant="success" loading={saving} onClick={confirm}>
            Konfirmasi
          </Button>
        </div>
      )}
    </div>
  );
}
