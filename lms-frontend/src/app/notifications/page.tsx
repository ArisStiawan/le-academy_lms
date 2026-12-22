'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, PageHeader, Spinner } from '@/components/ui';
import { apiError, listOf, tanggal, useApi } from '@/lib/use-api';
import api from '@/lib/api';

interface InvitationInfo {
  id: number;
  token: string;
  status: 'pending' | 'accepted' | 'declined' | 'expired' | 'revoked';
  expires_at: string | null;
  is_expired: boolean;
  classroom: { id: number; name: string; class_code: string } | null;
}

interface Notif {
  id: number;
  type: string;
  title: string;
  message: string | null;
  is_read: boolean;
  created_at: string;
  data?: { token?: string; classroom_id?: number } | null;
  invitation?: InvitationInfo | null;
}

const TYPE_TONE: Record<string, 'info' | 'success' | 'warning' | 'danger' | 'neutral'> = {
  info: 'info', success: 'success', warning: 'warning', danger: 'danger',
};

const INVITE_STATUS: Record<string, { label: string; tone: 'warning' | 'success' | 'danger' | 'neutral' }> = {
  pending: { label: 'Menunggu', tone: 'warning' },
  accepted: { label: 'Diterima', tone: 'success' },
  declined: { label: 'Ditolak', tone: 'danger' },
  expired: { label: 'Kedaluwarsa', tone: 'neutral' },
  revoked: { label: 'Dibatalkan', tone: 'neutral' },
};

export default function NotificationsPage() {
  const notifs = useApi<unknown>('/notifications');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | 'all' | null>(null);

  const rows = listOf<Notif>(notifs.data);
  const unread = rows.filter((n) => !n.is_read).length;

  async function markAll() {
    setError(null);
    setBusy('all');
    try {
      await api.patch('/notifications/read-all');
      await notifs.reload();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(null);
    }
  }

  async function markOneRead(n: Notif) {
    if (n.is_read) return;
    setError(null);
    setBusy(n.id);
    try {
      await api.patch(`/notifications/${n.id}/read`);
      await notifs.reload();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(null);
    }
  }

  async function remove(n: Notif) {
    setError(null);
    setBusy(n.id);
    try {
      await api.delete(`/notifications/${n.id}`);
      await notifs.reload();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(null);
    }
  }

  async function respondInvitation(n: Notif, action: 'accept' | 'decline') {
    const token = n.invitation?.token ?? n.data?.token;
    if (!token) return;
    setError(null);
    setNotice(null);
    setBusy(n.id);
    try {
      await api.post(`/invitations/${token}/${action}`);
      setNotice(action === 'accept'
        ? 'Undangan diterima. Anda kini terdaftar di kelas tersebut.'
        : 'Undangan ditolak.');
      await notifs.reload();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Notifikasi"
        description={unread > 0 ? `${unread} notifikasi belum dibaca` : 'Semua notifikasi sudah dibaca'}
        action={
          unread > 0 ? (
            <Button variant="outline" loading={busy === 'all'} onClick={markAll}>Tandai Semua Dibaca</Button>
          ) : undefined
        }
      />

      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      {notice && (
        <div className="mb-4 rounded-[14px] bg-mint-soft px-4 py-3 text-sm font-bold text-mint-dark">
          {notice}
        </div>
      )}

      <Card>
        <CardHeader title="Kotak Masuk" subtitle={`${rows.length} notifikasi`} />
        {notifs.loading ? (
          <div className="flex justify-center py-8"><Spinner className="h-8 w-8 text-brand" /></div>
        ) : rows.length === 0 ? (
          <EmptyState title="Tidak ada notifikasi" description="Anda akan menerima pemberitahuan di sini." />
        ) : (
          <ul className="space-y-2">
            {rows.map((n) => {
              const inv = n.type === 'invitation' ? n.invitation : null;
              const invStatus = inv
                ? (inv.is_expired ? INVITE_STATUS.expired : INVITE_STATUS[inv.status] ?? INVITE_STATUS.pending)
                : null;
              const canRespond = inv && inv.status === 'pending' && !inv.is_expired;

              return (
                <li
                  key={n.id}
                  className={`flex flex-col gap-3 rounded-[14px] border-2 px-3.5 py-3 text-sm sm:flex-row sm:items-start sm:justify-between ${
                    n.is_read ? 'border-border' : 'border-brand/40 bg-brand-soft'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={TYPE_TONE[n.type] ?? 'neutral'}>{n.type}</Badge>
                      <span className="font-extrabold">{n.title}</span>
                      {!n.is_read && <span className="h-2 w-2 rounded-full bg-brand" />}
                      {invStatus && <Badge tone={invStatus.tone}>{invStatus.label}</Badge>}
                    </div>
                    {n.message && <p className="mt-1 text-muted">{n.message}</p>}
                    {inv?.classroom && (
                      <p className="mt-1 text-xs font-bold text-muted">
                        Kelas: {inv.classroom.name} · Kode {inv.classroom.class_code}
                        {inv.expires_at ? ` · Berlaku s/d ${tanggal(inv.expires_at)}` : ''}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-muted">{tanggal(n.created_at)}</p>

                    {canRespond && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button size="sm" variant="success" loading={busy === n.id} onClick={() => respondInvitation(n, 'accept')}>
                          Terima Undangan
                        </Button>
                        <Button size="sm" variant="outline" loading={busy === n.id} onClick={() => respondInvitation(n, 'decline')}>
                          Tolak
                        </Button>
                      </div>
                    )}
                    {inv && inv.status === 'accepted' && inv.classroom && (
                      <div className="mt-3">
                        <Link href={`/dashboard/siswa/classrooms/${inv.classroom.id}`}>
                          <Button size="sm">Buka Kelas →</Button>
                        </Link>
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 gap-2">
                    {!n.is_read && (
                      <Button size="sm" variant="outline" loading={busy === n.id} onClick={() => markOneRead(n)}>
                        Baca
                      </Button>
                    )}
                    <Button size="sm" variant="danger" loading={busy === n.id} onClick={() => remove(n)}>
                      Hapus
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
