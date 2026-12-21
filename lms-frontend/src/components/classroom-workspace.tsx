'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import api, { downloadPrivateFile } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { primaryRole } from '@/lib/roles';
import { apiError, listOf, objOf, tanggal, useApi } from '@/lib/use-api';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorNote,
  Input,
  PageHeader,
  Spinner,
} from '@/components/ui';
import { AiChatPanel } from '@/components/ai-chat-panel';

type Tab = 'materials' | 'assignments' | 'exams' | 'discussions' | 'schedules' | 'members' | 'ai';

interface Classroom {
  id: number;
  name: string;
  description: string | null;
  class_code: string;
  class_type: 'regular' | 'self_paced';
  status: string;
  passing_score: number;
  teachers?: { id: number; name: string; email: string }[];
  active_students_count?: number;
  published_materials_count?: number;
}

interface Attachment {
  id: number;
  file_name: string;
  mime_type: string;
  file_size: number;
}

interface Material {
  id: number;
  title: string;
  description: string | null;
  content_type: 'document' | 'video' | 'link' | 'text';
  content_body: string | null;
  content_url: string | null;
  xp_reward: number;
  is_published: boolean;
  attachments?: Attachment[];
  my_progress?: { status: string; completed_at: string | null } | null;
}

interface Grade {
  id: number;
  score: number | null;
  feedback: string | null;
  ai_suggested_score?: number | null;
  ai_feedback?: string | null;
  status: string;
  grading_type: string;
}

interface Submission {
  id: number;
  student_id: number;
  student?: { id: number; name: string; email: string };
  submission_text: string | null;
  submitted_at: string;
  status: string;
  files?: Attachment[];
  grade?: Grade | null;
}

interface Assignment {
  id: number;
  title: string;
  description: string | null;
  due_at: string | null;
  max_score: number;
  xp_reward: number;
  is_required: boolean;
  status: string;
  my_submission?: Submission | null;
}

interface ExamOption {
  id: number;
  option_text: string;
}

interface ExamQuestion {
  id: number;
  question_text: string;
  question_type: 'multiple_choice' | 'essay';
  score: number;
  options?: ExamOption[];
}

interface ExamAnswer {
  id: number;
  question_id: number;
  selected_option_id: number | null;
  answer_text: string | null;
  score: number | null;
  feedback: string | null;
  ai_suggested_score?: number | null;
  ai_feedback?: string | null;
  status: string;
  question?: ExamQuestion;
}

interface ExamAttempt {
  id: number;
  student?: { id: number; name: string; email: string };
  started_at: string;
  expires_at: string;
  submitted_at: string | null;
  total_score: number;
  status: 'in_progress' | 'pending_review' | 'graded';
  answers?: ExamAnswer[];
}

interface Exam {
  id: number;
  title: string;
  description: string | null;
  duration_minutes: number;
  max_attempts: number;
  max_score: number;
  xp_reward: number;
  status: string;
  questions_count?: number;
  my_attempts?: ExamAttempt[];
}

interface DiscussionComment {
  id: number;
  content: string;
  created_at: string;
  user?: { id: number; name: string };
  replies?: DiscussionComment[];
}

interface Discussion {
  id: number;
  title: string;
  content: string;
  is_pinned: boolean;
  comments_count?: number;
  created_at: string;
  user?: { id: number; name: string };
  root_comments?: DiscussionComment[];
}

interface ScheduleItem {
  id: number;
  title: string;
  description: string | null;
  start_at: string;
  end_at: string;
  meeting_provider: string;
  meeting_url: string | null;
}

export function ClassroomWorkspace({
  classroomId,
  backHref,
}: {
  classroomId: number;
  backHref: string;
}) {
  const { roles } = useAuth();
  const role = primaryRole(roles);
  const canManage = role === 'admin' || role === 'guru';

  const [tab, setTab] = useState<Tab>('materials');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const classroomApi = useApi<unknown>(`/classrooms/${classroomId}`, [classroomId]);
  const classroom = objOf<Classroom>(classroomApi.data);

  if (classroomApi.loading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="h-8 w-8 text-brand" />
      </div>
    );
  }

  if (!classroom) {
    return (
      <div className="space-y-4">
        <ErrorNote>{classroomApi.error ?? 'Kelas tidak ditemukan atau akses ditolak.'}</ErrorNote>
        <Link href={backHref}>
          <Button variant="outline">← Kembali</Button>
        </Link>
      </div>
    );
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'materials', label: 'Materi' },
    { id: 'assignments', label: 'Tugas' },
    { id: 'exams', label: 'Ujian' },
    { id: 'discussions', label: 'Diskusi' },
    { id: 'schedules', label: 'Jadwal' },
    { id: 'members', label: canManage ? 'Siswa & AI Insights' : 'Sertifikat' },
    { id: 'ai', label: 'Tanya AI Kelas' },
  ];

  return (
    <>
      <PageHeader
        title={classroom.name}
        description={classroom.description ?? 'Ruang belajar kolaboratif & AI Learning Assistant.'}
        action={
          <Link href={backHref}>
            <Button variant="outline" size="sm">← Kembali ke Daftar Kelas</Button>
          </Link>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Badge tone="brand">Kode: {classroom.class_code}</Badge>
        <Badge tone="info">{classroom.class_type === 'regular' ? 'Kelas Reguler' : 'Self-Paced'}</Badge>
        <Badge tone="success">Passing Score: {classroom.passing_score}%</Badge>
        {classroom.teachers && classroom.teachers.length > 0 && (
          <Badge tone="neutral">
            Guru: {classroom.teachers.map((t) => t.name).join(', ')}
          </Badge>
        )}
      </div>

      {/* Tab Navigation */}
      <div className="mb-6 flex flex-wrap gap-2 border-b border-border pb-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setNotice(null);
              setError(null);
            }}
            className={`rounded-[12px] px-4 py-2 text-sm font-extrabold transition ${
              tab === t.id
                ? 'bg-brand text-brand-fg shadow-[0_3px_0_var(--brand-dark)]'
                : 'border border-border bg-card text-muted hover:bg-brand-soft hover:text-brand-dark'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      {notice && (
        <div className="mb-4 rounded-[14px] bg-mint-soft px-4 py-3 text-sm font-bold text-mint-dark">
          {notice}
        </div>
      )}

      {tab === 'materials' && (
        <MaterialsTab classroomId={classroomId} canManage={canManage} onNotice={setNotice} onError={setError} />
      )}
      {tab === 'assignments' && (
        <AssignmentsTab classroomId={classroomId} canManage={canManage} onNotice={setNotice} onError={setError} />
      )}
      {tab === 'exams' && (
        <ExamsTab classroomId={classroomId} canManage={canManage} onNotice={setNotice} onError={setError} />
      )}
      {tab === 'discussions' && (
        <DiscussionsTab classroomId={classroomId} onNotice={setNotice} onError={setError} />
      )}
      {tab === 'schedules' && (
        <SchedulesTab classroomId={classroomId} canManage={canManage} onNotice={setNotice} onError={setError} />
      )}
      {tab === 'members' && (
        canManage ? (
          <TeacherInsightsTab classroom={classroom} role={role} onNotice={setNotice} onError={setError} onRefreshClass={classroomApi.reload} />
        ) : (
          <StudentCertificateTab classroomId={classroomId} onNotice={setNotice} onError={setError} />
        )
      )}
      {tab === 'ai' && <AiChatPanel classroomId={classroomId} classroomName={classroom.name} />}
    </>
  );
}

/* ───────────────────────── 1. MATERI ───────────────────────── */
function MaterialsTab({
  classroomId,
  canManage,
  onNotice,
  onError,
}: {
  classroomId: number;
  canManage: boolean;
  onNotice: (s: string | null) => void;
  onError: (s: string | null) => void;
}) {
  const matsApi = useApi<unknown>(`/classrooms/${classroomId}/materials`, [classroomId]);
  const materials = listOf<Material>(matsApi.data);

  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [contentType, setContentType] = useState<'text' | 'document' | 'video' | 'link'>('text');
  const [contentBody, setContentBody] = useState('');
  const [contentUrl, setContentUrl] = useState('');
  const [xpReward, setXpReward] = useState(15);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  async function createMaterial(e: React.FormEvent) {
    e.preventDefault();
    onError(null);
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('title', title);
      fd.append('content_type', contentType);
      if (contentBody) fd.append('content_body', contentBody);
      if (contentUrl) fd.append('content_url', contentUrl);
      fd.append('xp_reward', String(xpReward));
      fd.append('is_published', '1');
      if (file) fd.append('files[]', file);

      await api.post(`/classrooms/${classroomId}/materials`, fd);
      setTitle('');
      setContentBody('');
      setContentUrl('');
      setFile(null);
      setShowForm(false);
      onNotice('Materi ditambahkan & diindeks ke knowledge base AI.');
      await matsApi.reload();
    } catch (err) {
      onError(apiError(err));
    } finally {
      setSaving(false);
    }
  }

  async function completeMaterial(id: number) {
    onError(null);
    try {
      const res = await api.post<{ data?: { user_level?: { total_xp?: number } } }>(`/materials/${id}/complete`);
      const xp = res.data?.data?.user_level?.total_xp;
      onNotice(xp ? `Materi ditandai selesai! Total XP kamu: ${xp}` : 'Materi ditandai selesai!');
      await matsApi.reload();
    } catch (err) {
      onError(apiError(err));
    }
  }

  async function deleteMaterial(id: number) {
    if (!confirm('Hapus materi ini?')) return;
    try {
      await api.delete(`/materials/${id}`);
      await matsApi.reload();
    } catch (err) {
      onError(apiError(err));
    }
  }

  return (
    <div className="space-y-4">
      {canManage && (
        <div className="flex justify-end">
          <Button size="sm" onClick={() => setShowForm((v) => !v)}>
            {showForm ? 'Tutup Form' : '+ Tambah Materi'}
          </Button>
        </div>
      )}

      {canManage && showForm && (
        <Card>
          <CardHeader title="Buat Materi Baru" subtitle="Materi teks dan lampiran PDF/TXT/MD/DOCX otomatis diindeks untuk AI." />
          <form onSubmit={createMaterial} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Input label="Judul Materi" required value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <label className="block">
                <span className="mb-1.5 block text-sm font-extrabold">Tipe Konten</span>
                <select
                  value={contentType}
                  onChange={(e) => setContentType(e.target.value as 'text' | 'document' | 'video' | 'link')}
                  className="h-12 w-full rounded-[14px] border-2 border-border bg-background px-3 text-sm font-semibold"
                >
                  <option value="text">Teks / Artikel</option>
                  <option value="document">Dokumen / File</option>
                  <option value="video">Video</option>
                  <option value="link">Tautan Eksternal</option>
                </select>
              </label>
            </div>

            <label className="block">
              <span className="mb-1.5 block text-sm font-extrabold">Isi Materi / Ringkasan</span>
              <textarea
                rows={4}
                value={contentBody}
                onChange={(e) => setContentBody(e.target.value)}
                className="w-full rounded-[14px] border-2 border-border bg-background p-3 text-sm font-semibold"
                placeholder="Tulis penjelasan materi di sini..."
              />
            </label>

            {(contentType === 'video' || contentType === 'link') && (
              <Input label="URL Video / Tautan" type="url" value={contentUrl} onChange={(e) => setContentUrl(e.target.value)} />
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="XP Reward" type="number" min={0} value={xpReward} onChange={(e) => setXpReward(Number(e.target.value))} />
              <label className="block">
                <span className="mb-1.5 block text-sm font-extrabold">Lampiran File (Opsional)</span>
                <input
                  type="file"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="block w-full text-sm font-semibold file:mr-3 file:rounded-xl file:border-0 file:bg-brand-soft file:px-3 file:py-2 file:font-extrabold file:text-brand-dark"
                />
              </label>
            </div>

            <Button type="submit" loading={saving}>Simpan &amp; Publikasikan</Button>
          </form>
        </Card>
      )}

      {matsApi.loading ? (
        <div className="flex justify-center py-8"><Spinner /></div>
      ) : materials.length === 0 ? (
        <EmptyState title="Belum ada materi" description="Materi pembelajaran untuk kelas ini akan muncul di sini." />
      ) : (
        <div className="space-y-3">
          {materials.map((m) => (
            <Card key={m.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-lg font-extrabold">{m.title}</h3>
                    <Badge tone="brand">{m.content_type}</Badge>
                    <Badge tone="warning">+{m.xp_reward} XP</Badge>
                    {m.my_progress?.status === 'completed' && <Badge tone="success">Selesai</Badge>}
                  </div>
                  {m.content_body && (
                    <p className="mt-2 whitespace-pre-wrap text-sm font-semibold text-muted">{m.content_body}</p>
                  )}
                  {m.content_url && (
                    <a
                      href={m.content_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-block text-sm font-extrabold text-brand hover:underline"
                    >
                      Buka Tautan Materi →
                    </a>
                  )}
                  {m.attachments && m.attachments.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {m.attachments.map((att) => (
                        <Button
                          key={att.id}
                          size="sm"
                          variant="outline"
                          onClick={() => downloadPrivateFile(`/files/materials/${att.id}/download`, att.file_name)}
                        >
                          Unduh: {att.file_name}
                        </Button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 gap-2">
                  {!canManage && m.my_progress?.status !== 'completed' && (
                    <Button size="sm" variant="success" onClick={() => completeMaterial(m.id)}>
                      Tandai Selesai
                    </Button>
                  )}
                  {canManage && (
                    <Button size="sm" variant="danger" onClick={() => deleteMaterial(m.id)}>
                      Hapus
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── 2. TUGAS ───────────────────────── */
function AssignmentsTab({
  classroomId,
  canManage,
  onNotice,
  onError,
}: {
  classroomId: number;
  canManage: boolean;
  onNotice: (s: string | null) => void;
  onError: (s: string | null) => void;
}) {
  const assignApi = useApi<unknown>(`/classrooms/${classroomId}/assignments`, [classroomId]);
  const assignments = listOf<Assignment>(assignApi.data);

  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [maxScore, setMaxScore] = useState(100);
  const [xpReward, setXpReward] = useState(25);
  const [saving, setSaving] = useState(false);

  const [submitTarget, setSubmitTarget] = useState<number | null>(null);
  const [subText, setSubText] = useState('');
  const [subFile, setSubFile] = useState<File | null>(null);

  const [reviewAssignmentId, setReviewAssignmentId] = useState<number | null>(null);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [gradeInputs, setGradeInputs] = useState<Record<number, { score: string; feedback: string }>>({});
  const [aiBusyId, setAiBusyId] = useState<number | null>(null);

  async function createAssignment(e: React.FormEvent) {
    e.preventDefault();
    onError(null);
    setSaving(true);
    try {
      await api.post(`/classrooms/${classroomId}/assignments`, {
        title,
        description,
        max_score: maxScore,
        xp_reward: xpReward,
      });
      setTitle('');
      setDescription('');
      setShowCreate(false);
      onNotice('Tugas berhasil dibuat.');
      await assignApi.reload();
    } catch (err) {
      onError(apiError(err));
    } finally {
      setSaving(false);
    }
  }

  async function submitAssignment(e: React.FormEvent, assignmentId: number) {
    e.preventDefault();
    onError(null);
    setSaving(true);
    try {
      const fd = new FormData();
      if (subText) fd.append('submission_text', subText);
      if (subFile) fd.append('files[]', subFile);
      await api.post(`/assignments/${assignmentId}/submissions`, fd);
      setSubmitTarget(null);
      setSubText('');
      setSubFile(null);
      onNotice('Jawaban tugas berhasil dikumpulkan.');
      await assignApi.reload();
    } catch (err) {
      onError(apiError(err));
    } finally {
      setSaving(false);
    }
  }

  async function loadSubmissions(assignmentId: number) {
    setReviewAssignmentId(assignmentId);
    setLoadingSubs(true);
    try {
      const res = await api.get(`/assignments/${assignmentId}/submissions`);
      const rows = listOf<Submission>(res.data);
      setSubmissions(rows);
      const init: Record<number, { score: string; feedback: string }> = {};
      rows.forEach((s) => {
        init[s.id] = {
          score: String(s.grade?.score ?? s.grade?.ai_suggested_score ?? ''),
          feedback: s.grade?.feedback ?? s.grade?.ai_feedback ?? '',
        };
      });
      setGradeInputs(init);
    } catch (err) {
      onError(apiError(err));
    } finally {
      setLoadingSubs(false);
    }
  }

  async function triggerAiDraft(subId: number) {
    setAiBusyId(subId);
    onError(null);
    try {
      const res = await api.post<{ data: Grade }>(`/submissions/${subId}/ai-grade-draft`);
      const g = res.data.data;
      setGradeInputs((prev) => ({
        ...prev,
        [subId]: {
          score: String(g.ai_suggested_score ?? ''),
          feedback: g.ai_feedback ?? '',
        },
      }));
      onNotice('Draf penilaian AI dibuat. Silakan tinjau dan klik Simpan Nilai untuk mempublikasikan.');
    } catch (err) {
      onError(apiError(err));
    } finally {
      setAiBusyId(null);
    }
  }

  async function confirmGrade(subId: number, assignmentId: number) {
    const val = gradeInputs[subId];
    if (!val || val.score === '') return;
    onError(null);
    try {
      await api.patch(`/submissions/${subId}/grade`, {
        score: Number(val.score),
        feedback: val.feedback || null,
        grading_type: 'ai_assisted',
      });
      onNotice('Nilai tugas dipublikasikan ke siswa.');
      await loadSubmissions(assignmentId);
    } catch (err) {
      onError(apiError(err));
    }
  }

  return (
    <div className="space-y-4">
      {canManage && (
        <div className="flex justify-end">
          <Button size="sm" onClick={() => setShowCreate((v) => !v)}>
            {showCreate ? 'Tutup Form' : '+ Buat Tugas'}
          </Button>
        </div>
      )}

      {canManage && showCreate && (
        <Card>
          <CardHeader title="Buat Tugas Baru" />
          <form onSubmit={createAssignment} className="space-y-3">
            <Input label="Judul Tugas" required value={title} onChange={(e) => setTitle(e.target.value)} />
            <label className="block">
              <span className="mb-1.5 block text-sm font-extrabold">Instruksi Tugas</span>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-[14px] border-2 border-border bg-background p-3 text-sm font-semibold"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Skor Maksimal" type="number" min={1} value={maxScore} onChange={(e) => setMaxScore(Number(e.target.value))} />
              <Input label="XP Reward" type="number" min={0} value={xpReward} onChange={(e) => setXpReward(Number(e.target.value))} />
            </div>
            <Button type="submit" loading={saving}>Simpan Tugas</Button>
          </form>
        </Card>
      )}

      {assignApi.loading ? (
        <div className="flex justify-center py-8"><Spinner /></div>
      ) : assignments.length === 0 ? (
        <EmptyState title="Belum ada tugas" />
      ) : (
        <div className="space-y-3">
          {assignments.map((a) => (
            <Card key={a.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-lg font-extrabold">{a.title}</h3>
                    <Badge tone="info">Maks {a.max_score}</Badge>
                    <Badge tone="warning">+{a.xp_reward} XP</Badge>
                    {a.my_submission && <Badge tone="brand">{a.my_submission.status}</Badge>}
                    {a.my_submission?.grade && (
                      <Badge tone="success">Nilai: {a.my_submission.grade.score}/{a.max_score}</Badge>
                    )}
                  </div>
                  {a.description && <p className="mt-2 text-sm font-semibold text-muted">{a.description}</p>}
                  {a.my_submission?.grade?.feedback && (
                    <p className="mt-2 rounded-xl bg-mint-soft px-3 py-2 text-xs font-bold text-mint-dark">
                      Catatan Guru: {a.my_submission.grade.feedback}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 gap-2">
                  {!canManage && (
                    <Button size="sm" onClick={() => setSubmitTarget(submitTarget === a.id ? null : a.id)}>
                      {a.my_submission ? 'Kirim Ulang' : 'Kumpulkan'}
                    </Button>
                  )}
                  {canManage && (
                    <Button size="sm" variant="outline" onClick={() => loadSubmissions(a.id)}>
                      Lihat Pengumpulan
                    </Button>
                  )}
                </div>
              </div>

              {!canManage && submitTarget === a.id && (
                <form onSubmit={(e) => submitAssignment(e, a.id)} className="mt-4 space-y-3 border-t border-border pt-4">
                  <textarea
                    rows={3}
                    value={subText}
                    onChange={(e) => setSubText(e.target.value)}
                    className="w-full rounded-[14px] border-2 border-border bg-background p-3 text-sm font-semibold"
                    placeholder="Tulis jawaban tugas..."
                  />
                  <input
                    type="file"
                    onChange={(e) => setSubFile(e.target.files?.[0] ?? null)}
                    className="block text-sm font-semibold"
                  />
                  <Button type="submit" size="sm" loading={saving}>Kirim Jawaban</Button>
                </form>
              )}

              {canManage && reviewAssignmentId === a.id && (
                <div className="mt-4 space-y-3 border-t border-border pt-4">
                  <h4 className="font-display text-sm font-extrabold">Pengumpulan Siswa</h4>
                  {loadingSubs ? (
                    <Spinner />
                  ) : submissions.length === 0 ? (
                    <p className="text-sm text-muted">Belum ada siswa yang mengumpulkan.</p>
                  ) : (
                    submissions.map((s) => (
                      <div key={s.id} className="rounded-[14px] border border-border p-3 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-extrabold">{s.student?.name} ({s.student?.email})</span>
                          <Badge tone={s.grade?.status === 'published' ? 'success' : 'warning'}>
                            {s.grade?.status === 'published' ? `Dinilai: ${s.grade.score}` : s.status}
                          </Badge>
                        </div>
                        {s.submission_text && <p className="mt-2 whitespace-pre-wrap text-muted">{s.submission_text}</p>}
                        {s.files && s.files.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {s.files.map((f) => (
                              <Button
                                key={f.id}
                                size="sm"
                                variant="outline"
                                onClick={() => downloadPrivateFile(`/files/submissions/${f.id}/download`, f.file_name)}
                              >
                                File: {f.file_name}
                              </Button>
                            ))}
                          </div>
                        )}
                        <div className="mt-3 flex flex-wrap items-end gap-2">
                          <Input
                            label="Skor"
                            type="number"
                            value={gradeInputs[s.id]?.score ?? ''}
                            onChange={(e) =>
                              setGradeInputs((prev) => ({
                                ...prev,
                                [s.id]: { score: e.target.value, feedback: prev[s.id]?.feedback ?? '' },
                              }))
                            }
                            className="w-28"
                          />
                          <div className="min-w-48 flex-1">
                            <Input
                              label="Feedback Guru"
                              value={gradeInputs[s.id]?.feedback ?? ''}
                              onChange={(e) =>
                                setGradeInputs((prev) => ({
                                  ...prev,
                                  [s.id]: { score: prev[s.id]?.score ?? '', feedback: e.target.value },
                                }))
                              }
                            />
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            loading={aiBusyId === s.id}
                            onClick={() => triggerAiDraft(s.id)}
                          >
                            Saran Nilai AI
                          </Button>
                          <Button size="sm" variant="success" onClick={() => confirmGrade(s.id, a.id)}>
                            Simpan Nilai
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── 3. UJIAN ───────────────────────── */
function remainingSeconds(expiresAt: string): number {
  return Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
}

function ExamsTab({
  classroomId,
  canManage,
  onNotice,
  onError,
}: {
  classroomId: number;
  canManage: boolean;
  onNotice: (s: string | null) => void;
  onError: (s: string | null) => void;
}) {
  const examsApi = useApi<unknown>(`/classrooms/${classroomId}/exams`, [classroomId]);
  const exams = listOf<Exam>(examsApi.data);

  // Builder state (Guru/Admin)
  const [showBuilder, setShowBuilder] = useState(false);
  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState(30);
  const [mcqText, setMcqText] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [correctIdx, setCorrectIdx] = useState<0 | 1>(0);
  const [essayText, setEssayText] = useState('');
  const [saving, setSaving] = useState(false);

  // Active attempt state (Siswa)
  const [activeExam, setActiveExam] = useState<{
    attempt: ExamAttempt;
    questions: ExamQuestion[];
  } | null>(null);
  const [answers, setAnswers] = useState<Record<number, { selected_option_id?: number; answer_text?: string }>>({});
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  // Attempts review (Guru/Admin)
  const [reviewExamId, setReviewExamId] = useState<number | null>(null);
  const [attemptsList, setAttemptsList] = useState<ExamAttempt[]>([]);
  const [essayInputs, setEssayInputs] = useState<Record<number, { score: string; feedback: string }>>({});

  useEffect(() => {
    if (!activeExam) return;
    const timer = setInterval(() => {
      const s = remainingSeconds(activeExam.attempt.expires_at);
      setSecondsLeft(s);
      if (s <= 0) {
        clearInterval(timer);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [activeExam]);

  async function createExam(e: React.FormEvent) {
    e.preventDefault();
    onError(null);
    setSaving(true);
    const questions: unknown[] = [
      {
        question_text: mcqText,
        question_type: 'multiple_choice',
        score: 50,
        options: [
          { option_text: optA, is_correct: correctIdx === 0 },
          { option_text: optB, is_correct: correctIdx === 1 },
        ],
      },
    ];
    if (essayText.trim()) {
      questions.push({
        question_text: essayText.trim(),
        question_type: 'essay',
        score: 50,
      });
    }
    try {
      await api.post(`/classrooms/${classroomId}/exams`, {
        title,
        duration_minutes: duration,
        questions,
      });
      setTitle('');
      setMcqText('');
      setOptA('');
      setOptB('');
      setEssayText('');
      setShowBuilder(false);
      onNotice('Ujian berhasil dibuat.');
      await examsApi.reload();
    } catch (err) {
      onError(apiError(err));
    } finally {
      setSaving(false);
    }
  }

  async function startExam(examId: number) {
    onError(null);
    try {
      const res = await api.post<{ data: { attempt: ExamAttempt; questions: ExamQuestion[] } }>(`/exams/${examId}/attempts`);
      const payload = res.data.data;
      const init: Record<number, { selected_option_id?: number; answer_text?: string }> = {};
      (payload.attempt.answers ?? []).forEach((a) => {
        init[a.question_id] = {
          selected_option_id: a.selected_option_id ?? undefined,
          answer_text: a.answer_text ?? undefined,
        };
      });
      setAnswers(init);
      setSecondsLeft(remainingSeconds(payload.attempt.expires_at));
      setActiveExam(payload);
    } catch (err) {
      onError(apiError(err));
    }
  }

  async function autosaveNow() {
    if (!activeExam) return;
    const list = Object.entries(answers).map(([qId, val]) => ({
      question_id: Number(qId),
      ...val,
    }));
    if (list.length === 0) return;
    try {
      await api.put(`/exam-attempts/${activeExam.attempt.id}/answers`, { answers: list });
      onNotice('Jawaban tersimpan sementara.');
    } catch (err) {
      onError(apiError(err));
    }
  }

  async function submitExam() {
    if (!activeExam) return;
    onError(null);
    const list = Object.entries(answers).map(([qId, val]) => ({
      question_id: Number(qId),
      ...val,
    }));
    try {
      const res = await api.post<{ message: string }>(`/exam-attempts/${activeExam.attempt.id}/submit`, {
        answers: list,
      });
      setActiveExam(null);
      onNotice(res.data.message);
      await examsApi.reload();
    } catch (err) {
      onError(apiError(err));
    }
  }

  async function loadAttempts(examId: number) {
    setReviewExamId(examId);
    try {
      const res = await api.get(`/exams/${examId}/attempts`);
      const rows = listOf<ExamAttempt>(res.data);
      setAttemptsList(rows);
      const map: Record<number, { score: string; feedback: string }> = {};
      rows.forEach((att) => {
        (att.answers ?? []).forEach((ans) => {
          map[ans.id] = {
            score: String(ans.score ?? ans.ai_suggested_score ?? ''),
            feedback: ans.feedback ?? ans.ai_feedback ?? '',
          };
        });
      });
      setEssayInputs(map);
    } catch (err) {
      onError(apiError(err));
    }
  }

  async function aiDraftEssay(answerId: number) {
    try {
      const res = await api.post<{ data: ExamAnswer }>(`/exam-answers/${answerId}/ai-grade-draft`);
      const a = res.data.data;
      setEssayInputs((prev) => ({
        ...prev,
        [answerId]: {
          score: String(a.ai_suggested_score ?? ''),
          feedback: a.ai_feedback ?? '',
        },
      }));
      onNotice('Saran nilai AI untuk esai siap ditinjau.');
    } catch (err) {
      onError(apiError(err));
    }
  }

  async function confirmEssayGrade(answerId: number, examId: number) {
    const val = essayInputs[answerId];
    if (!val || val.score === '') return;
    try {
      await api.patch(`/exam-answers/${answerId}/grade`, {
        score: Number(val.score),
        feedback: val.feedback || null,
        grading_type: 'ai_assisted',
      });
      onNotice('Nilai esai berhasil dikonfirmasi.');
      await loadAttempts(examId);
    } catch (err) {
      onError(apiError(err));
    }
  }

  if (activeExam) {
    const mm = Math.floor(secondsLeft / 60);
    const ss = secondsLeft % 60;
    return (
      <Card>
        <CardHeader
          title="Ujian Sedang Berlangsung"
          subtitle={`Sisa waktu: ${mm}:${String(ss).padStart(2, '0')}`}
          action={
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={autosaveNow}>Simpan Sementara</Button>
              <Button size="sm" variant="success" onClick={submitExam}>Kumpulkan Ujian</Button>
            </div>
          }
        />
        <div className="space-y-4">
          {activeExam.questions.map((q, idx) => (
            <div key={q.id} className="rounded-[16px] border border-border p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-display text-base font-extrabold">
                  {idx + 1}. {q.question_text}
                </p>
                <Badge tone="info">{q.score} poin</Badge>
              </div>
              {q.question_type === 'multiple_choice' ? (
                <div className="mt-3 space-y-2">
                  {(q.options ?? []).map((opt) => (
                    <label
                      key={opt.id}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border p-2.5 text-sm font-semibold hover:bg-brand-soft/40"
                    >
                      <input
                        type="radio"
                        name={`q-${q.id}`}
                        checked={answers[q.id]?.selected_option_id === opt.id}
                        onChange={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [q.id]: { ...prev[q.id], selected_option_id: opt.id },
                          }))
                        }
                      />
                      <span>{opt.option_text}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <textarea
                  rows={4}
                  value={answers[q.id]?.answer_text ?? ''}
                  onChange={(e) =>
                    setAnswers((prev) => ({
                      ...prev,
                      [q.id]: { ...prev[q.id], answer_text: e.target.value },
                    }))
                  }
                  className="mt-3 w-full rounded-[14px] border-2 border-border bg-background p-3 text-sm font-semibold"
                  placeholder="Tulis jawaban esai Anda..."
                />
              )}
            </div>
          ))}
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {canManage && (
        <div className="flex justify-end">
          <Button size="sm" onClick={() => setShowBuilder((v) => !v)}>
            {showBuilder ? 'Tutup Builder' : '+ Buat Ujian'}
          </Button>
        </div>
      )}

      {canManage && showBuilder && (
        <Card>
          <CardHeader title="Buat Ujian Baru" subtitle="Buat soal Pilihan Ganda + Esai." />
          <form onSubmit={createExam} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Input label="Judul Ujian" required value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <Input label="Durasi (menit)" type="number" min={1} value={duration} onChange={(e) => setDuration(Number(e.target.value))} />
            </div>
            <Input label="Soal Pilihan Ganda (50 poin)" required value={mcqText} onChange={(e) => setMcqText(e.target.value)} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Opsi A" required value={optA} onChange={(e) => setOptA(e.target.value)} />
              <Input label="Opsi B" required value={optB} onChange={(e) => setOptB(e.target.value)} />
            </div>
            <label className="block">
              <span className="mb-1 block text-sm font-extrabold">Kunci Jawaban Benar</span>
              <select
                value={correctIdx}
                onChange={(e) => setCorrectIdx(Number(e.target.value) as 0 | 1)}
                className="h-11 rounded-[14px] border-2 border-border bg-background px-3 text-sm font-semibold"
              >
                <option value={0}>Opsi A</option>
                <option value={1}>Opsi B</option>
              </select>
            </label>
            <Input
              label="Soal Esai (Opsional, 50 poin)"
              value={essayText}
              onChange={(e) => setEssayText(e.target.value)}
              placeholder="Kosongkan jika hanya pilihan ganda"
            />
            <Button type="submit" loading={saving}>Publikasikan Ujian</Button>
          </form>
        </Card>
      )}

      {examsApi.loading ? (
        <div className="flex justify-center py-8"><Spinner /></div>
      ) : exams.length === 0 ? (
        <EmptyState title="Belum ada ujian" />
      ) : (
        <div className="space-y-3">
          {exams.map((ex) => {
            const latest = ex.my_attempts?.[0];
            return (
              <Card key={ex.id}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-lg font-extrabold">{ex.title}</h3>
                      <Badge tone="info">{ex.duration_minutes} menit</Badge>
                      <Badge tone="warning">+{ex.xp_reward} XP</Badge>
                      {latest && (
                        <Badge tone={latest.status === 'graded' ? 'success' : 'warning'}>
                          {latest.status === 'graded'
                            ? `Skor: ${latest.total_score}/${ex.max_score}`
                            : latest.status === 'pending_review'
                            ? 'Menunggu Koreksi Esai'
                            : 'Sedang Dikerjakan'}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {!canManage && (
                      <Button size="sm" onClick={() => startExam(ex.id)}>
                        {latest?.status === 'in_progress' ? 'Lanjutkan Ujian' : 'Mulai Ujian'}
                      </Button>
                    )}
                    {canManage && (
                      <Button size="sm" variant="outline" onClick={() => loadAttempts(ex.id)}>
                        Koreksi &amp; Nilai
                      </Button>
                    )}
                  </div>
                </div>

                {canManage && reviewExamId === ex.id && (
                  <div className="mt-4 space-y-3 border-t border-border pt-4">
                    {attemptsList.length === 0 ? (
                      <p className="text-sm text-muted">Belum ada peserta yang mengerjakan.</p>
                    ) : (
                      attemptsList.map((att) => (
                        <div key={att.id} className="rounded-[14px] border border-border p-3 text-sm">
                          <div className="flex items-center justify-between">
                            <span className="font-extrabold">{att.student?.name}</span>
                            <Badge tone={att.status === 'graded' ? 'success' : 'warning'}>
                              {att.status} · Total: {att.total_score}
                            </Badge>
                          </div>
                          {(att.answers ?? [])
                            .filter((ans) => ans.question?.question_type === 'essay')
                            .map((ans) => (
                              <div key={ans.id} className="mt-3 rounded-xl bg-background p-3">
                                <p className="font-bold">Esai: {ans.question?.question_text}</p>
                                <p className="mt-1 text-muted">Jawaban: {ans.answer_text ?? '-'}</p>
                                <div className="mt-2 flex flex-wrap items-end gap-2">
                                  <Input
                                    label={`Skor (maks ${ans.question?.score})`}
                                    type="number"
                                    value={essayInputs[ans.id]?.score ?? ''}
                                    onChange={(e) =>
                                      setEssayInputs((prev) => ({
                                        ...prev,
                                        [ans.id]: { score: e.target.value, feedback: prev[ans.id]?.feedback ?? '' },
                                      }))
                                    }
                                    className="w-28"
                                  />
                                  <div className="min-w-44 flex-1">
                                    <Input
                                      label="Feedback"
                                      value={essayInputs[ans.id]?.feedback ?? ''}
                                      onChange={(e) =>
                                        setEssayInputs((prev) => ({
                                          ...prev,
                                          [ans.id]: { score: prev[ans.id]?.score ?? '', feedback: e.target.value },
                                        }))
                                      }
                                    />
                                  </div>
                                  <Button size="sm" variant="outline" onClick={() => aiDraftEssay(ans.id)}>
                                    Saran AI
                                  </Button>
                                  <Button size="sm" variant="success" onClick={() => confirmEssayGrade(ans.id, ex.id)}>
                                    Konfirmasi
                                  </Button>
                                </div>
                              </div>
                            ))}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── 4. DISKUSI ───────────────────────── */
function DiscussionsTab({
  classroomId,
  onNotice,
  onError,
}: {
  classroomId: number;
  onNotice: (s: string | null) => void;
  onError: (s: string | null) => void;
}) {
  const discApi = useApi<unknown>(`/classrooms/${classroomId}/discussions`, [classroomId]);
  const discussions = listOf<Discussion>(discApi.data);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [selected, setSelected] = useState<Discussion | null>(null);
  const [replyText, setReplyText] = useState('');

  async function createThread(e: React.FormEvent) {
    e.preventDefault();
    onError(null);
    try {
      await api.post(`/classrooms/${classroomId}/discussions`, { title, content });
      setTitle('');
      setContent('');
      onNotice('Topik diskusi dibuat.');
      await discApi.reload();
    } catch (err) {
      onError(apiError(err));
    }
  }

  async function openThread(id: number) {
    try {
      const res = await api.get<{ data: Discussion }>(`/discussions/${id}`);
      setSelected(res.data.data);
    } catch (err) {
      onError(apiError(err));
    }
  }

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !replyText.trim()) return;
    try {
      await api.post(`/discussions/${selected.id}/comments`, { content: replyText.trim() });
      setReplyText('');
      await openThread(selected.id);
    } catch (err) {
      onError(apiError(err));
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-5">
        <Card>
          <CardHeader title="Mulai Diskusi Baru" />
          <form onSubmit={createThread} className="space-y-3">
            <Input label="Judul Topik" required value={title} onChange={(e) => setTitle(e.target.value)} />
            <textarea
              rows={3}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full rounded-[14px] border-2 border-border bg-background p-3 text-sm font-semibold"
              placeholder="Tulis pertanyaan atau topik diskusi..."
            />
            <Button type="submit" size="sm">Posting Topik</Button>
          </form>
        </Card>

        <Card>
          <CardHeader title="Daftar Topik" />
          {discApi.loading ? (
            <Spinner />
          ) : discussions.length === 0 ? (
            <p className="text-sm text-muted">Belum ada diskusi.</p>
          ) : (
            <ul className="space-y-2">
              {discussions.map((d) => (
                <li key={d.id}>
                  <button
                    type="button"
                    onClick={() => openThread(d.id)}
                    className={`w-full rounded-[14px] border p-3 text-left text-sm transition ${
                      selected?.id === d.id ? 'border-brand bg-brand-soft' : 'border-border hover:bg-brand-soft/40'
                    }`}
                  >
                    <p className="font-extrabold">{d.title}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      Oleh {d.user?.name} · {d.comments_count ?? 0} komentar
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="lg:col-span-7">
        {!selected ? (
          <EmptyState title="Pilih topik diskusi" description="Klik salah satu topik di kiri untuk membaca dan membalas." />
        ) : (
          <div className="space-y-4">
            <div>
              <h3 className="font-display text-xl font-extrabold">{selected.title}</h3>
              <p className="text-xs font-semibold text-muted">
                {selected.user?.name} · {tanggal(selected.created_at)}
              </p>
              <p className="mt-3 whitespace-pre-wrap text-sm font-semibold">{selected.content}</p>
            </div>

            <div className="space-y-2 border-t border-border pt-4">
              <h4 className="font-display text-sm font-extrabold">Komentar</h4>
              {(selected.root_comments ?? []).map((c) => (
                <div key={c.id} className="rounded-[14px] border border-border p-3 text-sm">
                  <p className="font-extrabold">{c.user?.name}</p>
                  <p className="mt-1">{c.content}</p>
                  {(c.replies ?? []).map((r) => (
                    <div key={r.id} className="mt-2 ml-4 rounded-xl bg-background p-2.5 text-xs">
                      <span className="font-extrabold">{r.user?.name}: </span>
                      <span>{r.content}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>

            <form onSubmit={sendReply} className="flex gap-2">
              <div className="flex-1">
                <Input value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="Tulis balasan..." />
              </div>
              <Button type="submit" size="sm">Kirim</Button>
            </form>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ───────────────────────── 5. JADWAL ───────────────────────── */
function SchedulesTab({
  classroomId,
  canManage,
  onNotice,
  onError,
}: {
  classroomId: number;
  canManage: boolean;
  onNotice: (s: string | null) => void;
  onError: (s: string | null) => void;
}) {
  const schedApi = useApi<unknown>(`/classrooms/${classroomId}/schedules`, [classroomId]);
  const schedules = listOf<ScheduleItem>(schedApi.data);

  const [title, setTitle] = useState('');
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');
  const [provider, setProvider] = useState<'zoom' | 'google_meet' | 'other'>('zoom');
  const [meetingUrl, setMeetingUrl] = useState('');

  async function createSchedule(e: React.FormEvent) {
    e.preventDefault();
    onError(null);
    try {
      await api.post(`/classrooms/${classroomId}/schedules`, {
        title,
        start_at: startAt,
        end_at: endAt,
        meeting_provider: provider,
        meeting_url: meetingUrl || null,
      });
      setTitle('');
      setMeetingUrl('');
      onNotice('Jadwal sesi berhasil ditambahkan.');
      await schedApi.reload();
    } catch (err) {
      onError(apiError(err));
    }
  }

  return (
    <div className="space-y-4">
      {canManage && (
        <Card>
          <CardHeader title="Buat Jadwal Pertemuan Live" />
          <form onSubmit={createSchedule} className="grid gap-3 sm:grid-cols-2">
            <Input label="Judul Sesi" required value={title} onChange={(e) => setTitle(e.target.value)} />
            <label className="block">
              <span className="mb-1.5 block text-sm font-extrabold">Provider Meeting</span>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as 'zoom' | 'google_meet' | 'other')}
                className="h-12 w-full rounded-[14px] border-2 border-border bg-background px-3 text-sm font-semibold"
              >
                <option value="zoom">Zoom</option>
                <option value="google_meet">Google Meet</option>
                <option value="other">Lainnya</option>
              </select>
            </label>
            <Input label="Waktu Mulai" type="datetime-local" required value={startAt} onChange={(e) => setStartAt(e.target.value)} />
            <Input label="Waktu Selesai" type="datetime-local" required value={endAt} onChange={(e) => setEndAt(e.target.value)} />
            <div className="sm:col-span-2">
              <Input label="Tautan Meeting" type="url" value={meetingUrl} onChange={(e) => setMeetingUrl(e.target.value)} placeholder="https://zoom.us/j/... atau https://meet.google.com/..." />
            </div>
            <div>
              <Button type="submit" size="sm">Simpan Jadwal</Button>
            </div>
          </form>
        </Card>
      )}

      <Card>
        <CardHeader title="Daftar Jadwal Kelas" />
        {schedApi.loading ? (
          <Spinner />
        ) : schedules.length === 0 ? (
          <EmptyState title="Belum ada jadwal sesi" />
        ) : (
          <div className="space-y-2.5">
            {schedules.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-border p-3 text-sm">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold">{s.title}</span>
                    <Badge tone="info">{s.meeting_provider}</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-muted">
                    {tanggal(s.start_at)} – {tanggal(s.end_at)}
                  </p>
                </div>
                {s.meeting_url && (
                  <a href={s.meeting_url} target="_blank" rel="noreferrer">
                    <Button size="sm" variant="success">Gabung Sesi →</Button>
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

/* ───────────────────────── 6A. GURU/ADMIN: PESERTA & AI INSIGHTS ───────────────────────── */
function TeacherInsightsTab({
  classroom,
  role,
  onNotice,
  onError,
  onRefreshClass,
}: {
  classroom: Classroom;
  role: string;
  onNotice: (s: string | null) => void;
  onError: (s: string | null) => void;
  onRefreshClass: () => Promise<void>;
}) {
  const progressApi = useApi<unknown>(`/classrooms/${classroom.id}/progress`, [classroom.id]);
  const insightsApi = useApi<{
    data: {
      total_conversations: number;
      active_ai_users: number;
      total_assistant_responses: number;
      total_tokens: number;
      top_referenced_materials: { material_title: string; query_hits: number }[];
    };
  }>(`/classrooms/${classroom.id}/ai-insights`, [classroom.id]);

  const [inviteEmail, setInviteEmail] = useState('');
  const [teacherId, setTeacherId] = useState('');

  const rows = listOf<{
    enrollment_id: number;
    student: { id: number; name: string; email: string };
    completed_materials: number;
    total_materials: number;
    material_progress_pct: number;
  }>(progressApi.data);

  const insights = insightsApi.data?.data;

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault();
    onError(null);
    try {
      const res = await api.post<{ data: { token: string } }>(`/classrooms/${classroom.id}/invitations`, {
        email: inviteEmail,
      });
      setInviteEmail('');
      onNotice(`Undangan dibuat! Token: ${res.data.data.token}`);
    } catch (err) {
      onError(apiError(err));
    }
  }

  async function addCoTeacher(e: React.FormEvent) {
    e.preventDefault();
    onError(null);
    try {
      await api.post(`/classrooms/${classroom.id}/teachers`, { teacher_id: Number(teacherId) });
      setTeacherId('');
      onNotice('Co-teacher berhasil ditambahkan.');
      await onRefreshClass();
    } catch (err) {
      onError(apiError(err));
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader
          title="Analitik AI Agregat Kelas"
          subtitle="Ringkasan topik yang sering ditanyakan siswa (transkrip individu tetap privat)."
        />
        {insightsApi.loading ? (
          <Spinner />
        ) : !insights ? (
          <p className="text-sm text-muted">Data analitik belum tersedia.</p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-background p-3">
                <p className="text-xs font-bold text-muted">Siswa Aktif Tanya AI</p>
                <p className="font-display text-xl font-extrabold">{insights.active_ai_users}</p>
              </div>
              <div className="rounded-xl bg-background p-3">
                <p className="text-xs font-bold text-muted">Total Sesi AI</p>
                <p className="font-display text-xl font-extrabold">{insights.total_conversations}</p>
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-extrabold uppercase text-muted">Materi Paling Sering Ditanyakan</p>
              {insights.top_referenced_materials.length === 0 ? (
                <p className="text-sm text-muted">Belum ada pertanyaan AI terkait materi kelas ini.</p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {insights.top_referenced_materials.map((m) => (
                    <li key={m.material_title} className="flex justify-between rounded-xl border border-border px-3 py-2">
                      <span className="font-semibold">{m.material_title}</span>
                      <Badge tone="brand">{m.query_hits}x dirujuk</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader title="Undang Siswa &amp; Co-Teacher" />
        <form onSubmit={sendInvite} className="flex items-end gap-2">
          <div className="flex-1">
            <Input label="Undang Siswa via Email" type="email" required value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="siswa@email.com" />
          </div>
          <Button type="submit" size="sm">Kirim Undangan</Button>
        </form>

        {(role === 'admin' || role === 'guru') && (
          <form onSubmit={addCoTeacher} className="mt-4 flex items-end gap-2">
            <div className="flex-1">
              <Input label="Tambah Co-Teacher (ID User Guru)" type="number" required value={teacherId} onChange={(e) => setTeacherId(e.target.value)} placeholder="Contoh: 2" />
            </div>
            <Button type="submit" size="sm" variant="outline">Tambahkan</Button>
          </form>
        )}
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader title="Progres Belajar Siswa" subtitle={`${rows.length} siswa terdaftar`} />
        {progressApi.loading ? (
          <Spinner />
        ) : rows.length === 0 ? (
          <EmptyState title="Belum ada siswa terdaftar" description={`Bagikan kode kelas ${classroom.class_code} ke siswa.`} />
        ) : (
          <div className="space-y-2">
            {rows.map((r) => (
              <div key={r.enrollment_id} className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-border px-4 py-3 text-sm">
                <div>
                  <p className="font-extrabold">{r.student.name}</p>
                  <p className="text-xs text-muted">{r.student.email}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-muted">
                    {r.completed_materials}/{r.total_materials} materi
                  </span>
                  <Badge tone={r.material_progress_pct === 100 ? 'success' : 'brand'}>
                    {r.material_progress_pct}%
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

/* ───────────────────────── 6B. SISWA: KELAYAKAN SERTIFIKAT ───────────────────────── */
function StudentCertificateTab({
  classroomId,
  onNotice,
  onError,
}: {
  classroomId: number;
  onNotice: (s: string | null) => void;
  onError: (s: string | null) => void;
}) {
  const eligApi = useApi<{
    data: {
      eligible: boolean;
      reasons: string[];
      summary: {
        completed_materials: number;
        total_materials: number;
        passed_assignments: number;
        total_required_assignments: number;
        passed_exams: number;
        total_required_exams: number;
        passing_score: number;
      };
    };
  }>(`/classrooms/${classroomId}/certificate-eligibility`, [classroomId]);

  const data = eligApi.data?.data;

  async function requestCert() {
    onError(null);
    try {
      await api.post('/certificates', { classroom_id: classroomId });
      onNotice('Pengajuan sertifikat berhasil dikirim ke Admin untuk verifikasi!');
      await eligApi.reload();
    } catch (err) {
      onError(apiError(err));
    }
  }

  return (
    <Card>
      <CardHeader
        title="Kelayakan Sertifikat Kelulusan"
        subtitle="Sistem otomatis memeriksa penyelesaian materi (100%) dan nilai tugas/ujian wajib."
      />
      {eligApi.loading ? (
        <Spinner />
      ) : !data ? (
        <p className="text-sm text-muted">Tidak dapat memuat status kelayakan.</p>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-background p-3">
              <p className="text-xs font-bold text-muted">Materi Selesai</p>
              <p className="font-display text-xl font-extrabold">
                {data.summary.completed_materials}/{data.summary.total_materials}
              </p>
            </div>
            <div className="rounded-xl bg-background p-3">
              <p className="text-xs font-bold text-muted">Tugas Wajib Lulus</p>
              <p className="font-display text-xl font-extrabold">
                {data.summary.passed_assignments}/{data.summary.total_required_assignments}
              </p>
            </div>
            <div className="rounded-xl bg-background p-3">
              <p className="text-xs font-bold text-muted">Ujian Wajib Lulus</p>
              <p className="font-display text-xl font-extrabold">
                {data.summary.passed_exams}/{data.summary.total_required_exams}
              </p>
            </div>
          </div>

          {data.eligible ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-mint-soft p-4">
              <p className="text-sm font-extrabold text-mint-dark">
                Selamat! Semua syarat kelulusan kelas telah terpenuhi.
              </p>
              <Button variant="success" onClick={requestCert}>Ajukan Sertifikat</Button>
            </div>
          ) : (
            <div className="rounded-xl bg-sun-soft p-4">
              <p className="text-sm font-extrabold text-[#8a6200]">Syarat yang belum terpenuhi:</p>
              <ul className="mt-2 list-disc pl-5 text-sm font-semibold text-[#8a6200]">
                {data.reasons.map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
