'use client';

import { useState } from 'react';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Input, PageHeader, Spinner } from '@/components/ui';
import { apiError, listOf, tanggal, useApi } from '@/lib/use-api';
import api from '@/lib/api';

interface UserRow {
  id: number;
  name: string;
  email: string;
  is_active: boolean;
  roles?: { name: string }[];
  created_at: string;
}

const ROLE_TONE: Record<string, 'danger' | 'info' | 'brand'> = {
  admin: 'danger',
  guru: 'info',
  siswa: 'brand',
};

export default function AdminUsersPage() {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const query = `/users?${search ? `search=${encodeURIComponent(search)}&` : ''}${roleFilter ? `role=${roleFilter}` : ''}`;
  const users = useApi<unknown>(query, [search, roleFilter]);

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'admin' | 'guru' | 'siswa'>('guru');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const rows = listOf<UserRow>(users.data);

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api.post('/users', { name, email, password, role });
      setName('');
      setEmail('');
      setPassword('');
      setShowCreate(false);
      setNotice('Pengguna baru berhasil ditambahkan.');
      await users.reload();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(u: UserRow) {
    setError(null);
    try {
      await api.patch(`/users/${u.id}`, { is_active: !u.is_active });
      await users.reload();
    } catch (err) {
      setError(apiError(err));
    }
  }

  async function changeRole(u: UserRow, nextRole: string) {
    setError(null);
    try {
      await api.patch(`/users/${u.id}`, { role: nextRole });
      setNotice(`Role ${u.name} diubah menjadi ${nextRole}.`);
      await users.reload();
    } catch (err) {
      setError(apiError(err));
    }
  }

  async function deleteUser(u: UserRow) {
    if (!confirm(`Hapus pengguna ${u.name}?`)) return;
    setError(null);
    try {
      await api.delete(`/users/${u.id}`);
      await users.reload();
    } catch (err) {
      setError(apiError(err));
    }
  }

  return (
    <>
      <PageHeader
        title="Manajemen Pengguna"
        description="Kelola akun Admin, Guru, dan Siswa."
        action={
          <Button size="sm" onClick={() => setShowCreate((v) => !v)}>
            {showCreate ? 'Tutup Form' : '+ Tambah Pengguna'}
          </Button>
        }
      />

      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      {notice && <div className="mb-4 rounded-[14px] bg-mint-soft px-4 py-3 text-sm font-bold text-mint-dark">{notice}</div>}

      {showCreate && (
        <Card className="mb-6">
          <CardHeader title="Buat Akun Baru" subtitle="Admin dapat membuat akun Guru, Admin, atau Siswa." />
          <form onSubmit={createUser} className="grid gap-3 sm:grid-cols-2">
            <Input label="Nama Lengkap" required value={name} onChange={(e) => setName(e.target.value)} />
            <Input label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Input label="Password" type="password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
            <label className="block">
              <span className="mb-1.5 block text-sm font-extrabold">Role</span>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as 'admin' | 'guru' | 'siswa')}
                className="h-12 w-full rounded-[14px] border-2 border-border bg-background px-3 text-sm font-semibold"
              >
                <option value="guru">Guru</option>
                <option value="siswa">Siswa</option>
                <option value="admin">Admin</option>
              </select>
            </label>
            <div className="sm:col-span-2">
              <Button type="submit" loading={saving}>Simpan Pengguna</Button>
            </div>
          </form>
        </Card>
      )}

      <Card className="mb-6">
        <div className="flex flex-wrap gap-3">
          <div className="min-w-56 flex-1">
            <Input placeholder="Cari nama atau email…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <select
            className="h-12 rounded-[14px] border-2 border-border bg-background px-3 text-sm font-semibold outline-none focus:border-brand"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
          >
            <option value="">Semua Role</option>
            <option value="admin">Admin</option>
            <option value="guru">Guru</option>
            <option value="siswa">Siswa</option>
          </select>
        </div>
      </Card>

      <Card>
        <CardHeader title="Daftar Pengguna" subtitle={`${rows.length} pengguna ditampilkan`} />
        {users.loading ? (
          <div className="flex justify-center py-8"><Spinner className="h-8 w-8 text-brand" /></div>
        ) : rows.length === 0 ? (
          <EmptyState title="Tidak ada pengguna" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted">
                  <th className="py-2">Nama</th>
                  <th className="py-2">Role</th>
                  <th className="py-2">Status</th>
                  <th className="py-2">Terdaftar</th>
                  <th className="py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => {
                  const activeRole = u.roles?.[0]?.name ?? 'siswa';
                  return (
                    <tr key={u.id} className="border-b border-border last:border-0">
                      <td className="py-3">
                        <div className="font-extrabold">{u.name}</div>
                        <div className="text-xs text-muted">{u.email}</div>
                      </td>
                      <td className="py-3">
                        <select
                          value={activeRole}
                          onChange={(e) => changeRole(u, e.target.value)}
                          className="rounded-lg border border-border bg-background px-2 py-1 text-xs font-extrabold"
                        >
                          <option value="admin">admin</option>
                          <option value="guru">guru</option>
                          <option value="siswa">siswa</option>
                        </select>
                        <Badge tone={ROLE_TONE[activeRole] ?? 'brand'} className="ml-2">
                          {activeRole}
                        </Badge>
                      </td>
                      <td className="py-3">
                        <Badge tone={u.is_active ? 'success' : 'danger'}>
                          {u.is_active ? 'Aktif' : 'Nonaktif'}
                        </Badge>
                      </td>
                      <td className="py-3 text-xs text-muted">{tanggal(u.created_at)}</td>
                      <td className="py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="outline" onClick={() => toggleActive(u)}>
                            {u.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                          </Button>
                          <Button size="sm" variant="danger" onClick={() => deleteUser(u)}>
                            Hapus
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
