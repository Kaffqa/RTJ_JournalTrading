import React, { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { KeyRound, Loader2, Pencil, Plus, Tag, XCircle } from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { GlassSelect } from '@/shared/ui/GlassSelect';
import { Modal } from '@/shared/ui/Modal';
import { useToast } from '@/shared/ui/ToastContext';

export const AdminGrantsPromosTab: React.FC = () => {
  const { toast } = useToast();
  const [subTab, setSubTab] = useState<'grants' | 'promos'>('grants');

  const users = useQuery(api.admin.listUsers, {});
  const grants = useQuery(api.admin.listFreeGrants, {});
  const promos = useQuery(api.admin.listPromoCodes, {});

  const grantFreeAccess = useMutation(api.admin.grantFreeAccess);
  const revokeFreeGrant = useMutation(api.admin.revokeFreeGrant);
  const upsertPromoCode = useMutation(api.admin.upsertPromoCode);
  const togglePromoCodeActive = useMutation(api.admin.togglePromoCodeActive);

  // Grant form state
  const [targetUserId, setTargetUserId] = useState('');
  const [grantPlan, setGrantPlan] = useState<'plus' | 'pro'>('pro');
  const [grantDuration, setGrantDuration] = useState<'7d' | '14d' | '30d' | '90d' | 'lifetime'>('30d');
  const [grantReason, setGrantReason] = useState('');
  const [busy, setBusy] = useState(false);

  // Promo modal state
  const [promoModalOpen, setPromoModalOpen] = useState(false);
  const [editingPromoId, setEditingPromoId] = useState<Id<'promoCodes'> | undefined>(undefined);
  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>('percentage');
  const [discountValue, setDiscountValue] = useState('20');
  const [planScope, setPlanScope] = useState<'both' | 'plus' | 'pro'>('both');
  const [cycleScope, setCycleScope] = useState<'all' | 'year_life' | 'life'>('all');
  const [maxUses, setMaxUses] = useState('1000');
  const [maxUsesPerUser, setMaxUsesPerUser] = useState('1');
  const [minTx, setMinTx] = useState('0');
  const [promoActive, setPromoActive] = useState(true);

  const userOptions = (users || []).map((u) => ({
    value: String(u.id),
    label: `${u.name} (${u.email}) — ${u.plan.toUpperCase()}`,
  }));

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetUserId || busy) return;
    setBusy(true);
    try {
      await grantFreeAccess({
        targetUserId: targetUserId as Id<'users'>,
        planId: grantPlan,
        durationType: grantDuration,
        reason: grantReason.trim(),
      });
      toast(`Akses gratis ${grantPlan.toUpperCase()} berhasil diaktifkan.`);
      setGrantReason('');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal membuat grant.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (grantId: Id<'freeAccessGrants'>) => {
    setBusy(true);
    try {
      await revokeFreeGrant({ grantId });
      toast('Akses gratis telah dicabut.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mencabut grant.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const openNewPromo = () => {
    setEditingPromoId(undefined);
    setCode('');
    setDiscountType('percentage');
    setDiscountValue('20');
    setPlanScope('both');
    setCycleScope('all');
    setMaxUses('1000');
    setMaxUsesPerUser('1');
    setMinTx('0');
    setPromoActive(true);
    setPromoModalOpen(true);
  };

  const openEditPromo = (p: NonNullable<typeof promos>[number]) => {
    setEditingPromoId(p.id);
    setCode(p.code);
    setDiscountType(p.discountType);
    setDiscountValue(String(p.discountValue));
    setPlanScope(
      p.applicablePlans.includes('plus') && p.applicablePlans.includes('pro')
        ? 'both'
        : p.applicablePlans.includes('pro')
          ? 'pro'
          : 'plus'
    );
    setCycleScope(
      p.applicableCycles.includes('month')
        ? 'all'
        : p.applicableCycles.includes('year')
          ? 'year_life'
          : 'life'
    );
    setMaxUses(String(p.maxUses));
    setMaxUsesPerUser(String(p.maxUsesPerUser));
    setMinTx(String(p.minTransactionAmount));
    setPromoActive(p.isActive);
    setPromoModalOpen(true);
  };

  const handleSavePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const applicablePlans =
        planScope === 'both' ? ['plus', 'pro'] : [planScope];
      const applicableCycles =
        cycleScope === 'all'
          ? ['month', 'year', 'life']
          : cycleScope === 'year_life'
            ? ['year', 'life']
            : ['life'];
      await upsertPromoCode({
        promoId: editingPromoId,
        code,
        discountType,
        discountValue: Number(discountValue) || 0,
        applicablePlans,
        applicableCycles,
        maxUses: Number(maxUses) || 100,
        maxUsesPerUser: Number(maxUsesPerUser) || 1,
        minTransactionAmount: Number(minTx) || 0,
        isActive: promoActive,
      });
      toast(editingPromoId ? 'Kode promo diperbarui.' : 'Kode promo baru dibuat.');
      setPromoModalOpen(false);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menyimpan promo.', 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="row sp" style={{ gap: 10, flexWrap: 'wrap' }}>
        <div className="seg">
          <button
            type="button"
            className={subTab === 'grants' ? 'on' : ''}
            onClick={() => setSubTab('grants')}
          >
            <KeyRound size={14} /> Akses Gratis (Free Grants)
          </button>
          <button
            type="button"
            className={subTab === 'promos' ? 'on' : ''}
            onClick={() => setSubTab('promos')}
          >
            <Tag size={14} /> Kode Promo & Kupon
          </button>
        </div>
        {subTab === 'promos' && (
          <button type="button" className="btn y" onClick={openNewPromo}>
            <Plus size={14} /> Buat Kode Promo
          </button>
        )}
      </div>

      {subTab === 'grants' ? (
        <>
          <form className="card" style={{ padding: 18 }} onSubmit={handleGrant}>
            <div className="lab" style={{ marginBottom: 10 }}>BERIKAN AKSES GRATIS MANUAL</div>
            <div className="grid g4" style={{ alignItems: 'end' }}>
              <div className="f" style={{ marginBottom: 0 }}>
                <label>Pilih User</label>
                <GlassSelect
                  value={targetUserId}
                  options={
                    userOptions.length
                      ? [{ value: '', label: 'Pilih akun user...' }, ...userOptions]
                      : [{ value: '', label: 'Memuat user...' }]
                  }
                  onChange={setTargetUserId}
                />
              </div>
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
                <label>Alasan</label>
                <input
                  value={grantReason}
                  onChange={(e) => setGrantReason(e.target.value)}
                  placeholder="Kompensasi / Partner KOL / Tim"
                  required
                />
              </div>
            </div>
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
              <button
                type="submit"
                className="btn y"
                disabled={busy || !targetUserId || !grantReason.trim()}
              >
                <KeyRound size={14} /> Aktifkan Grant Real-Time
              </button>
            </div>
          </form>

          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="tw">
              <table>
                <thead>
                  <tr>
                    <th>USER</th>
                    <th>PAKET & DURASI</th>
                    <th>ALASAN</th>
                    <th>BERAKHIR</th>
                    <th>STATUS</th>
                    <th style={{ textAlign: 'right' }}>AKSI</th>
                  </tr>
                </thead>
                <tbody>
                  {!grants ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: 28 }}>
                        <Loader2 size={18} className="spin" />
                      </td>
                    </tr>
                  ) : grants.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: 28 }}>
                        <span className="sm">Belum ada grant akses gratis.</span>
                      </td>
                    </tr>
                  ) : (
                    grants.map((g) => (
                      <tr key={g.id}>
                        <td>
                          <b style={{ fontSize: 12.5 }}>{g.userName}</b>
                          <div className="sm" style={{ fontSize: 11.5 }}>{g.userEmail}</div>
                        </td>
                        <td>
                          <span className="pill w">{g.planId.toUpperCase()}</span>{' '}
                          <span className="sm" style={{ fontSize: 12 }}>({g.durationType})</span>
                        </td>
                        <td style={{ fontSize: 12.5 }}>
                          {g.reason}
                          <div className="sm" style={{ fontSize: 11 }}>Oleh {g.grantedByEmail}</div>
                        </td>
                        <td className="sm" style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>
                          {g.expirationDate
                            ? new Date(g.expirationDate).toLocaleDateString('id-ID', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })
                            : 'Lifetime'}
                        </td>
                        <td>
                          <span className={`pill ${g.status === 'active' ? 'w' : 'l'}`}>
                            {g.status.toUpperCase()}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {g.status === 'active' && (
                            <button
                              type="button"
                              className="btn sec"
                              style={{ padding: '5px 9px', fontSize: 11.5 }}
                              disabled={busy}
                              onClick={() => void handleRevoke(g.id)}
                            >
                              <XCircle size={13} /> Revoke
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th>KODE</th>
                  <th>DISKON</th>
                  <th>CAKUPAN</th>
                  <th>KUOTA</th>
                  <th>STATUS</th>
                  <th style={{ textAlign: 'right' }}>AKSI</th>
                </tr>
              </thead>
              <tbody>
                {!promos ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: 28 }}>
                      <Loader2 size={18} className="spin" />
                    </td>
                  </tr>
                ) : promos.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: 28 }}>
                      <span className="sm">Belum ada kode promo.</span>
                    </td>
                  </tr>
                ) : (
                  promos.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <b style={{ fontSize: 13 }}>{p.code}</b>
                        {p.minTransactionAmount > 0 && (
                          <div className="sm" style={{ fontSize: 11 }}>
                            Min. Rp{p.minTransactionAmount.toLocaleString('id-ID')}
                          </div>
                        )}
                      </td>
                      <td style={{ fontVariantNumeric: 'tabular-nums' }}>
                        <b className="gn">
                          {p.discountType === 'percentage'
                            ? `${p.discountValue}%`
                            : `Rp${p.discountValue.toLocaleString('id-ID')}`}
                        </b>
                      </td>
                      <td className="sm" style={{ fontSize: 12 }}>
                        {p.applicablePlans.join(', ').toUpperCase()} ·{' '}
                        {p.applicableCycles.join(', ')}
                      </td>
                      <td style={{ fontVariantNumeric: 'tabular-nums', fontSize: 12.5 }}>
                        <b>{p.currentUses}</b> / {p.maxUses.toLocaleString('id-ID')}
                        <div className="sm" style={{ fontSize: 11 }}>
                          Maks {p.maxUsesPerUser}× / user
                        </div>
                      </td>
                      <td>
                        <span className={`pill ${p.isActive ? 'w' : 'l'}`}>
                          {p.isActive ? 'AKTIF' : 'NONAKTIF'}
                        </span>
                      </td>
                      <td>
                        <div className="row" style={{ justifyContent: 'flex-end', gap: 6 }}>
                          <button
                            type="button"
                            className="btn sec"
                            style={{ padding: '5px 9px', fontSize: 11.5 }}
                            onClick={() => openEditPromo(p)}
                          >
                            <Pencil size={12} /> Edit
                          </button>
                          <button
                            type="button"
                            className="btn sec"
                            style={{ padding: '5px 9px', fontSize: 11.5 }}
                            onClick={() =>
                              void togglePromoCodeActive({
                                promoId: p.id,
                                isActive: !p.isActive,
                              }).then(() =>
                                toast(
                                  `Promo ${p.code} ${!p.isActive ? 'diaktifkan' : 'dinonaktifkan'}.`
                                )
                              )
                            }
                          >
                            {p.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={promoModalOpen}
        onClose={() => setPromoModalOpen(false)}
        title={editingPromoId ? `Edit Kode Promo — ${code}` : 'Buat Kode Promo Baru'}
      >
        <form onSubmit={handleSavePromo} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="grid g2">
            <div className="f" style={{ marginBottom: 0 }}>
              <label>Kode Promo</label>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="RTJPRO25"
                required
              />
            </div>
            <div className="f" style={{ marginBottom: 0 }}>
              <label>Tipe Diskon</label>
              <GlassSelect
                value={discountType}
                options={[
                  { value: 'percentage', label: 'Persentase (%)' },
                  { value: 'fixed', label: 'Nominal Tetap (Rp)' },
                ]}
                onChange={(v) => setDiscountType(v as 'percentage' | 'fixed')}
              />
            </div>
          </div>

          <div className="grid g2">
            <div className="f" style={{ marginBottom: 0 }}>
              <label>{discountType === 'percentage' ? 'Persen Diskon (%)' : 'Nominal Diskon (Rp)'}</label>
              <input
                type="number"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                min={1}
                required
              />
            </div>
            <div className="f" style={{ marginBottom: 0 }}>
              <label>Minimal Transaksi (Rp)</label>
              <input
                type="number"
                value={minTx}
                onChange={(e) => setMinTx(e.target.value)}
                min={0}
              />
            </div>
          </div>

          <div className="grid g2">
            <div className="f" style={{ marginBottom: 0 }}>
              <label>Target Paket</label>
              <GlassSelect
                value={planScope}
                options={[
                  { value: 'both', label: 'Plus & Pro' },
                  { value: 'plus', label: 'Khusus Plus' },
                  { value: 'pro', label: 'Khusus Pro' },
                ]}
                onChange={(v) => setPlanScope(v as 'both' | 'plus' | 'pro')}
              />
            </div>
            <div className="f" style={{ marginBottom: 0 }}>
              <label>Target Siklus</label>
              <GlassSelect
                value={cycleScope}
                options={[
                  { value: 'all', label: 'Bulanan, Tahunan & Lifetime' },
                  { value: 'year_life', label: 'Tahunan & Lifetime' },
                  { value: 'life', label: 'Khusus Lifetime' },
                ]}
                onChange={(v) => setCycleScope(v as 'all' | 'year_life' | 'life')}
              />
            </div>
          </div>

          <div className="grid g2">
            <div className="f" style={{ marginBottom: 0 }}>
              <label>Kuota Global</label>
              <input
                type="number"
                value={maxUses}
                onChange={(e) => setMaxUses(e.target.value)}
                min={1}
                required
              />
            </div>
            <div className="f" style={{ marginBottom: 0 }}>
              <label>Maksimal / User</label>
              <input
                type="number"
                value={maxUsesPerUser}
                onChange={(e) => setMaxUsesPerUser(e.target.value)}
                min={1}
                required
              />
            </div>
          </div>

          <label className="row" style={{ gap: 8, cursor: 'pointer', fontSize: 13 }}>
            <input
              type="checkbox"
              checked={promoActive}
              onChange={(e) => setPromoActive(e.target.checked)}
              style={{ width: 'auto' }}
            />
            <span>Langsung aktifkan kode promo ini</span>
          </label>

          <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn sec" onClick={() => setPromoModalOpen(false)}>
              Batal
            </button>
            <button type="submit" className="btn y" disabled={busy}>
              {busy ? 'Menyimpan...' : 'Simpan Promo'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
