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
  attachments?: Attachment[];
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
  duration_seconds?: number | null;
  rubric?: string | null;
  has_image?: boolean;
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
  duration_mode?: 'overall' | 'per_question';
  show_answers_after?: boolean;
  max_attempts: number;
  max_score: number;
  xp_reward: number;
  status: string;
  questions_count?: number;
  my_attempts?: ExamAttempt[];
}

interface ExamAttemptPayload {
  attempt: ExamAttempt;
  questions: ExamQuestion[];
  duration_mode: 'overall' | 'per_question';
  current_question_index: number;
  current_question_expires_at: string | null;
  last_question_index: number;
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
  const [dueAt, setDueAt] = useState('');
  const [createFiles, setCreateFiles] = useState<File[]>([]);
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
      const fd = new FormData();
      fd.append('title', title);
      fd.append('description', description);
      fd.append('max_score', String(maxScore));
      fd.append('xp_reward', String(xpReward));
      if (dueAt) fd.append('due_at', dueAt);
      createFiles.slice(0, 5).forEach((f) => fd.append('files[]', f));
      await api.post(`/classrooms/${classroomId}/assignments`, fd);
      setTitle('');
      setDescription('');
      setDueAt('');
      setCreateFiles([]);
      setShowCreate(false);
      onNotice('Tugas berhasil dibuat.');
      await assignApi.reload();
    } catch (err) {
      onError(apiError(err));
    } finally {
      setSaving(false);
    }
  }

  async function deleteAttachment(attId: number) {
    if (!confirm('Hapus lampiran ini?')) return;
    onError(null);
    try {
      await api.delete(`/assignment-attachments/${attId}`);
      onNotice('Lampiran tugas dihapus.');
      await assignApi.reload();
    } catch (err) {
      onError(apiError(err));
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

  async function fetchSubmissions(assignmentId: number) {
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
    return rows;
  }

  async function loadSubmissions(assignmentId: number, keepPanelOpen = true) {
    if (keepPanelOpen) setReviewAssignmentId(assignmentId);
    setLoadingSubs(true);
    try {
      await fetchSubmissions(assignmentId);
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
      // Muat ulang daftar pengumpulan tanpa membuka panel kembali, lalu tutup panel review.
      await loadSubmissions(assignmentId, false);
      setReviewAssignmentId(null);
      onNotice('Nilai tugas berhasil dikonfirmasi dan dipublikasikan.');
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
          <CardHeader title="Buat Tugas Baru" subtitle="Lampirkan file pendukung (opsional, maksimal 5 file @ 20 MB)." />
          <form onSubmit={createAssignment} className="space-y-3">
            <Input label="Judul Tugas" required value={title} onChange={(e) => setTitle(e.target.value)} />
            <label className="block">
              <span className="mb-1.5 block text-sm font-extrabold">Instruksi Tugas</span>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-[14px] border-2 border-border bg-background p-3 text-sm font-semibold"
                placeholder="Kerjakan soal pada file terlampir..."
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <Input label="Skor Maksimal" type="number" min={1} value={maxScore} onChange={(e) => setMaxScore(Number(e.target.value))} />
              <Input label="XP Reward" type="number" min={0} value={xpReward} onChange={(e) => setXpReward(Number(e.target.value))} />
              <Input label="Tenggat (Opsional)" type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
            </div>
            <label className="block">
              <span className="mb-1.5 block text-sm font-extrabold">Lampiran Tugas (Opsional)</span>
              <input
                type="file"
                multiple
                onChange={(e) => setCreateFiles(Array.from(e.target.files ?? []).slice(0, 5))}
                className="block w-full text-sm font-semibold file:mr-3 file:rounded-xl file:border-0 file:bg-brand-soft file:px-3 file:py-2 file:font-extrabold file:text-brand-dark"
              />
              <span className="mt-1 block text-xs font-semibold text-muted">
                PDF, DOCX, XLSX, PPTX, TXT, MD, JPG, PNG, ZIP · maks 5 file, 20 MB per file
              </span>
            </label>
            {createFiles.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {createFiles.map((f, i) => (
                  <span key={i} className="inline-flex items-center gap-2 rounded-full bg-brand-soft px-3 py-1 text-xs font-extrabold text-brand-dark">
                    {f.name} ({(f.size / 1024 / 1024).toFixed(1)} MB)
                    <button
                      type="button"
                      onClick={() => setCreateFiles((prev) => prev.filter((_, idx) => idx !== i))}
                      className="font-black text-coral-dark"
                      aria-label={`Hapus ${f.name}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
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
                    {a.due_at && <Badge tone="neutral">Tenggat: {tanggal(a.due_at)}</Badge>}
                    {a.my_submission && <Badge tone="brand">{a.my_submission.status}</Badge>}
                    {a.my_submission?.grade && (
                      <Badge tone="success">Nilai: {a.my_submission.grade.score}/{a.max_score}</Badge>
                    )}
                  </div>
                  {a.description && <p className="mt-2 whitespace-pre-wrap text-sm font-semibold text-muted">{a.description}</p>}

                  {a.attachments && a.attachments.length > 0 && (
                    <div className="mt-3">
                      <p className="mb-1.5 text-xs font-extrabold uppercase tracking-wide text-muted">
                        Lampiran dari Guru
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {a.attachments.map((att) => (
                          <div key={att.id} className="inline-flex items-center gap-1.5 rounded-[12px] border border-border bg-background px-2 py-1">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => downloadPrivateFile(`/files/assignments/${att.id}/download`, att.file_name)}
                            >
                              📄 {att.file_name}
                            </Button>
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => deleteAttachment(att.id)}
                                className="rounded-lg px-1.5 text-sm font-black text-coral-dark hover:bg-coral-soft"
                                aria-label={`Hapus lampiran ${att.file_name}`}
                              >
                                ×
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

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
                      Review Pengumpulan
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

/** Tampilkan gambar soal lewat endpoint privat ber-token (bukan URL publik). */
function QuestionImage({ questionId }: { questionId: number }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    api
      .get<Blob>(`/questions/${questionId}/image`, { responseType: 'blob' })
      .then((res) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(res.data);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [questionId]);

  if (failed) return <p className="mt-2 text-xs font-semibold text-muted">Gambar tidak dapat dimuat.</p>;
  if (!src) return <div className="mt-2 h-32 w-full animate-pulse rounded-xl bg-background" />;

  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={`Gambar soal ${questionId}`} className="mt-2 max-h-80 rounded-xl border border-border" />;
}

interface QuestionDraft {
  key: number;
  question_text: string;
  question_type: 'multiple_choice' | 'essay';
  score: number;
  duration_seconds: number;
  rubric: string;
  image: File | null;
  options: { option_text: string; is_correct: boolean }[];
}

let draftKeySeed = 1;
function emptyQuestion(type: 'multiple_choice' | 'essay'): QuestionDraft {
  return {
    key: draftKeySeed++,
    question_text: '',
    question_type: type,
    score: type === 'multiple_choice' ? 10 : 20,
    duration_seconds: 60,
    rubric: '',
    image: null,
    options: type === 'multiple_choice'
      ? [{ option_text: '', is_correct: true }, { option_text: '', is_correct: false }]
      : [],
  };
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
  const [durationMode, setDurationMode] = useState<'overall' | 'per_question'>('overall');
  const [duration, setDuration] = useState(30);
  const [showAnswersAfter, setShowAnswersAfter] = useState(false);
  const [drafts, setDrafts] = useState<QuestionDraft[]>([emptyQuestion('multiple_choice')]);
  const [saving, setSaving] = useState(false);

  // Active attempt state (Siswa)
  const [activeExam, setActiveExam] = useState<ExamAttemptPayload | null>(null);
  const [answers, setAnswers] = useState<Record<number, { selected_option_id?: number; answer_text?: string }>>({});
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [advancing, setAdvancing] = useState(false);

  // Attempts review (Guru/Admin)
  const [reviewExamId, setReviewExamId] = useState<number | null>(null);
  const [attemptsList, setAttemptsList] = useState<ExamAttempt[]>([]);
  const [essayInputs, setEssayInputs] = useState<Record<number, { score: string; feedback: string }>>({});

  // Timer: mode keseluruhan pakai expires_at attempt; mode per soal pakai current_question_expires_at
  useEffect(() => {
    if (!activeExam) return;
    const timer = setInterval(() => {
      const s = activeExam.duration_mode === 'per_question' && activeExam.current_question_expires_at
        ? remainingSeconds(activeExam.current_question_expires_at)
        : remainingSeconds(activeExam.attempt.expires_at);
      setSecondsLeft(s);
    }, 1000);
    return () => clearInterval(timer);
  }, [activeExam]);

  function updateDraft(key: number, patch: Partial<QuestionDraft>) {
    setDrafts((prev) => prev.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  }

  function removeDraft(key: number) {
    setDrafts((prev) => (prev.length <= 1 ? prev : prev.filter((d) => d.key !== key)));
  }

  const totalPoints = drafts.reduce((sum, d) => sum + (Number(d.score) || 0), 0);
  const mcCount = drafts.filter((d) => d.question_type === 'multiple_choice').length;
  const essayCount = drafts.filter((d) => d.question_type === 'essay').length;

  async function createExam(e: React.FormEvent) {
    e.preventDefault();
    onError(null);
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('title', title);
      fd.append('duration_mode', durationMode);
      fd.append('duration_minutes', String(duration));
      fd.append('show_answers_after', showAnswersAfter ? '1' : '0');

      drafts.forEach((d, idx) => {
        fd.append(`questions[${idx}][question_text]`, d.question_text);
        fd.append(`questions[${idx}][question_type]`, d.question_type);
        fd.append(`questions[${idx}][score]`, String(d.score));
        if (durationMode === 'per_question') {
          fd.append(`questions[${idx}][duration_seconds]`, String(d.duration_seconds));
        }
        if (d.rubric.trim()) fd.append(`questions[${idx}][rubric]`, d.rubric.trim());
        if (d.image) fd.append(`questions[${idx}][image]`, d.image);
        if (d.question_type === 'multiple_choice') {
          d.options.forEach((opt, oi) => {
            fd.append(`questions[${idx}][options][${oi}][option_text]`, opt.option_text);
            fd.append(`questions[${idx}][options][${oi}][is_correct]`, opt.is_correct ? '1' : '0');
          });
        }
      });

      await api.post(`/classrooms/${classroomId}/exams`, fd);
      setTitle('');
      setDrafts([emptyQuestion('multiple_choice')]);
      setShowBuilder(false);
      onNotice('Ujian berhasil dibuat.');
      await examsApi.reload();
    } catch (err) {
      onError(apiError(err));
    } finally {
      setSaving(false);
    }
  }

  function applyPayload(payload: ExamAttemptPayload) {
    const init: Record<number, { selected_option_id?: number; answer_text?: string }> = {};
    (payload.attempt.answers ?? []).forEach((a) => {
      init[a.question_id] = {
        selected_option_id: a.selected_option_id ?? undefined,
        answer_text: a.answer_text ?? undefined,
      };
    });
    setAnswers(init);
    setCurrentIdx(payload.current_question_index ?? 0);
    setSecondsLeft(
      payload.duration_mode === 'per_question' && payload.current_question_expires_at
        ? remainingSeconds(payload.current_question_expires_at)
        : remainingSeconds(payload.attempt.expires_at)
    );
    setActiveExam(payload);
  }

  async function startExam(examId: number) {
    onError(null);
    try {
      const res = await api.post<{ data: ExamAttemptPayload }>(`/exams/${examId}/attempts`);
      applyPayload(res.data.data);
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

  async function advanceQuestion() {
    if (!activeExam) return;
    onError(null);
    setAdvancing(true);
    const currentQuestion = activeExam.questions[currentIdx];
    try {
      const res = await api.post<{ message: string; data: ExamAttemptPayload & { finished?: boolean } }>(
        `/exam-attempts/${activeExam.attempt.id}/advance`,
        currentQuestion ? { answer: { question_id: currentQuestion.id, ...answers[currentQuestion.id] } } : {},
      );
      const data = res.data.data;
      if (data.finished) {
        setActiveExam(null);
        onNotice(res.data.message);
        await examsApi.reload();
      } else {
        applyPayload(data);
        onNotice('Berpindah ke soal berikutnya. Jawaban soal sebelumnya sudah terkunci.');
      }
    } catch (err) {
      onError(apiError(err));
    } finally {
      setAdvancing(false);
    }
  }

  async function fetchAttempts(examId: number) {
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
    return rows;
  }

  async function loadAttempts(examId: number, keepPanelOpen = true) {
    if (keepPanelOpen) setReviewExamId(examId);
    try {
      await fetchAttempts(examId);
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
    onError(null);
    try {
      await api.patch(`/exam-answers/${answerId}/grade`, {
        score: Number(val.score),
        feedback: val.feedback || null,
        grading_type: 'ai_assisted',
      });
      const rows = await fetchAttempts(examId);
      // Tutup panel review bila tidak ada lagi jawaban esai yang menunggu koreksi.
      const hasPendingEssay = rows.some((att) =>
        (att.answers ?? []).some(
          (ans) => ans.question?.question_type === 'essay' && ans.status !== 'published',
        ),
      );
      if (!hasPendingEssay) {
        setReviewExamId(null);
        onNotice('Nilai esai terakhir dikonfirmasi — panel review ditutup.');
      } else {
        onNotice('Nilai esai berhasil dikonfirmasi.');
      }
    } catch (err) {
      onError(apiError(err));
    }
  }

  // ───── Tampilan pengerjaan (Siswa) ─────
  if (activeExam) {
    const perQuestion = activeExam.duration_mode === 'per_question';
    const questions = activeExam.questions;
    const q = questions[currentIdx];
    const mm = Math.floor(secondsLeft / 60);
    const ss = secondsLeft % 60;

    if (!q) {
      return (
        <Card>
          <CardHeader title="Ujian Sedang Berlangsung" subtitle="Memuat soal..." />
          <div className="flex justify-center py-6"><Spinner /></div>
        </Card>
      );
    }

    return (
      <Card>
        <CardHeader
          title={perQuestion ? `Ujian Sedang Berlangsung · Soal ${currentIdx + 1} dari ${questions.length}` : `Ujian Sedang Berlangsung · ${questions.length} soal`}
          subtitle={`Sisa waktu: ${mm}:${String(ss).padStart(2, '0')}${perQuestion ? ' (soal ini)' : ''}`}
          action={
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={autosaveNow}>Simpan Sementara</Button>
              <Button size="sm" variant="success" onClick={submitExam}>Kumpulkan Ujian</Button>
            </div>
          }
        />

        {perQuestion && (
          <div className="mb-4 rounded-[14px] bg-sun-soft px-4 py-3 text-sm font-bold text-[#8a6200]">
            ⚠ Mode durasi per soal: setelah pindah soal, Anda tidak dapat kembali ke soal sebelumnya.
            Waktu tidak dipindahkan ke soal berikutnya.
          </div>
        )}

        {perQuestion ? (
          <div className="space-y-4">
            {questions.map((qq, idx) => (
              <button
                key={qq.id}
                type="button"
                title={idx < currentIdx ? 'Soal terkunci' : idx === currentIdx ? 'Soal aktif' : 'Belum dikerjakan'}
                className={`h-9 w-9 rounded-[10px] text-xs font-extrabold ${
                  idx === currentIdx
                    ? 'bg-brand text-brand-fg'
                    : idx < currentIdx
                    ? 'cursor-not-allowed border border-border bg-background text-muted opacity-50'
                    : 'border border-border bg-card text-muted'
                }`}
                disabled={idx !== currentIdx}
              >
                {idx + 1}
              </button>
            ))}
          </div>
        ) : (
          <p className="mb-4 text-xs font-semibold text-muted">
            Mode durasi keseluruhan: Anda bebas kembali ke soal sebelumnya sebelum waktu habis.
          </p>
        )}

        <div className="rounded-[16px] border border-border p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="font-display text-base font-extrabold">
              {currentIdx + 1}. {q.question_text}
            </p>
            <Badge tone="info">{q.score} poin</Badge>
          </div>

          {q.has_image && <QuestionImage questionId={q.id} />}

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
              rows={5}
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

        {perQuestion && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold text-muted">
              Soal {currentIdx + 1} / {questions.length}
            </p>
            {currentIdx < questions.length - 1 ? (
              <Button size="sm" loading={advancing} onClick={advanceQuestion}>
                Soal Berikutnya →
              </Button>
            ) : (
              <Button size="sm" variant="success" loading={advancing} onClick={advanceQuestion}>
                Selesaikan Ujian
              </Button>
            )}
          </div>
        )}

        {!perQuestion && (
          <div className="mt-6 space-y-4 border-t border-border pt-4">
            {questions.slice(1).map((qq, idx) => (
              <div key={qq.id} className="rounded-[16px] border border-border p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-base font-extrabold">
                    {idx + 2}. {qq.question_text}
                  </p>
                  <Badge tone="info">{qq.score} poin</Badge>
                </div>
                {qq.has_image && <QuestionImage questionId={qq.id} />}
                {qq.question_type === 'multiple_choice' ? (
                  <div className="mt-3 space-y-2">
                    {(qq.options ?? []).map((opt) => (
                      <label
                        key={opt.id}
                        className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border p-2.5 text-sm font-semibold hover:bg-brand-soft/40"
                      >
                        <input
                          type="radio"
                          name={`q-${qq.id}`}
                          checked={answers[qq.id]?.selected_option_id === opt.id}
                          onChange={() =>
                            setAnswers((prev) => ({
                              ...prev,
                              [qq.id]: { ...prev[qq.id], selected_option_id: opt.id },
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
                    value={answers[qq.id]?.answer_text ?? ''}
                    onChange={(e) =>
                      setAnswers((prev) => ({
                        ...prev,
                        [qq.id]: { ...prev[qq.id], answer_text: e.target.value },
                      }))
                    }
                    className="mt-3 w-full rounded-[14px] border-2 border-border bg-background p-3 text-sm font-semibold"
                    placeholder="Tulis jawaban esai Anda..."
                  />
                )}
              </div>
            ))}
          </div>
        )}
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
          <CardHeader
            title="Buat Ujian Baru"
            subtitle="Tambahkan banyak soal pilihan ganda dan/atau esai. Setiap soal bisa memiliki gambar dan durasi sendiri."
          />
          <form onSubmit={createExam} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Input label="Judul Ujian" required value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <label className="block">
                <span className="mb-1.5 block text-sm font-extrabold">Mode Durasi</span>
                <select
                  value={durationMode}
                  onChange={(e) => setDurationMode(e.target.value as 'overall' | 'per_question')}
                  className="h-12 w-full rounded-[14px] border-2 border-border bg-background px-3 text-sm font-semibold"
                >
                  <option value="overall">Keseluruhan ujian</option>
                  <option value="per_question">Per soal</option>
                </select>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <Input
                label={durationMode === 'overall' ? 'Durasi Ujian (menit)' : 'Durasi Batas Atas (menit)'}
                type="number"
                min={1}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
              />
              <label className="flex items-center gap-2 self-end rounded-[14px] border-2 border-border bg-background px-3 py-3 text-sm font-extrabold">
                <input
                  type="checkbox"
                  checked={showAnswersAfter}
                  onChange={(e) => setShowAnswersAfter(e.target.checked)}
                />
                Tampilkan kunci &amp; pembahasan setelah ujian
              </label>
            </div>

            <div className="space-y-3">
              {drafts.map((d, idx) => (
                <div key={d.key} data-testid="question-draft-card" className="rounded-[16px] border border-border p-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display text-sm font-extrabold">Soal {idx + 1}</span>
                    <div className="flex items-center gap-2">
                      <select
                        value={d.question_type}
                        onChange={(e) => {
                          const type = e.target.value as 'multiple_choice' | 'essay';
                          updateDraft(d.key, {
                            question_type: type,
                            options: type === 'multiple_choice' && d.options.length < 2
                              ? [{ option_text: '', is_correct: true }, { option_text: '', is_correct: false }]
                              : d.options,
                          });
                        }}
                        className="h-9 rounded-[12px] border-2 border-border bg-background px-2 text-xs font-semibold"
                      >
                        <option value="multiple_choice">Pilihan Ganda</option>
                        <option value="essay">Esai</option>
                      </select>
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        disabled={drafts.length <= 1}
                        onClick={() => removeDraft(d.key)}
                      >
                        Hapus
                      </Button>
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    required
                    value={d.question_text}
                    onChange={(e) => updateDraft(d.key, { question_text: e.target.value })}
                    className="w-full rounded-[14px] border-2 border-border bg-background p-3 text-sm font-semibold"
                    placeholder="Tulis pertanyaan di sini..."
                  />

                  <div className="mt-2 grid gap-3 sm:grid-cols-3">
                    <Input
                      label="Poin"
                      type="number"
                      min={1}
                      value={d.score}
                      onChange={(e) => updateDraft(d.key, { score: Number(e.target.value) })}
                    />
                    {durationMode === 'per_question' && (
                      <Input
                        label="Durasi Soal (detik)"
                        type="number"
                        min={10}
                        value={d.duration_seconds}
                        onChange={(e) => updateDraft(d.key, { duration_seconds: Number(e.target.value) })}
                      />
                    )}
                    <label className="block">
                      <span className="mb-1.5 block text-sm font-extrabold">Gambar Soal (Opsional)</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => updateDraft(d.key, { image: e.target.files?.[0] ?? null })}
                        className="block w-full text-xs font-semibold file:mr-2 file:rounded-lg file:border-0 file:bg-brand-soft file:px-2 file:py-1.5 file:text-xs file:font-extrabold file:text-brand-dark"
                      />
                    </label>
                  </div>

                  {d.question_type === 'multiple_choice' && (
                    <div className="mt-3 space-y-2">
                      {d.options.map((opt, oi) => (
                        <div key={oi} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name={`correct-${d.key}`}
                            checked={opt.is_correct}
                            onChange={() =>
                              updateDraft(d.key, {
                                options: d.options.map((o, j) => ({ ...o, is_correct: j === oi })),
                              })
                            }
                            aria-label={`Tandai opsi ${oi + 1} benar`}
                          />
                          <input
                            required
                            value={opt.option_text}
                            onChange={(e) =>
                              updateDraft(d.key, {
                                options: d.options.map((o, j) => (j === oi ? { ...o, option_text: e.target.value } : o)),
                              })
                            }
                            className="h-10 flex-1 rounded-[12px] border-2 border-border bg-background px-3 text-sm font-semibold"
                            placeholder={`Opsi ${String.fromCharCode(65 + oi)}`}
                          />
                          {d.options.length > 2 && (
                            <button
                              type="button"
                              className="px-2 text-sm font-black text-coral-dark"
                              onClick={() => {
                                const removedWasCorrect = opt.is_correct;
                                const next = d.options.filter((_, j) => j !== oi);
                                if (removedWasCorrect && next.length > 0) next[0] = { ...next[0], is_correct: true };
                                updateDraft(d.key, { options: next });
                              }}
                              aria-label={`Hapus opsi ${oi + 1}`}
                            >
                              ×
                            </button>
                          )}
                        </div>
                      ))}
                      {d.options.length < 6 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            updateDraft(d.key, { options: [...d.options, { option_text: '', is_correct: false }] })
                          }
                        >
                          + Tambah pilihan
                        </Button>
                      )}
                    </div>
                  )}

                  {d.question_type === 'essay' && (
                    <label className="mt-3 block">
                      <span className="mb-1.5 block text-sm font-extrabold">
                        Pedoman Penilaian / Rubrik (Opsional)
                      </span>
                      <textarea
                        rows={2}
                        value={d.rubric}
                        onChange={(e) => updateDraft(d.key, { rubric: e.target.value })}
                        className="w-full rounded-[14px] border-2 border-border bg-background p-3 text-xs font-semibold"
                        placeholder="Contoh: Definisi 10 poin, contoh 20 poin. Hanya terlihat Guru (dan membantu AI memberi saran nilai)."
                      />
                    </label>
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setDrafts((p) => [...p, emptyQuestion('multiple_choice')])}>
                + Tambah Pilihan Ganda
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setDrafts((p) => [...p, emptyQuestion('essay')])}>
                + Tambah Esai
              </Button>
            </div>

            <div className="rounded-[14px] bg-background px-4 py-3 text-sm font-bold">
              Total soal: {drafts.length} · Pilihan ganda: {mcCount} · Esai: {essayCount} · Total poin: {totalPoints}
            </div>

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
                      <Badge tone="info">
                        {ex.duration_mode === 'per_question' ? 'Durasi per soal' : `${ex.duration_minutes} menit`}
                      </Badge>
                      <Badge tone="warning">+{ex.xp_reward} XP</Badge>
                      {ex.questions_count !== undefined && <Badge tone="neutral">{ex.questions_count} soal</Badge>}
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
                        Review &amp; Nilai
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
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-extrabold">{att.student?.name}</span>
                            <Badge tone={att.status === 'graded' ? 'success' : 'warning'}>
                              {att.status} · Total: {att.total_score}
                            </Badge>
                          </div>

                          {(att.answers ?? [])
                            .filter((ans) => ans.question?.question_type === 'multiple_choice')
                            .map((ans) => (
                              <div key={ans.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-background px-3 py-2 text-xs">
                                <span className="font-bold">
                                  {ans.question?.question_text}
                                </span>
                                <Badge tone={ans.score && ans.score > 0 ? 'success' : 'danger'}>
                                  {ans.score ?? 0}/{ans.question?.score}
                                </Badge>
                              </div>
                            ))}

                          {(att.answers ?? [])
                            .filter((ans) => ans.question?.question_type === 'essay')
                            .map((ans) => (
                              <div key={ans.id} className="mt-3 rounded-xl bg-background p-3">
                                <p className="font-bold">Esai: {ans.question?.question_text}</p>
                                {ans.question?.rubric && (
                                  <p className="mt-1 text-xs font-semibold text-muted">
                                    Rubrik: {ans.question.rubric}
                                  </p>
                                )}
                                <p className="mt-1 whitespace-pre-wrap text-muted">Jawaban: {ans.answer_text ?? '-'}</p>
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
  const [reviewStudentId, setReviewStudentId] = useState<number | null>(null);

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
        <CardHeader title="Siswa &amp; Review" subtitle={`${rows.length} siswa terdaftar`} />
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
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setReviewStudentId(reviewStudentId === r.student.id ? null : r.student.id)}
                  >
                    {reviewStudentId === r.student.id ? 'Tutup' : 'Review'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {reviewStudentId !== null && (
        <StudentReviewPanel classroomId={classroom.id} studentId={reviewStudentId} />
      )}
    </div>
  );
}

interface StudentDetail {
  student: { id: number; name: string; email: string; is_active: boolean };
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
  };
  materials: { id: number; title: string; completed: boolean }[];
  assignments: {
    assignment_id: number;
    title: string;
    due_at: string | null;
    max_score: number;
    is_required: boolean;
    submission_id: number | null;
    status: string;
    submitted_at: string | null;
    score: number | null;
    grade_status: string | null;
    feedback: string | null;
  }[];
  exams: {
    exam_id: number;
    title: string;
    max_score: number;
    passing_score: number;
    is_required: boolean;
    attempts_count: number;
    latest_attempt_id: number | null;
    latest_status: string | null;
    best_score: number | null;
    passed: boolean;
  }[];
  certificate: { status: string; certificate_number: string | null } | null;
}

const ASSIGN_STATUS: Record<string, { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }> = {
  not_submitted: { label: 'Belum mengumpulkan', tone: 'danger' },
  submitted: { label: 'Terkumpul', tone: 'warning' },
  late: { label: 'Terlambat', tone: 'warning' },
  graded: { label: 'Sudah dinilai', tone: 'success' },
};

function StudentReviewPanel({
  classroomId,
  studentId,
}: {
  classroomId: number;
  studentId: number;
}) {
  const detailApi = useApi<{ data: StudentDetail }>(`/classrooms/${classroomId}/students/${studentId}/detail`, [studentId]);

  if (detailApi.loading) {
    return (
      <Card className="lg:col-span-2">
        <div className="flex justify-center py-8"><Spinner /></div>
      </Card>
    );
  }

  const d = detailApi.data?.data;
  if (!d) {
    return (
      <Card className="lg:col-span-2">
        <p className="text-sm text-muted">{detailApi.error ?? 'Detail siswa tidak dapat dimuat.'}</p>
      </Card>
    );
  }

  const s = d.summary;

  return (
    <Card className="lg:col-span-2">
      <CardHeader
        title={`Detail Siswa: ${d.student.name}`}
        subtitle={`${d.student.email} · Bergabung ${tanggal(d.enrollment.joined_at)}`}
      />

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl bg-background p-3">
          <p className="text-xs font-bold text-muted">Progres Materi</p>
          <p className="font-display text-xl font-extrabold">{s.material_progress_pct}%</p>
          <div className="mt-1 h-2 w-full rounded-full bg-border">
            <div className="h-full rounded-full bg-brand" style={{ width: `${s.material_progress_pct}%` }} />
          </div>
          <p className="mt-1 text-xs font-semibold text-muted">{s.completed_materials}/{s.total_materials} materi</p>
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
          <p className="font-display text-xl font-extrabold">
            {s.average_score !== null ? s.average_score : '-'}
          </p>
          <p className="text-xs font-semibold text-muted">Passing {s.passing_score}%</p>
        </div>
      </div>

      {/* Tugas */}
      <div className="mt-5">
        <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-muted">Tugas</p>
        {d.assignments.length === 0 ? (
          <p className="text-sm text-muted">Belum ada tugas di kelas ini.</p>
        ) : (
          <div className="space-y-2">
            {d.assignments.map((a) => {
              const st = ASSIGN_STATUS[a.status] ?? ASSIGN_STATUS.not_submitted;
              return (
                <div key={a.assignment_id} className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-border px-4 py-2.5 text-sm">
                  <div>
                    <p className="font-extrabold">{a.title}</p>
                    <p className="text-xs text-muted">
                      {a.submitted_at ? `Dikumpulkan ${tanggal(a.submitted_at)}` : 'Belum dikumpulkan'}
                      {a.due_at ? ` · Tenggat ${tanggal(a.due_at)}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={st.tone}>{st.label}</Badge>
                    {a.score !== null && <Badge tone="success">{a.score}/{a.max_score}</Badge>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Ujian */}
      <div className="mt-5">
        <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-muted">Ujian</p>
        {d.exams.length === 0 ? (
          <p className="text-sm text-muted">Belum ada ujian di kelas ini.</p>
        ) : (
          <div className="space-y-2">
            {d.exams.map((e) => (
              <div key={e.exam_id} className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-border px-4 py-2.5 text-sm">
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
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Materi */}
      <div className="mt-5">
        <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-muted">Materi</p>
        {d.materials.length === 0 ? (
          <p className="text-sm text-muted">Belum ada materi di kelas ini.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {d.materials.map((m) => (
              <Badge key={m.id} tone={m.completed ? 'success' : 'neutral'}>
                {m.completed ? '✓ ' : '○ '}{m.title}
              </Badge>
            ))}
          </div>
        )}
      </div>

      {d.certificate && (
        <div className="mt-5">
          <Badge tone="brand">Sertifikat: {d.certificate.status}</Badge>
        </div>
      )}
    </Card>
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
