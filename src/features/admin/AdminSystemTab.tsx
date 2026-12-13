import React, { useEffect, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import {
  FileClock,
  Loader2,
  Megaphone,
  Pencil,
  Plus,
  Save,
  Trash2,
  Wrench,
} from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { GlassSelect } from '@/shared/ui/GlassSelect';
import { Modal } from '@/shared/ui/Modal';
import { useToast } from '@/shared/ui/ToastContext';

export const AdminSystemTab: React.FC = () => {
  const { toast } = useToast();
  const [subTab, setSubTab] = useState<'announcements' | 'maintenance' | 'audit'>('announcements');

  const announcements = useQuery(api.admin.listAnnouncements, {});
  const sysSettings = useQuery(api.admin.getSystemSettings, {});
  const auditLogs = useQuery(api.admin.listAuditLogs, {});

  const upsertAnnouncement = useMutation(api.admin.upsertAnnouncement);
  const deleteAnnouncement = useMutation(api.admin.deleteAnnouncement);
  const updateSystemSettings = useMutation(api.admin.updateSystemSettings);

  // Maintenance & support settings form
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState('');
  const [supportOnline, setSupportOnline] = useState(true);
  const [supportHoursText, setSupportHoursText] = useState('');
  const [savingSys, setSavingSys] = useState(false);

  useEffect(() => {
    if (!sysSettings) return;
    setMaintenanceMode(sysSettings.maintenanceMode);
    setMaintenanceMessage(sysSettings.maintenanceMessage);
    setSupportOnline(sysSettings.supportOnline);
    setSupportHoursText(sysSettings.supportHoursText);
  }, [sysSettings]);

  // Announcement modal
  const [annOpen, setAnnOpen] = useState(false);
  const [editingAnnId, setEditingAnnId] = useState<Id<'systemAnnouncements'> | undefined>(undefined);
  const [annTitle, setAnnTitle] = useState('');
  const [annMsg, setAnnMsg] = useState('');
  const [annVariant, setAnnVariant] = useState<'info' | 'promo' | 'warning'>('info');
  const [annTarget, setAnnTarget] = useState<'all' | 'free' | 'plus' | 'pro'>('all');
  const [annCtaAction, setAnnCtaAction] = useState<'none' | 'upgrade' | 'support' | 'url'>('none');
  const [annCtaLabel, setAnnCtaLabel] = useState('');
  const [annCtaUrl, setAnnCtaUrl] = useState('');
  const [annActive, setAnnActive] = useState(true);
  const [savingAnn, setSavingAnn] = useState(false);

  const openNewAnn = () => {
    setEditingAnnId(undefined);
    setAnnTitle('');
    setAnnMsg('');
    setAnnVariant('info');
    setAnnTarget('all');
    setAnnCtaAction('none');
    setAnnCtaLabel('');
    setAnnCtaUrl('');
    setAnnActive(true);
    setAnnOpen(true);
  };

  const openEditAnn = (a: NonNullable<typeof announcements>[number]) => {
    setEditingAnnId(a.id);
    setAnnTitle(a.title);
    setAnnMsg(a.message);
    setAnnVariant(a.variant);
    setAnnTarget((a.targetPlans[0] as 'all' | 'free' | 'plus' | 'pro') || 'all');
    setAnnCtaAction(a.ctaAction);
    setAnnCtaLabel(a.ctaLabel);
    setAnnCtaUrl(a.ctaUrl);
    setAnnActive(a.isActive);
    setAnnOpen(true);
  };

  const handleSaveAnn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingAnn) return;
    setSavingAnn(true);
    try {
      await upsertAnnouncement({
        announcementId: editingAnnId,
        title: annTitle,
        message: annMsg,
        variant: annVariant,
        targetPlans: [annTarget],
        ctaAction: annCtaAction,
        ctaLabel: annCtaAction === 'none' ? undefined : annCtaLabel,
        ctaUrl: annCtaAction === 'url' ? annCtaUrl : undefined,
        isActive: annActive,
      });
      toast(editingAnnId ? 'Pengumuman diperbarui.' : 'Pengumuman global diterbitkan.');
      setAnnOpen(false);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menyimpan pengumuman.', 'err');
    } finally {
      setSavingAnn(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingSys) return;
    setSavingSys(true);
    try {
      await updateSystemSettings({
        maintenanceMode,
        maintenanceMessage,
        supportOnline,
        supportHoursText,
      });
      toast('Pengaturan sistem & status support disimpan real-time.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.', 'err');
    } finally {
      setSavingSys(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="row sp" style={{ gap: 10, flexWrap: 'wrap' }}>
        <div className="seg">
          <button
            type="button"
            className={subTab === 'announcements' ? 'on' : ''}
            onClick={() => setSubTab('announcements')}
          >
            <Megaphone size={14} /> Pengumuman Global
          </button>
          <button
            type="button"
            className={subTab === 'maintenance' ? 'on' : ''}
            onClick={() => setSubTab('maintenance')}
          >
            <Wrench size={14} /> Maintenance & Support
          </button>
          <button
            type="button"
            className={subTab === 'audit' ? 'on' : ''}
            onClick={() => setSubTab('audit')}
          >
            <FileClock size={14} /> Audit Log Admin
          </button>
        </div>

        {subTab === 'announcements' && (
          <button type="button" className="btn y" onClick={openNewAnn}>
            <Plus size={14} /> Buat Pengumuman
          </button>
        )}
      </div>

      {subTab === 'announcements' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th>PENGUMUMAN</th>
                  <th>VARIAN & TARGET</th>
                  <th>CTA</th>
                  <th>STATUS</th>
                  <th style={{ textAlign: 'right' }}>AKSI</th>
                </tr>
              </thead>
              <tbody>
                {!announcements ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: 28 }}>
                      <Loader2 size={18} className="spin" />
                    </td>
                  </tr>
                ) : announcements.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: 28 }}>
                      <span className="sm">Belum ada pengumuman global.</span>
                    </td>
                  </tr>
                ) : (
                  announcements.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <b style={{ fontSize: 13 }}>{a.title}</b>
                        <div className="sm" style={{ fontSize: 12, marginTop: 2 }}>{a.message}</div>
                      </td>
                      <td style={{ fontSize: 12 }}>
                        <span className={`pill ${a.variant === 'warning' ? 'l' : a.variant === 'promo' ? 'w' : ''}`}>
                          {a.variant.toUpperCase()}
                        </span>{' '}
                        <span className="sm">({a.targetPlans.join(', ').toUpperCase()})</span>
                      </td>
                      <td className="sm" style={{ fontSize: 12 }}>
                        {a.ctaAction === 'none' ? '—' : `${a.ctaLabel} (${a.ctaAction})`}
                      </td>
                      <td>
                        <span className={`pill ${a.isActive ? 'w' : 'l'}`}>
                          {a.isActive ? 'AKTIF' : 'NONAKTIF'}
                        </span>
                      </td>
                      <td>
                        <div className="row" style={{ justifyContent: 'flex-end', gap: 6 }}>
                          <button
                            type="button"
                            className="btn sec"
                            style={{ padding: '5px 9px', fontSize: 11.5 }}
                            onClick={() => openEditAnn(a)}
                          >
                            <Pencil size={12} /> Edit
                          </button>
                          <button
                            type="button"
                            className="btn sec"
                            style={{ padding: '5px 9px', fontSize: 11.5 }}
                            onClick={() =>
                              void deleteAnnouncement({ announcementId: a.id }).then(() =>
                                toast('Pengumuman dihapus.')
                              )
                            }
                          >
                            <Trash2 size={12} /> Hapus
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

      {subTab === 'maintenance' && (
        <form className="card" style={{ padding: 20, maxWidth: 680 }} onSubmit={handleSaveSettings}>
          <div className="lab" style={{ marginBottom: 14 }}>KONTROL PEMELIHARAAN & LIVE SUPPORT</div>

          <div className="f">
            <label className="row" style={{ gap: 10, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={maintenanceMode}
                onChange={(e) => setMaintenanceMode(e.target.checked)}
                style={{ width: 'auto' }}
              />
              <span>
                <b>Aktifkan Mode Maintenance</b> (User biasa melihat layar pemeliharaan; Super Admin tetap bebas masuk)
              </span>
            </label>
          </div>

          <div className="f">
            <label>Pesan Mode Maintenance</label>
            <textarea
              rows={2}
              value={maintenanceMessage}
              onChange={(e) => setMaintenanceMessage(e.target.value)}
            />
          </div>

          <div style={{ height: 1, background: 'var(--bd-1)', margin: '16px 0' }} />

          <div className="f">
            <label className="row" style={{ gap: 10, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={supportOnline}
                onChange={(e) => setSupportOnline(e.target.checked)}
                style={{ width: 'auto' }}
              />
              <span>
                <b>Status Support Online</b> (Menampilkan indikator titik hijau di Floating Support Chat user)
              </span>
            </label>
          </div>

          <div className="f">
            <label>Jam Operasional Support</label>
            <input
              value={supportHoursText}
              onChange={(e) => setSupportHoursText(e.target.value)}
              placeholder="Senin - Minggu · 09:00 - 21:00 WIB"
            />
          </div>

          <button type="submit" className="btn y" disabled={savingSys}>
            <Save size={14} /> {savingSys ? 'Menyimpan...' : 'Simpan Pengaturan Sistem'}
          </button>
        </form>
      )}

      {subTab === 'audit' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th>WAKTU</th>
                  <th>ADMIN</th>
                  <th>AKSI</th>
                  <th>RINGKASAN</th>
                </tr>
              </thead>
              <tbody>
                {!auditLogs ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', padding: 28 }}>
                      <Loader2 size={18} className="spin" />
                    </td>
                  </tr>
                ) : auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', padding: 28 }}>
                      <span className="sm">Belum ada aktivitas tercatat di Audit Log.</span>
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="sm" style={{ fontSize: 11.5, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                        {new Date(l.createdAt).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td style={{ fontSize: 12.5 }}>{l.adminEmail}</td>
                      <td>
                        <span className="pill" style={{ fontSize: 10.5 }}>{l.action}</span>
                      </td>
                      <td style={{ fontSize: 12.5 }}>{l.summary}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={annOpen}
        onClose={() => setAnnOpen(false)}
        title={editingAnnId ? 'Edit Pengumuman Global' : 'Buat Pengumuman Global'}
      >
        <form onSubmit={handleSaveAnn} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="f" style={{ marginBottom: 0 }}>
            <label>Judul Singkat</label>
            <input
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Update Fitur / Promo Spesial"
              required
            />
          </div>
          <div className="f" style={{ marginBottom: 0 }}>
            <label>Isi Pesan</label>
            <textarea
              rows={2}
              value={annMsg}
              onChange={(e) => setAnnMsg(e.target.value)}
              placeholder="Tulis isi pengumuman untuk pengguna..."
              required
            />
          </div>
          <div className="grid g2">
            <div className="f" style={{ marginBottom: 0 }}>
              <label>Varian Banner</label>
              <GlassSelect
                value={annVariant}
                options={[
                  { value: 'info', label: 'Info (Netral)' },
                  { value: 'promo', label: 'Promo (Emerald)' },
                  { value: 'warning', label: 'Peringatan (Penting)' },
                ]}
                onChange={(v) => setAnnVariant(v as 'info' | 'promo' | 'warning')}
              />
            </div>
            <div className="f" style={{ marginBottom: 0 }}>
              <label>Target Audiens</label>
              <GlassSelect
                value={annTarget}
                options={[
                  { value: 'all', label: 'Semua User' },
                  { value: 'free', label: 'Khusus Free' },
                  { value: 'plus', label: 'Khusus Plus' },
                  { value: 'pro', label: 'Khusus Pro' },
                ]}
                onChange={(v) => setAnnTarget(v as 'all' | 'free' | 'plus' | 'pro')}
              />
            </div>
          </div>
          <div className="grid g2">
            <div className="f" style={{ marginBottom: 0 }}>
              <label>Aksi Tombol CTA</label>
              <GlassSelect
                value={annCtaAction}
                options={[
                  { value: 'none', label: 'Tanpa Tombol' },
                  { value: 'upgrade', label: 'Buka Modal Upgrade' },
                  { value: 'support', label: 'Buka Support Chat' },
                  { value: 'url', label: 'Buka Tautan URL' },
                ]}
                onChange={(v) => setAnnCtaAction(v as 'none' | 'upgrade' | 'support' | 'url')}
              />
            </div>
            {annCtaAction !== 'none' && (
              <div className="f" style={{ marginBottom: 0 }}>
                <label>Teks Tombol CTA</label>
                <input
                  value={annCtaLabel}
                  onChange={(e) => setAnnCtaLabel(e.target.value)}
                  placeholder="Upgrade Sekarang"
                  required
                />
              </div>
            )}
          </div>
          {annCtaAction === 'url' && (
            <div className="f" style={{ marginBottom: 0 }}>
              <label>URL Tujuan</label>
              <input
                type="url"
                value={annCtaUrl}
                onChange={(e) => setAnnCtaUrl(e.target.value)}
                placeholder="https://..."
                required
              />
            </div>
          )}
          <label className="row" style={{ gap: 8, cursor: 'pointer', fontSize: 13 }}>
            <input
              type="checkbox"
              checked={annActive}
              onChange={(e) => setAnnActive(e.target.checked)}
              style={{ width: 'auto' }}
            />
            <span>Tampilkan pengumuman sekarang</span>
          </label>
          <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn sec" onClick={() => setAnnOpen(false)}>
              Batal
            </button>
            <button type="submit" className="btn y" disabled={savingAnn}>
              {savingAnn ? 'Menyimpan...' : 'Simpan Pengumuman'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
