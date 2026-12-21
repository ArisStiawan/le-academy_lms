'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Input, PageHeader, Spinner } from '@/components/ui';
import { apiError, listOf, useApi } from '@/lib/use-api';
import api from '@/lib/api';

interface ClassroomItem {
  id: number;
  name: string;
  description: string | null;
  class_code: string;
  class_type: 'regular' | 'self_paced';
  status: string;
  passing_score: number;
  active_students_count?: number;
  published_materials_count?: number;
  teachers?: { id: number; name: string }[];
}

export default function AdminClassroomsPage() {
  const classesApi = useApi<unknown>('/classrooms');
  const rows = listOf<ClassroomItem>(classesApi.data);

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [classType, setClassType] = useState<'regular' | 'self_paced'>('regular');
  const [passingScore, setPassingScore] = useState(70);
  const [teacherId, setTeacherId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function createClassroom(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api.post('/classrooms', {
        name,
        description: description || null,
        class_type: classType,
        passing_score: passingScore,
        ...(teacherId ? { teacher_ids: [Number(teacherId)] } : {}),
      });
      setName('');
      setDescription('');
      setTeacherId('');
      setShowCreate(false);
      await classesApi.reload();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Manajemen Kelas"
        description="Buat dan kelola seluruh kelas di platform."
        action={
          <Button size="sm" onClick={() => setShowCreate((v) => !v)}>
            {showCreate ? 'Tutup Form' : '+ Buat Kelas'}
          </Button>
        }
      />

      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}

      {showCreate && (
        <Card className="mb-6">
          <CardHeader title="Buat Kelas Baru" />
          <form onSubmit={createClassroom} className="grid gap-3 sm:grid-cols-2">
            <Input label="Nama Kelas" required value={name} onChange={(e) => setName(e.target.value)} />
            <label className="block">
              <span className="mb-1.5 block text-sm font-extrabold">Tipe Kelas</span>
              <select
                value={classType}
                onChange={(e) => setClassType(e.target.value as 'regular' | 'self_paced')}
                className="h-12 w-full rounded-[14px] border-2 border-border bg-background px-3 text-sm font-semibold"
              >
                <option value="regular">Regular (Terjadwal)</option>
                <option value="self_paced">Self-Paced (Mandiri)</option>
              </select>
            </label>
            <Input label="Passing Score (%)" type="number" min={0} max={100} value={passingScore} onChange={(e) => setPassingScore(Number(e.target.value))} />
            <Input label="ID Guru Pengajar (Opsional)" type="number" value={teacherId} onChange={(e) => setTeacherId(e.target.value)} placeholder="Contoh: 2" />
            <div className="sm:col-span-2">
              <Input label="Deskripsi" value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div>
              <Button type="submit" loading={saving}>Simpan Kelas</Button>
            </div>
          </form>
        </Card>
      )}

      {classesApi.loading ? (
        <div className="flex justify-center py-8"><Spinner className="h-8 w-8 text-brand" /></div>
      ) : rows.length === 0 ? (
        <EmptyState title="Belum ada kelas" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((c) => (
            <Card key={c.id} className="flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="brand">{c.class_code}</Badge>
                  <Badge tone="info">{c.class_type}</Badge>
                </div>
                <h3 className="mt-2 font-display text-lg font-extrabold">{c.name}</h3>
                {c.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{c.description}</p>}
                <p className="mt-2 text-xs font-bold text-muted">
                  {c.active_students_count ?? 0} siswa · {c.published_materials_count ?? 0} materi
                </p>
              </div>
              <Link href={`/dashboard/admin/classrooms/${c.id}`}>
                <Button size="sm" className="w-full">Buka Ruang Kelas →</Button>
              </Link>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
