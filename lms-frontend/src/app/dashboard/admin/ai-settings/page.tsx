'use client';

import { useState } from 'react';
import api from '@/lib/api';
import { apiError, listOf, tanggal, useApi } from '@/lib/use-api';
import { Badge, Button, Card, CardHeader, ErrorNote, Input, PageHeader, Spinner } from '@/components/ui';

interface AiSettings {
  provider: string;
  base_url: string | null;
  chat_model: string;
  embedding_model: string;
  daily_quota_per_student: number;
  retention_days: number;
}

const DEFAULT_AI_SETTINGS: AiSettings = {
  provider: 'openai_compatible',
  base_url: 'https://api.openai.com/v1',
  chat_model: 'gpt-4o-mini',
  embedding_model: 'text-embedding-3-small',
  daily_quota_per_student: 50,
  retention_days: 90,
};

interface LevelRow {
  id: number;
  name: string;
  min_xp: number;
}

interface LogRow {
  id: number;
  action: string;
  entity_type: string | null;
  entity_id: number | null;
  created_at: string;
  user?: { name: string; email: string } | null;
}

export default function AdminAiSystemPage() {
  const settingsApi = useApi<{ data: { settings: AiSettings; has_api_key: boolean } }>('/admin/ai/settings');
  const levelsApi = useApi<unknown>('/admin/levels');
  const logsApi = useApi<unknown>('/admin/activity-logs');

  const [edits, setEdits] = useState<Partial<AiSettings>>({});
  const form: AiSettings = {
    ...DEFAULT_AI_SETTINGS,
    ...settingsApi.data?.data?.settings,
    ...edits,
  };
  const setForm = (next: AiSettings) => setEdits(next);
  const [lvlName, setLvlName] = useState('');
  const [lvlXp, setLvlXp] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function saveAiSettings(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api.patch('/admin/ai/settings', form);
      setNotice('Pengaturan AI berhasil disimpan.');
      await settingsApi.reload();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setSaving(false);
    }
  }

  async function createLevel(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/admin/levels', { name: lvlName, min_xp: lvlXp });
      setLvlName('');
      setLvlXp(0);
      await levelsApi.reload();
    } catch (err) {
      setError(apiError(err));
    }
  }

  async function deleteLevel(id: number) {
    setError(null);
    try {
      await api.delete(`/admin/levels/${id}`);
      await levelsApi.reload();
    } catch (err) {
      setError(apiError(err));
    }
  }

  const levels = listOf<LevelRow>(levelsApi.data);
  const logs = listOf<LogRow>(logsApi.data);
  const hasApiKey = settingsApi.data?.data?.has_api_key;

  return (
    <>
      <PageHeader title="AI &amp; Pengaturan Sistem" description="Konfigurasi model AI, kuota siswa, level XP, dan audit log." />

      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      {notice && <div className="mb-4 rounded-[14px] bg-mint-soft px-4 py-3 text-sm font-bold text-mint-dark">{notice}</div>}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Konfigurasi AI Provider"
            subtitle={hasApiKey ? 'AI_API_KEY aktif di server' : 'AI_API_KEY belum diset (mode fallback lokal aktif)'}
            action={<Badge tone={hasApiKey ? 'success' : 'warning'}>{hasApiKey ? 'API Key Aktif' : 'Fallback'}</Badge>}
          />
          {settingsApi.loading ? (
            <Spinner />
          ) : (
            <form onSubmit={saveAiSettings} className="space-y-3">
              <Input label="Provider" value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })} />
              <Input label="Base URL" value={form.base_url ?? ''} onChange={(e) => setForm({ ...form, base_url: e.target.value })} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Chat Model" value={form.chat_model} onChange={(e) => setForm({ ...form, chat_model: e.target.value })} />
                <Input label="Embedding Model" value={form.embedding_model} onChange={(e) => setForm({ ...form, embedding_model: e.target.value })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Kuota Harian / Siswa"
                  type="number"
                  min={1}
                  value={form.daily_quota_per_student}
                  onChange={(e) => setForm({ ...form, daily_quota_per_student: Number(e.target.value) })}
                />
                <Input
                  label="Retensi Riwayat (hari)"
                  type="number"
                  min={1}
                  value={form.retention_days}
                  onChange={(e) => setForm({ ...form, retention_days: Number(e.target.value) })}
                />
              </div>
              <Button type="submit" loading={saving}>Simpan Konfigurasi AI</Button>
            </form>
          )}
        </Card>

        <Card>
          <CardHeader title="Level Gamifikasi XP" subtitle="Atur batas minimum XP untuk tiap tingkatan." />
          <form onSubmit={createLevel} className="mb-4 flex items-end gap-2">
            <div className="flex-1">
              <Input label="Nama Level" required value={lvlName} onChange={(e) => setLvlName(e.target.value)} placeholder="Contoh: Master" />
            </div>
            <Input label="Min XP" type="number" min={0} required value={lvlXp} onChange={(e) => setLvlXp(Number(e.target.value))} className="w-28" />
            <Button type="submit" size="sm">Tambah</Button>
          </form>
          {levelsApi.loading ? (
            <Spinner />
          ) : (
            <ul className="space-y-2">
              {levels.map((l) => (
                <li key={l.id} className="flex items-center justify-between rounded-[14px] border border-border px-3.5 py-2.5 text-sm">
                  <span className="font-extrabold">{l.name}</span>
                  <div className="flex items-center gap-2">
                    <Badge tone="brand">{l.min_xp} XP</Badge>
                    <Button size="sm" variant="danger" onClick={() => deleteLevel(l.id)}>Hapus</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Audit Log Aktivitas" subtitle="Catatan aktivitas penting pengguna pada sistem." />
          {logsApi.loading ? (
            <Spinner />
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto">
              {logs.map((log) => (
                <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-border px-3.5 py-2 text-xs">
                  <div>
                    <Badge tone="info">{log.action}</Badge>
                    <span className="ml-2 font-extrabold">{log.user?.name ?? 'System'}</span>
                    {log.entity_type && <span className="ml-2 text-muted">{log.entity_type} #{log.entity_id}</span>}
                  </div>
                  <span className="text-muted">{tanggal(log.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
