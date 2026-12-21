'use client';

import { useEffect, useRef, useState } from 'react';
import api, { streamAiMessage, type AiReference } from '@/lib/api';
import { apiError, listOf, tanggal } from '@/lib/use-api';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Input, Spinner } from '@/components/ui';
import { Ic } from '@/components/icons';

interface AiMsg {
  id: number;
  sender_type: 'user' | 'assistant';
  message: string;
  references_json?: AiReference[] | null;
  model_name?: string | null;
  created_at?: string;
}

interface AiConv {
  id: number;
  classroom_id: number | null;
  title: string;
  classroom?: { id: number; name: string } | null;
  updated_at?: string;
}

export function AiChatPanel({ classroomId, classroomName }: { classroomId?: number; classroomName?: string }) {
  const [convs, setConvs] = useState<AiConv[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [messages, setMessages] = useState<AiMsg[]>([]);
  const [input, setInput] = useState('');
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [sending, setSending] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [streamingRefs, setStreamingRefs] = useState<AiReference[]>([]);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const skipLoadIdRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    api
      .get('/ai/conversations')
      .then((res) => {
        if (!active) return;
        let list = listOf<AiConv>(res.data);
        if (classroomId) {
          list = list.filter((c) => c.classroom_id === classroomId);
        }
        setConvs(list);
        if (list.length > 0) {
          setSelectedId((prev) => prev ?? list[0].id);
        }
        setLoadingConvs(false);
      })
      .catch((e) => {
        if (!active) return;
        setError(apiError(e));
        setLoadingConvs(false);
      });
    return () => {
      active = false;
    };
  }, [classroomId]);

  useEffect(() => {
    if (!selectedId) return;
    if (skipLoadIdRef.current === selectedId) {
      skipLoadIdRef.current = null;
      return;
    }
    let active = true;
    api
      .get<{ data: { messages: AiMsg[] } }>(`/ai/conversations/${selectedId}`)
      .then((res) => {
        if (!active) return;
        setMessages(res.data?.data?.messages ?? []);
        setError(null);
        setLoadingMsgs(false);
      })
      .catch((e) => {
        if (!active) return;
        setError(apiError(e));
        setLoadingMsgs(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingText]);

  async function createNewConversation() {
    setError(null);
    try {
      const title = classroomName ? `Tanya ${classroomName}` : 'Sesi Belajar AI';
      const res = await api.post<{ data: AiConv }>('/ai/conversations', {
        classroom_id: classroomId ?? null,
        title,
      });
      const created = res.data.data;
      setConvs((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setMessages([]);
    } catch (e) {
      setError(apiError(e));
    }
  }

  async function deleteConv(id: number) {
    try {
      await api.delete(`/ai/conversations/${id}`);
      const next = convs.filter((c) => c.id !== id);
      setConvs(next);
      if (selectedId === id) {
        setSelectedId(next[0]?.id ?? null);
      }
    } catch (e) {
      setError(apiError(e));
    }
  }

  async function onSend(e: React.FormEvent) {
    e.preventDefault();
    const prompt = input.trim();
    if (!prompt || sending) return;

    setError(null);
    setSending(true);
    setInput('');

    let activeConvId = selectedId;
    if (!activeConvId) {
      try {
        const res = await api.post<{ data: AiConv }>('/ai/conversations', {
          classroom_id: classroomId ?? null,
          title: prompt.slice(0, 50),
        });
        const created = res.data.data;
        activeConvId = created.id;
        skipLoadIdRef.current = created.id;
        setConvs((prev) => [created, ...prev]);
        setSelectedId(created.id);
      } catch (err) {
        setError(apiError(err));
        setSending(false);
        return;
      }
    }

    const optimisticUser: AiMsg = {
      id: Date.now(),
      sender_type: 'user',
      message: prompt,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setStreamingText('');
    setStreamingRefs([]);

    let accumulated = '';
    try {
      await streamAiMessage(activeConvId, prompt, {
        onReferences: (refs) => setStreamingRefs(refs),
        onDelta: (delta) => {
          accumulated += delta;
          setStreamingText(accumulated);
        },
        onDone: (finalMsg) => {
          const msg = finalMsg as AiMsg | undefined;
          if (msg && msg.id) {
            setMessages((prev) => [...prev, msg]);
          } else {
            setMessages((prev) => [
              ...prev,
              {
                id: Date.now() + 1,
                sender_type: 'assistant',
                message: accumulated,
                references_json: streamingRefs,
              },
            ]);
          }
          setStreamingText('');
          setStreamingRefs([]);
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : apiError(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* Sidebar riwayat percakapan */}
      <Card className="lg:col-span-4">
        <CardHeader
          title="Riwayat Sesi AI"
          subtitle={classroomName ? `Konteks: ${classroomName}` : 'Semua kelas Anda'}
          action={
            <Button size="sm" onClick={createNewConversation}>
              + Baru
            </Button>
          }
        />
        {loadingConvs ? (
          <div className="flex justify-center py-6"><Spinner /></div>
        ) : convs.length === 0 ? (
          <p className="text-sm font-semibold text-muted">
            Belum ada percakapan. Klik <strong>+ Baru</strong> atau langsung ketik pertanyaan.
          </p>
        ) : (
          <ul className="space-y-2">
            {convs.map((c) => (
              <li
                key={c.id}
                className={`flex items-center justify-between gap-2 rounded-[14px] border p-2.5 text-sm transition ${
                  selectedId === c.id ? 'border-brand bg-brand-soft' : 'border-border hover:bg-brand-soft/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate font-extrabold">{c.title}</p>
                  <p className="truncate text-xs text-muted">
                    {c.classroom?.name ?? 'Umum'} · {tanggal(c.updated_at)}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => deleteConv(c.id)}
                  className="rounded-lg px-2 py-1 text-xs font-bold text-coral-dark hover:bg-coral-soft"
                >
                  Hapus
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Area chat */}
      <Card className="flex min-h-[480px] flex-col lg:col-span-8">
        <CardHeader
          title={
            <span className="flex items-center gap-2">
              <Ic.sparkle className="h-5 w-5 text-brand" /> AI Learning Assistant
            </span>
          }
          subtitle="Membantu memahami materi kelas dengan rujukan sumber (tidak mengerjakan tugas/ujian secara langsung)."
        />

        {error && <div className="mb-3"><ErrorNote>{error}</ErrorNote></div>}

        <div className="flex-1 space-y-3 overflow-y-auto rounded-[16px] border border-border bg-background p-4">
          {loadingMsgs ? (
            <div className="flex justify-center py-10"><Spinner /></div>
          ) : messages.length === 0 && !streamingText ? (
            <EmptyState
              title="Mulai Bertanya ke AI Assistant"
              description="Tanyakan konsep materi yang belum dipahami. AI akan merujuk materi kelas yang relevan."
            />
          ) : (
            <>
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.sender_type === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-[18px] px-4 py-3 text-sm font-semibold whitespace-pre-wrap ${
                      m.sender_type === 'user'
                        ? 'bg-brand text-brand-fg'
                        : 'border border-border bg-card text-foreground'
                    }`}
                  >
                    {m.message}
                  </div>
                  {m.sender_type === 'assistant' && m.references_json && m.references_json.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {m.references_json.map((r, i) => (
                        <Badge key={`${m.id}-${i}`} tone="info">
                          Sumber: {r.material_title}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {streamingText && (
                <div className="flex flex-col items-start">
                  <div className="max-w-[85%] rounded-[18px] border border-brand/40 bg-card px-4 py-3 text-sm font-semibold whitespace-pre-wrap">
                    {streamingText}
                    <span className="ml-1 inline-block h-4 w-1.5 animate-pulse bg-brand align-middle" />
                  </div>
                  {streamingRefs.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {streamingRefs.map((r, i) => (
                        <Badge key={`stream-${i}`} tone="info">
                          Sumber: {r.material_title}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <div ref={bottomRef} />
            </>
          )}
        </div>

        <form onSubmit={onSend} className="mt-3 flex gap-2">
          <div className="flex-1">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Tulis pertanyaan tentang materi kelas..."
              disabled={sending}
            />
          </div>
          <Button type="submit" loading={sending} disabled={!input.trim()}>
            Kirim
          </Button>
        </form>
      </Card>
    </div>
  );
}
