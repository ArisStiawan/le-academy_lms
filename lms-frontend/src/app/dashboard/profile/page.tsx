'use client';

import { useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { Button, Card, CardHeader, ErrorNote, Input, PageHeader } from '@/components/ui';
import { apiError } from '@/lib/use-api';
import api from '@/lib/api';

export default function ProfilePage() {
  const { user, refreshMe } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.profile?.phone ?? '');
  const [bio, setBio] = useState(user?.profile?.bio ?? '');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confPw, setConfPw] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    setSaving(true);
    try {
      await api.patch('/profile', { name, phone: phone || null, bio: bio || null });
      await refreshMe();
      setMsg('Profil berhasil diperbarui.');
    } catch (e2) {
      setErr(apiError(e2));
    } finally {
      setSaving(false);
    }
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    setPwErr(null);
    setPwSaving(true);
    try {
      await api.patch('/profile/password', {
        current_password: curPw,
        password: newPw,
        password_confirmation: confPw,
      });
      setCurPw('');
      setNewPw('');
      setConfPw('');
      setPwMsg('Password berhasil diubah.');
    } catch (e2) {
      setPwErr(apiError(e2));
    } finally {
      setPwSaving(false);
    }
  }

  return (
    <>
      <PageHeader title="Profil & Akun" description="Perbarui informasi pribadi dan keamanan akun Anda." />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Informasi Profil" subtitle={user?.email} />
          <form onSubmit={saveProfile} className="space-y-4">
            {err && <ErrorNote>{err}</ErrorNote>}
            {msg && <div className="rounded-[14px] bg-mint-soft px-4 py-3 text-sm font-bold text-mint-dark">{msg}</div>}
            <Input label="Nama Lengkap" required value={name} onChange={(e) => setName(e.target.value)} />
            <Input label="Nomor Telepon" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0812..." />
            <label className="block">
              <span className="mb-1.5 block text-sm font-extrabold">Bio Singkat</span>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full rounded-[14px] border-2 border-border bg-background p-3 text-sm font-semibold outline-none focus:border-brand focus:bg-card"
                placeholder="Ceritakan minat atau latar belakang belajarmu..."
              />
            </label>
            <Button type="submit" loading={saving}>Simpan Profil</Button>
          </form>
        </Card>

        <Card>
          <CardHeader title="Ubah Password" subtitle="Minimal 8 karakter." />
          <form onSubmit={savePassword} className="space-y-4">
            {pwErr && <ErrorNote>{pwErr}</ErrorNote>}
            {pwMsg && <div className="rounded-[14px] bg-mint-soft px-4 py-3 text-sm font-bold text-mint-dark">{pwMsg}</div>}
            <Input label="Password Saat Ini" type="password" required value={curPw} onChange={(e) => setCurPw(e.target.value)} />
            <Input label="Password Baru" type="password" minLength={8} required value={newPw} onChange={(e) => setNewPw(e.target.value)} />
            <Input label="Konfirmasi Password Baru" type="password" required value={confPw} onChange={(e) => setConfPw(e.target.value)} />
            <Button type="submit" variant="outline" loading={pwSaving}>Perbarui Password</Button>
          </form>
        </Card>
      </div>
    </>
  );
}
