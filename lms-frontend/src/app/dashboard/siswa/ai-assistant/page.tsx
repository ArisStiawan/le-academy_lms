'use client';

import Link from 'next/link';
import { useState } from 'react';
import api from '@/lib/api';
import { apiError, listOf, useApi } from '@/lib/use-api';
import { Badge, Button, Card, CardHeader, ErrorNote, PageHeader } from '@/components/ui';
import { AiChatPanel } from '@/components/ai-chat-panel';

interface RecommendationItem {
  classroom: { id: number; name: string };
  reason: string;
  suggested_materials: { id: number; title: string; content_type: string }[];
}

export default function SiswaAiAssistantPage() {
  const recsApi = useApi<unknown>('/ai/recommendations');
  const recs = listOf<RecommendationItem>(recsApi.data);

  const [analysis, setAnalysis] = useState<{ analysis: string; focus_classrooms: string[]; model: string } | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runProgressAnalysis() {
    setError(null);
    setAnalyzing(true);
    try {
      const res = await api.post<{ data: { analysis: string; focus_classrooms: string[]; model: string } }>(
        '/ai/progress-analysis'
      );
      setAnalysis(res.data.data);
    } catch (err) {
      setError(apiError(err));
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <>
      <PageHeader
        title="AI Learning Assistant"
        description="Tanyakan konsep materi kelas, lihat rekomendasi belajar, dan analisis progres pribadi Anda."
        action={
          <Button size="sm" variant="outline" loading={analyzing} onClick={runProgressAnalysis}>
            Analisis Progres Saya
          </Button>
        }
      />

      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}

      {analysis && (
        <Card className="mb-6 border-brand/40 bg-brand-soft/40">
          <CardHeader title="Hasil Analisis Progres AI" subtitle={`Model: ${analysis.model}`} />
          <p className="whitespace-pre-wrap text-sm font-semibold">{analysis.analysis}</p>
          {analysis.focus_classrooms.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {analysis.focus_classrooms.map((c) => (
                <Badge key={c} tone="warning">Fokus: {c}</Badge>
              ))}
            </div>
          )}
        </Card>
      )}

      {!recsApi.loading && recs.length > 0 && (
        <Card className="mb-6">
          <CardHeader title="Rekomendasi Materi Berikutnya" />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {recs.map((r) => (
              <div key={r.classroom.id} className="rounded-[14px] border border-border p-3 text-sm">
                <Link href={`/dashboard/siswa/classrooms/${r.classroom.id}`} className="font-extrabold text-brand hover:underline">
                  {r.classroom.name}
                </Link>
                <ul className="mt-1.5 space-y-1 text-xs font-semibold text-muted">
                  {r.suggested_materials.map((m) => (
                    <li key={m.id}>• {m.title}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Card>
      )}

      <AiChatPanel />
    </>
  );
}
