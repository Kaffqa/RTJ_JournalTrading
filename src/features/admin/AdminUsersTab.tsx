import React, { useMemo, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import {
  Ban,
  CheckCircle2,
  KeyRound,
  Loader2,
  MailCheck,
  Search,
  UserCog,
  UserMinus,
} from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { useAuthSession } from '@/core/state/AuthSessionContext';
import { GlassSelect } from '@/shared/ui/GlassSelect';
import { Modal } from '@/shared/ui/Modal';
import { useToast } from '@/shared/ui/ToastContext';
import { UserAvatar } from '@/shared/ui/UserAvatar';

export const AdminUsersTab: React.FC = () => {
  const { user: me } = useAuthSession();
  const { toast } = useToast();
  const users = useQuery(api.admin.listUsers, {});
  const setUserRole = useMutation(api.admin.setUserRole);
  const setUserSuspended = useMutation(api.admin.setUserSuspended);
  const grantFreeAccess = useMutation(api.admin.grantFreeAccess);
  const markEmailVerified = useMutation(api.admin.adminMarkEmailVerified);

  const [search, setSearch] = useState('');
  const [planFilter, setPlanFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [suspendTarget, setSuspendTarget] = useState<{
    id: Id<'users'>;
    email: string;
    currentlySuspended: boolean;
  } | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [busy, setBusy] = useState(false);

  const [grantTarget, setGrantTarget] = useState<{
    id: Id<'users'>;
    label: string;
  } | null>(null);
  const [grantPlan, setGrantPlan] = useState<'plus' | 'pro'>('pro');
  const [grantDuration, setGrantDuration] = useState<'7d' | '14d' | '30d' | '90d' | 'lifetime'>('30d');
  const [grantReason, setGrantReason] = useState('');

  const filtered = useMemo(() => {
    if (!users) return [];
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (planFilter !== 'all' && u.plan !== planFilter) return false;
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (statusFilter === 'active' && u.isSuspended) return false;
      if (statusFilter === 'suspended' && !u.isSuspended) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q)
      );
    });
  }, [users, search, planFilter, roleFilter, statusFilter]);

  const handleToggleRole = async (targetId: Id<'users'>, nextRole: 'USER' | 'SUPER_ADMIN', email: string) => {
    setBusy(true);
    try {
      await setUserRole({ targetUserId: targetId, role: nextRole });
      toast(`Role ${email} diubah menjadi ${nextRole}.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mengubah role user.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmSuspend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendTarget || busy) return;
    setBusy(true);
    try {
      await setUserSuspended({
        targetUserId: suspendTarget.id,
        suspended: !suspendTarget.currentlySuspended,
        reason: suspendReason.trim() || undefined,
      });
      toast(
        suspendTarget.currentlySuspended
          ? `Akun ${suspendTarget.email} diaktifkan kembali.`
          : `Akun ${suspendTarget.email} ditangguhkan.`
      );
      setSuspendTarget(null);
      setSuspendReason('');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memperbarui status akun.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleGrantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantTarget || busy) return;
    setBusy(true);
    try {
      await grantFreeAccess({
        targetUserId: grantTarget.id,
        planId: grantPlan,
        durationType: grantDuration,
        reason: grantReason.trim(),
      });
      toast(`Akses gratis ${grantPlan.toUpperCase()} diberikan ke ${grantTarget.label}.`);
      setGrantTarget(null);
      setGrantReason('');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memberikan akses gratis.', 'err');
    } finally {
      setBusy(false);
    }
  };

  if (!users) {
    return (
      <div className="empty" style={{ padding: 60 }}>
        <Loader2 size={22} className="spin" />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="card" style={{ padding: 14 }}>
        <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: '1 1 240px' }}>
            <Search
              size={14}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                opacity: 0.55,
                pointerEvents: 'none',
              }}
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, email, atau username..."
              style={{ paddingLeft: 36, width: '100%' }}
            />
          </div>
          <div style={{ minWidth: 140 }}>
            <GlassSelect
              value={planFilter}
              options={[
                { value: 'all', label: 'Semua Paket' },
                { value: 'free', label: 'Free' },
                { value: 'plus', label: 'Plus' },
                { value: 'pro', label: 'Pro' },
              ]}
              onChange={setPlanFilter}
            />
          </div>
          <div style={{ minWidth: 150 }}>
            <GlassSelect
              value={roleFilter}
              options={[
                { value: 'all', label: 'Semua Role' },
                { value: 'USER', label: 'User Biasa' },
                { value: 'SUPER_ADMIN', label: 'Super Admin' },
              ]}
              onChange={setRoleFilter}
            />
          </div>
          <div style={{ minWidth: 140 }}>
            <GlassSelect
              value={statusFilter}
              options={[
                { value: 'all', label: 'Semua Status' },
                { value: 'active', label: 'Aktif' },
                { value: 'suspended', label: 'Suspended' },
              ]}
              onChange={setStatusFilter}
            />
          </div>
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>PENGGUNA</th>
                <th>PAKET</th>
                <th>ROLE & STATUS</th>
                <th>AKUN / TRADE / FILE</th>
                <th>TERDAFTAR</th>
                <th style={{ textAlign: 'right' }}>AKSI</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 32 }}>
                    <span className="sm">Tidak ada user sesuai filter.</span>
                  </td>
                </tr>
              ) : (
                filtered.map((u) => {
                  const isSelf = String(u.id) === me?.id;
                  return (
                    <tr key={u.id}>
                      <td>
                        <div className="row" style={{ gap: 10 }}>
                          <div className="sb-av" style={{ width: 32, height: 32 }}>
                            <UserAvatar src={u.avatarUrl} name={u.name} />
                          </div>
                          <div>
                            <b style={{ fontSize: 13 }}>{u.name}</b>
                            <div className="sm" style={{ fontSize: 11.5 }}>
                              {u.email} · @{u.username}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`pill ${u.plan !== 'free' ? 'w' : ''}`}>
                          {u.isLifetimeActive ? 'PRO LIFETIME' : u.plan.toUpperCase()}
                        </span>
                        {u.hasLiveGrant && (
                          <div className="sm" style={{ fontSize: 10.5, marginTop: 3 }}>
                            Via Grant Gratis
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                          <span className={`pill ${u.role === 'SUPER_ADMIN' ? 'w' : ''}`}>
                            {u.role}
                          </span>
                          {!u.emailVerified && <span className="pill">UNVERIFIED</span>}
                          {u.isSuspended && <span className="pill l">SUSPENDED</span>}
                        </div>
                      </td>
                      <td style={{ fontVariantNumeric: 'tabular-nums', fontSize: 12.5 }}>
                        <b>{u.accountCount}</b> akun · <b>{u.tradeCount}</b> trade · <b>{u.fileCount}</b> file
                      </td>
                      <td className="sm" style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>
                        {new Date(u.createdAt).toLocaleDateString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td>
                        <div className="row" style={{ justifyContent: 'flex-end', gap: 6 }}>
                          {!u.emailVerified && (
                            <button
                              type="button"
                              className="btn sec"
                              style={{ padding: '5px 9px', fontSize: 11.5 }}
                              disabled={busy}
                              title="Verifikasi email secara manual"
                              onClick={() =>
                                void markEmailVerified({ targetUserId: u.id }).then(() =>
                                  toast(`Email ${u.email} diverifikasi manual.`)
                                )
                              }
                            >
                              <MailCheck size={13} /> Verifikasi
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn sec"
                            style={{ padding: '5px 9px', fontSize: 11.5 }}
                            title="Beri akses gratis"
                            onClick={() =>
                              setGrantTarget({ id: u.id, label: u.email || u.name })
                            }
                          >
                            <KeyRound size={13} /> Grant
                          </button>
                          <button
                            type="button"
                            className="btn sec"
                            style={{ padding: '5px 9px', fontSize: 11.5 }}
                            disabled={busy}
                            title={
                              u.role === 'SUPER_ADMIN'
                                ? 'Turunkan ke USER'
                                : 'Angkat jadi SUPER_ADMIN'
                            }
                            onClick={() =>
                              void handleToggleRole(
                                u.id,
                                u.role === 'SUPER_ADMIN' ? 'USER' : 'SUPER_ADMIN',
                                u.email || u.name
                              )
                            }
                          >
                            {u.role === 'SUPER_ADMIN' ? (
                              <>
                                <UserMinus size={13} /> Demosi
                              </>
                            ) : (
                              <>
                                <UserCog size={13} /> Jadikan Admin
                              </>
                            )}
                          </button>
                          {!isSelf && u.role !== 'SUPER_ADMIN' && (
                            <button
                              type="button"
                              className="btn sec"
                              style={{ padding: '5px 9px', fontSize: 11.5 }}
                              onClick={() => {
                                setSuspendTarget({
                                  id: u.id,
                                  email: u.email || u.name,
                                  currentlySuspended: u.isSuspended,
                                });
                                setSuspendReason(u.suspendReason || '');
                              }}
                            >
                              {u.isSuspended ? (
                                <>
                                  <CheckCircle2 size={13} /> Aktifkan
                                </>
                              ) : (
                                <>
                                  <Ban size={13} /> Suspend
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={Boolean(suspendTarget)}
        onClose={() => setSuspendTarget(null)}
        title={
          suspendTarget?.currentlySuspended
            ? `Aktifkan Kembali — ${suspendTarget.email}`
            : `Tangguhkan Akun — ${suspendTarget?.email || ''}`
        }
      >
        <form onSubmit={handleConfirmSuspend} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {!suspendTarget?.currentlySuspended ? (
            <div className="f" style={{ marginBottom: 0 }}>
              <label>Alasan Penangguhan (Ditampilkan ke User & Audit Log)</label>
              <input
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                placeholder="Misal: Penyalahgunaan promo / aktivitas mencurigakan"
                required
              />
            </div>
          ) : (
            <p className="sm" style={{ margin: 0 }}>
              Akun akan langsung dapat mengakses seluruh workspace trading miliknya kembali.
            </p>
          )}
          <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn sec" onClick={() => setSuspendTarget(null)}>
              Batal
            </button>
            <button type="submit" className="btn y" disabled={busy}>
              {busy ? 'Memproses...' : suspendTarget?.currentlySuspended ? 'Aktifkan Akun' : 'Konfirmasi Suspend'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(grantTarget)}
        onClose={() => setGrantTarget(null)}
        title={`Beri Akses Gratis — ${grantTarget?.label || ''}`}
      >
        <form onSubmit={handleGrantSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="f" style={{ marginBottom: 0 }}>
            <label>Paket</label>
            <GlassSelect
              value={grantPlan}
              options={[
                { value: 'plus', label: 'RTJ Plus' },
                { value: 'pro', label: 'RTJ Pro' },
              ]}
              onChange={(v) => setGrantPlan(v as 'plus' | 'pro')}
            />
          </div>
          <div className="f" style={{ marginBottom: 0 }}>
            <label>Durasi</label>
            <GlassSelect
              value={grantDuration}
              options={[
                { value: '7d', label: '7 Hari' },
                { value: '14d', label: '14 Hari' },
                { value: '30d', label: '30 Hari' },
                { value: '90d', label: '90 Hari' },
                { value: 'lifetime', label: 'Lifetime' },
              ]}
              onChange={(v) =>
                setGrantDuration(v as '7d' | '14d' | '30d' | '90d' | 'lifetime')
              }
            />
          </div>
          <div className="f" style={{ marginBottom: 0 }}>
            <label>Alasan Grant</label>
            <input
              value={grantReason}
              onChange={(e) => setGrantReason(e.target.value)}
              placeholder="Kompensasi / Partner / Tim Internal..."
              required
            />
          </div>
          <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn sec" onClick={() => setGrantTarget(null)}>
              Batal
            </button>
            <button type="submit" className="btn y" disabled={busy}>
              {busy ? 'Menyimpan...' : 'Aktifkan Akses Gratis'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
