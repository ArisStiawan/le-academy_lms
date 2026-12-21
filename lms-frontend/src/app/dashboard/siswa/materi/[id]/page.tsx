'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState, useEffect } from 'react';
import type { ReactNode } from 'react';
import { Badge, Button, Card, EmptyState, ErrorNote, PageHeader, Spinner } from '@/components/ui';
import { Ic } from '@/components/icons';
import { apiError, objOf, useApi } from '@/lib/use-api';
import api from '@/lib/api';

interface MaterialDetail {
  id: number;
  type: string;
  title: string;
  description: string | null;
  body: string | null;
  file_url: string | null;
  external_url: string | null;
  xp_reward: number;
  is_completed: boolean;
  module: { id: number; title: string; description: string | null; curriculum: string | null };
  module_progress: { total: number; completed: number; progress_pct: number };
}

const TYPE_LABEL: Record<string, string> = { video: 'Video', dokumen: 'Dokumen', link: 'Tautan', quiz: 'Kuis' };
const TYPE_EMOJI: Record<string, string> = { video: '🎬', dokumen: '📄', link: '🔗', quiz: '📝' };

/** Extract YouTube video ID from various URL formats */
function extractYouTubeId(url: string): string | null {
  try {
    const u = new URL(url);
    // youtu.be/ID
    if (u.hostname === 'youtu.be') return u.pathname.slice(1).split('?')[0];
    // youtube.com/watch?v=ID
    const v = u.searchParams.get('v');
    if (v) return v;
    // youtube.com/embed/ID
    const embedMatch = u.pathname.match(/\/embed\/([^/?]+)/);
    if (embedMatch) return embedMatch[1];
    // youtube.com/shorts/ID
    const shortsMatch = u.pathname.match(/\/shorts\/([^/?]+)/);
    if (shortsMatch) return shortsMatch[1];
  } catch {
    // Not a valid URL
  }
  return null;
}

/** YouTube embed player */
function YouTubePlayer({ url }: { url: string }) {
  const videoId = extractYouTubeId(url);

  if (!videoId) {
    return (
      <div className="flex aspect-video items-center justify-center rounded-[14px] bg-brand-soft text-sm font-semibold text-muted">
        URL video tidak valid atau bukan dari YouTube.{' '}
        <a href={url} target="_blank" rel="noreferrer" className="ml-1 text-brand underline">
          Buka tautan
        </a>
      </div>
    );
  }

  return (
    <div className="relative w-full overflow-hidden rounded-[14px] shadow-lg" style={{ paddingBottom: '56.25%' }}>
      <iframe
        className="absolute inset-0 h-full w-full"
        src={`https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1`}
        title="Video Materi"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
      />
    </div>
  );
}

/** Tebal ringan: **teks** → <strong>. */
function inline(text: string): ReactNode {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={i} className="font-extrabold text-foreground">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}

/** Render isi bacaan ringan: '## ' judul, '- ' butir, paragraf biasa. */
function BodyView({ body }: { body: string }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];

  const flush = (key: string) => {
    if (list.length === 0) return;
    blocks.push(
      <ul key={key} className="space-y-2">
        {list.map((li, i) => (
          <li key={i} className="flex gap-2.5 text-[15px] font-semibold leading-relaxed text-foreground/90">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
            <span>{inline(li)}</span>
          </li>
        ))}
      </ul>,
    );
    list = [];
  };

  body.split('\n').forEach((raw, i) => {
    const line = raw.trim();
    if (!line) {
      flush(`list-${i}`);
      return;
    }
    if (line.startsWith('## ')) {
      flush(`list-${i}`);
      blocks.push(
        <h2 key={i} className="font-display text-lg font-extrabold text-brand-dark">
          {line.slice(3)}
        </h2>,
      );
      return;
    }
    if (line.startsWith('- ')) {
      list.push(line.slice(2));
      return;
    }
    flush(`list-${i}`);
    blocks.push(
      <p key={i} className="text-[15px] font-semibold leading-relaxed text-foreground/90">
        {inline(line)}
      </p>,
    );
  });
  flush('list-end');

  return <div className="space-y-4">{blocks}</div>;
}

/** Parse kuis dari body teks.
 * Format:
 * SOAL: Pertanyaan?
 * A. Pilihan A
 * B. Pilihan B
 * C. Pilihan C
 * D. Pilihan D
 * JAWABAN: A
 * PENJELASAN: Penjelasan singkat (opsional)
 */
interface QuizQuestion {
  question: string;
  options: { key: string; text: string }[];
  answer: string;
  explanation: string | null;
}

function parseQuiz(body: string): QuizQuestion[] {
  const questions: QuizQuestion[] = [];
  const blocks = body.split(/\n(?=SOAL:)/i).filter((b) => b.trim());

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const soalLine = lines.find((l) => /^SOAL:/i.test(l));
    if (!soalLine) continue;
    const question = soalLine.replace(/^SOAL:/i, '').trim();
    const options: { key: string; text: string }[] = [];
    const optionRegex = /^([A-D])\.\s*(.+)/;
    for (const l of lines) {
      const m = l.match(optionRegex);
      if (m) options.push({ key: m[1], text: m[2] });
    }
    const answerLine = lines.find((l) => /^JAWABAN:/i.test(l));
    const answer = answerLine ? answerLine.replace(/^JAWABAN:/i, '').trim().toUpperCase() : '';
    const exLine = lines.find((l) => /^PENJELASAN:/i.test(l));
    const explanation = exLine ? exLine.replace(/^PENJELASAN:/i, '').trim() : null;
    if (question && options.length > 0 && answer) {
      questions.push({ question, options, answer, explanation });
    }
  }
  return questions;
}

/** Komponen kuis interaktif */
function QuizView({ body, onComplete }: { body: string; onComplete?: () => void }) {
  const questions = parseQuiz(body);
  const [current, setCurrent] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [answered, setAnswered] = useState(false);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [results, setResults] = useState<{ correct: boolean; selected: string; answer: string }[]>([]);

  if (questions.length === 0) {
    return (
      <div className="rounded-[14px] border-2 border-dashed border-border px-4 py-6 text-center text-sm font-semibold text-muted">
        Format kuis tidak dikenali. Pastikan body menggunakan format SOAL / JAWABAN yang benar.
      </div>
    );
  }

  if (finished) {
    const pct = Math.round((score / questions.length) * 100);
    const passed = pct >= 70;
    return (
      <div className="space-y-6">
        <div className={`rounded-[20px] border-2 p-6 text-center ${passed ? 'border-mint/40 bg-mint-soft' : 'border-coral/30 bg-coral/5'}`}>
          <div className="text-5xl">{passed ? '🎉' : '📚'}</div>
          <p className="mt-3 font-display text-3xl font-extrabold">{pct}%</p>
          <p className="mt-1 text-base font-bold text-muted">
            {score} dari {questions.length} soal benar
          </p>
          <p className={`mt-2 text-sm font-extrabold ${passed ? 'text-mint-dark' : 'text-coral-dark'}`}>
            {passed ? '✅ Lulus! Kerja bagus!' : '❌ Belum lulus. Coba lagi ya!'}
          </p>
          {onComplete && passed && (
            <Button className="mt-4" variant="success" onClick={onComplete}>
              Tandai Selesai & Kumpulkan XP
            </Button>
          )}
          <button
            className="mt-3 block w-full text-center text-xs font-bold text-brand underline"
            onClick={() => {
              setCurrent(0);
              setSelected(null);
              setAnswered(false);
              setScore(0);
              setFinished(false);
              setResults([]);
            }}
          >
            Ulangi Kuis
          </button>
        </div>

        <div className="space-y-3">
          <p className="text-sm font-extrabold text-muted uppercase tracking-wide">Ringkasan Jawaban</p>
          {questions.map((q, i) => {
            const r = results[i];
            if (!r) return null;
            return (
              <div key={i} className={`rounded-[14px] border-2 p-4 ${r.correct ? 'border-mint/30 bg-mint-soft' : 'border-coral/30 bg-coral/5'}`}>
                <p className="text-sm font-bold">
                  {i + 1}. {q.question}
                </p>
                <p className={`mt-1 text-xs font-semibold ${r.correct ? 'text-mint-dark' : 'text-coral-dark'}`}>
                  {r.correct ? '✅ Benar' : `❌ Kamu memilih ${r.selected} – Jawaban benar: ${r.answer}`}
                </p>
                {q.explanation && (
                  <p className="mt-1 text-xs font-semibold text-muted">{q.explanation}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const q = questions[current];

  function choose(key: string) {
    if (answered) return;
    setSelected(key);
    setAnswered(true);
    const correct = key === q.answer;
    if (correct) setScore((s) => s + 1);
    setResults((prev) => [...prev, { correct, selected: key, answer: q.answer }]);
  }

  function next() {
    if (current + 1 >= questions.length) {
      setFinished(true);
    } else {
      setCurrent((c) => c + 1);
      setSelected(null);
      setAnswered(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Progress bar */}
      <div>
        <div className="mb-1.5 flex justify-between text-xs font-extrabold text-muted">
          <span>Soal {current + 1} dari {questions.length}</span>
          <span>{score} benar</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-brand-soft">
          <div
            className="h-full rounded-full bg-brand transition-all"
            style={{ width: `${((current) / questions.length) * 100}%` }}
          />
        </div>
      </div>

      {/* Question */}
      <div className="rounded-[16px] border-2 border-border bg-card p-5">
        <p className="text-base font-extrabold leading-snug">{q.question}</p>
      </div>

      {/* Options */}
      <div className="space-y-2.5">
        {q.options.map((opt) => {
          const isSelected = selected === opt.key;
          const isCorrect = opt.key === q.answer;
          let cls = 'border-border bg-card hover:border-brand hover:bg-brand-soft text-foreground';
          if (answered) {
            if (isCorrect) cls = 'border-mint bg-mint-soft text-mint-dark';
            else if (isSelected && !isCorrect) cls = 'border-coral bg-coral/10 text-coral-dark';
            else cls = 'border-border bg-card text-muted opacity-60';
          }
          return (
            <button
              key={opt.key}
              onClick={() => choose(opt.key)}
              disabled={answered}
              className={`flex w-full items-center gap-3 rounded-[14px] border-2 px-4 py-3 text-left text-sm font-bold transition-all ${cls} ${!answered ? 'cursor-pointer' : 'cursor-default'}`}
            >
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-extrabold ${answered && isCorrect ? 'bg-mint text-white' : answered && isSelected ? 'bg-coral text-white' : 'bg-brand-soft text-brand-dark'}`}>
                {opt.key}
              </span>
              {opt.text}
            </button>
          );
        })}
      </div>

      {/* Explanation */}
      {answered && q.explanation && (
        <div className="rounded-[14px] border-2 border-brand/20 bg-brand-soft px-4 py-3 text-sm font-semibold text-brand-dark">
          💡 {q.explanation}
        </div>
      )}

      {/* Next button */}
      {answered && (
        <Button className="w-full" onClick={next}>
          {current + 1 >= questions.length ? 'Lihat Hasil' : 'Soal Berikutnya →'}
        </Button>
      )}
    </div>
  );
}

export default function SiswaMateriDetailPage() {
  const params = useParams<{ id: string }>();
  const { data, loading, error, reload } = useApi<unknown>(`/my/materials/${params.id}`);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const m = objOf<MaterialDetail>(data);

  async function complete() {
    if (!m) return;
    setBusy(true);
    setErr(null);
    setNotice(null);
    try {
      const res = await api.post(`/contents/${m.id}/complete`);
      const isNew = (res.data?.data as { is_new?: boolean })?.is_new;
      setNotice(
        isNew && m.xp_reward > 0 ? `Mantap! +${m.xp_reward} XP untuk "${m.title}".` : `"${m.title}" sudah ditandai selesai.`,
      );
      await reload();
    } catch (e) {
      setErr(apiError(e));
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner className="h-8 w-8 text-brand" />
      </div>
    );
  }
  if (error) {
    return <ErrorNote>{error}</ErrorNote>;
  }
  if (!m) {
    return <EmptyState title="Materi tidak ditemukan" description="Materi mungkin sudah dipindahkan atau kamu tidak punya akses." />;
  }

  /** Render area konten utama sesuai tipe */
  function renderContent() {
    if (!m) return null;

    // ── VIDEO ──────────────────────────────────────────────────────────────
    if (m.type === 'video') {
      const videoUrl = m.external_url ?? m.file_url;
      return (
        <div className="space-y-5">
          {videoUrl ? (
            <YouTubePlayer url={videoUrl} />
          ) : (
            <div className="flex aspect-video items-center justify-center rounded-[14px] bg-brand-soft text-sm font-semibold text-muted">
              Tautan video tidak tersedia.
            </div>
          )}
          {m.body && (
            <div className="mt-4">
              <p className="mb-3 text-xs font-extrabold uppercase tracking-wide text-muted">Catatan Materi</p>
              <BodyView body={m.body} />
            </div>
          )}
        </div>
      );
    }

    // ── QUIZ ───────────────────────────────────────────────────────────────
    if (m.type === 'quiz') {
      return m.body ? (
        <QuizView body={m.body} onComplete={m.is_completed ? undefined : complete} />
      ) : (
        <div className="rounded-[14px] border-2 border-dashed border-border px-4 py-6 text-center text-sm font-semibold text-muted">
          Kuis belum punya soal.
        </div>
      );
    }

    // ── DOKUMEN / LINK / DEFAULT ───────────────────────────────────────────
    return m.body ? (
      <BodyView body={m.body} />
    ) : (
      <div className="space-y-4">
        <p className="text-[15px] font-semibold leading-relaxed text-muted">
          Materi ini belum memiliki isi bacaan. Silakan buka tautan lampiran bila tersedia.
        </p>
        {(m.external_url || m.file_url) && (
          <a href={m.external_url ?? m.file_url ?? '#'} target="_blank" rel="noreferrer">
            <Button variant="outline" size="sm">
              Buka Lampiran
            </Button>
          </a>
        )}
      </div>
    );
  }

  return (
    <>
      <Link href="/dashboard/siswa/materi" className="mb-4 inline-flex items-center gap-1.5 text-sm font-extrabold text-brand hover:underline">
        ← Kembali ke daftar materi
      </Link>

      <PageHeader
        title={m.title}
        description={m.description ?? undefined}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand">
              {TYPE_EMOJI[m.type] ?? '📚'} {TYPE_LABEL[m.type] ?? m.type}
            </Badge>
            {m.xp_reward > 0 && <Badge tone="warning">+{m.xp_reward} XP</Badge>}
          </div>
        }
      />

      {(err || notice) && (
        <div className="mb-4 space-y-2">
          {err && <ErrorNote>{err}</ErrorNote>}
          {notice && (
            <div className="rounded-[14px] border-2 border-mint/30 bg-mint-soft px-4 py-3 text-sm font-bold text-mint-dark">
              {notice}
            </div>
          )}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_280px]">
        <Card className="lg:order-1">
          <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-border pb-3">
            <span className="grid h-9 w-9 place-items-center rounded-[12px] bg-brand-soft text-base">
              {TYPE_EMOJI[m.type] ?? '📚'}
            </span>
            <span className="text-sm font-extrabold text-muted">{m.module.title}</span>
            {m.module.curriculum && <Badge tone="neutral">{m.module.curriculum}</Badge>}
          </div>

          {renderContent()}
        </Card>

        <div className="space-y-4 lg:order-2">
          <Card>
            <p className="text-xs font-extrabold uppercase tracking-wide text-muted">Progres Modul</p>
            <p className="mt-1 font-display text-2xl font-extrabold">
              {m.module_progress.completed}
              <span className="text-base text-muted"> / {m.module_progress.total}</span>
            </p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-brand-soft">
              <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${m.module_progress.progress_pct}%` }} />
            </div>
            <p className="mt-1 text-xs font-bold text-muted">{m.module_progress.progress_pct}% selesai</p>

            {/* Tombol selesai hanya tampil untuk tipe non-quiz (quiz punya tombolnya sendiri di hasil) */}
            {m.type !== 'quiz' && (
              <div className="mt-4">
                {m.is_completed ? (
                  <Badge tone="success" className="w-full justify-center py-2">
                    <Ic.check className="h-4 w-4" /> Sudah Selesai
                  </Badge>
                ) : (
                  <Button variant="success" className="w-full" loading={busy} onClick={complete}>
                    Tandai Selesai
                  </Button>
                )}
              </div>
            )}
            {m.type === 'quiz' && m.is_completed && (
              <div className="mt-4">
                <Badge tone="success" className="w-full justify-center py-2">
                  <Ic.check className="h-4 w-4" /> Sudah Selesai
                </Badge>
              </div>
            )}
          </Card>

          <Card className="bg-brand-soft/60">
            <p className="text-sm font-extrabold text-brand-dark">{m.module.title}</p>
            {m.module.description && <p className="mt-1 text-xs font-semibold text-muted">{m.module.description}</p>}
          </Card>
        </div>
      </div>
    </>
  );
}
