import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from 'convex/react';
import {
  ArrowRight,
  CreditCard,
  HardDrive,
  Headset,
  Loader2,
  Megaphone,
  Ticket,
  Wrench,
} from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import { StatCard } from '@/shared/ui/Charts';

function formatIdr(n: number): string {
  return `Rp${Math.round(n).toLocaleString('id-ID')}`;
}

export const AdminOverviewTab: React.FC = () => {
  const navigate = useNavigate();
  const metrics = useQuery(api.admin.getOverviewMetrics, {});

  if (!metrics) {
    return (
      <div className="empty" style={{ padding: 60 }}>
        <Loader2 size={22} className="spin" style={{ marginBottom: 8 }} />
        <div>Memuat ringkasan SaaS...</div>
      </div>
    );
  }

  const totalPlanUsers = Math.max(1, metrics.totalUsers);
  const freePct = Math.round((metrics.planBreakdown.free / totalPlanUsers) * 100);
  const plusPct = Math.round((metrics.planBreakdown.plus / totalPlanUsers) * 100);
  const proPct = Math.round((metrics.planBreakdown.pro / totalPlanUsers) * 100);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="grid g4">
        <StatCard
          label="Total Pengguna"
          value={metrics.totalUsers.toLocaleString('id-ID')}
          badge={`Aktif 7h: ${metrics.active7dCount} · Susp: ${metrics.suspendedCount}`}
          badgeTone="ac"
        />
        <StatCard
          label="Revenue Bulan Ini"
          value={formatIdr(metrics.monthRevenueIdr)}
          tone="gn"
          badge={`Total: ${formatIdr(metrics.totalRevenueIdr)}`}
          badgeTone="gn"
        />
        <StatCard
          label="Support Inbox"
          value={String(metrics.support.unreadMessages)}
          tone={metrics.support.unreadMessages > 0 ? 'rd' : undefined}
          badge={`Open: ${metrics.support.openThreads} / ${metrics.support.totalThreads}`}
          badgeTone={metrics.support.unreadMessages > 0 ? 'rd' : 'ac'}
        />
        <StatCard
          label="Slot Founder Rp699K"
          value={`${metrics.founderSlotsLeft}/100`}
          badge={`${metrics.activePromoCount} promo aktif`}
          badgeTone="yl"
        />
      </div>

      <div className="grid g2">
        <div className="card" style={{ padding: 20 }}>
          <div className="row sp" style={{ marginBottom: 14 }}>
            <div>
              <div className="lab">DISTRIBUSI PAKET AKTIF</div>
              <h3 style={{ margin: '4px 0 0', fontSize: 16 }}>Konversi Free, Plus & Pro</h3>
            </div>
            <button
              type="button"
              className="btn sec"
              style={{ padding: '6px 11px', fontSize: 12 }}
              onClick={() => navigate('/admin/users')}
            >
              Kelola User <ArrowRight size={13} />
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {[
              { label: 'Free', count: metrics.planBreakdown.free, pct: freePct, cls: '' },
              { label: 'Plus', count: metrics.planBreakdown.plus, pct: plusPct, cls: 'gn' },
              {
                label: 'Pro (termasuk Lifetime & Admin)',
                count: metrics.planBreakdown.pro,
                pct: proPct,
                cls: 'gn',
              },
            ].map((row) => (
              <div key={row.label}>
                <div className="row sp" style={{ fontSize: 13, marginBottom: 5 }}>
                  <span>{row.label}</span>
                  <b className={row.cls} style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {row.count} user ({row.pct}%)
                  </b>
                </div>
                <div
                  style={{
                    height: 8,
                    borderRadius: 999,
                    background: 'rgba(255,255,255,0.06)',
                    overflow: 'hidden',
                    border: '1px solid var(--bd-1)',
                  }}
                >
                  <div
                    style={{
                      width: `${Math.min(100, row.pct)}%`,
                      height: '100%',
                      background:
                        row.cls === 'gn' ? 'var(--gn)' : 'rgba(255,255,255,0.38)',
                      borderRadius: 999,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card" style={{ padding: 20 }}>
          <div className="row sp" style={{ marginBottom: 14 }}>
            <div>
              <div className="lab">KESEHATAN SISTEM & GATEWAY</div>
              <h3 style={{ margin: '4px 0 0', fontSize: 16 }}>Status Operasional Real-Time</h3>
            </div>
            <button
              type="button"
              className="btn sec"
              style={{ padding: '6px 11px', fontSize: 12 }}
              onClick={() => navigate('/admin/system')}
            >
              Pengaturan Sistem <ArrowRight size={13} />
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
            <div className="row sp">
              <span className="row" style={{ gap: 8 }}>
                <CreditCard size={15} /> Gateway Midtrans
              </span>
              <span className={`pill ${metrics.gatewayConfigured ? 'w' : 'l'}`}>
                {metrics.gatewayConfigured
                  ? metrics.isMidtransProduction
                    ? 'Production Aktif'
                    : 'Sandbox Aktif'
                  : 'Server Key Kosong'}
              </span>
            </div>

            <div className="row sp">
              <span className="row" style={{ gap: 8 }}>
                <Headset size={15} /> Status Live Support
              </span>
              <span className={`pill ${metrics.supportOnline ? 'w' : ''}`}>
                {metrics.supportOnline ? 'Online' : 'Offline'}
              </span>
            </div>

            <div className="row sp">
              <span className="row" style={{ gap: 8 }}>
                <Wrench size={15} /> Mode Maintenance
              </span>
              <span className={`pill ${metrics.maintenanceMode ? 'l' : 'w'}`}>
                {metrics.maintenanceMode ? 'AKTIF (User Terkunci)' : 'Normal'}
              </span>
            </div>

            <div className="row sp">
              <span className="row" style={{ gap: 8 }}>
                <Megaphone size={15} /> Pengumuman Global Aktif
              </span>
              <b>{metrics.activeAnnouncementCount} banner</b>
            </div>

            <div className="row sp">
              <span className="row" style={{ gap: 8 }}>
                <HardDrive size={15} /> Total File Cloud Storage
              </span>
              <b>{metrics.storageFileCount} file</b>
            </div>

            <div className="row sp">
              <span className="row" style={{ gap: 8 }}>
                <CreditCard size={15} /> Transaksi Midtrans
              </span>
              <span className="sm" style={{ fontVariantNumeric: 'tabular-nums' }}>
                <b className="gn">{metrics.payments.paid}</b> lunas ·{' '}
                <b>{metrics.payments.pending}</b> pending ·{' '}
                <b className="rd">{metrics.payments.failed + metrics.payments.expired}</b> gagal/expired
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid g3">
        <button
          type="button"
          className="card"
          style={{ padding: 16, textAlign: 'left', cursor: 'pointer', color: 'var(--tx)' }}
          onClick={() => navigate('/admin/support')}
        >
          <div className="row sp">
            <Headset size={18} className="gn" />
            <ArrowRight size={15} />
          </div>
          <h4 style={{ margin: '10px 0 4px', fontSize: 14.5 }}>Buka Support Inbox</h4>
          <p className="sm" style={{ margin: 0, fontSize: 12 }}>
            Balas keluhan & pertanyaan user secara real-time lengkap dengan konteks transaksi.
          </p>
        </button>

        <button
          type="button"
          className="card"
          style={{ padding: 16, textAlign: 'left', cursor: 'pointer', color: 'var(--tx)' }}
          onClick={() => navigate('/admin/transactions')}
        >
          <div className="row sp">
            <CreditCard size={18} />
            <ArrowRight size={15} />
          </div>
          <h4 style={{ margin: '10px 0 4px', fontSize: 14.5 }}>Audit & Sync Transaksi</h4>
          <p className="sm" style={{ margin: 0, fontSize: 12 }}>
            Periksa pembayaran Midtrans tertunda, jalankan sync manual, atau aktivasi darurat.
          </p>
        </button>

        <button
          type="button"
          className="card"
          style={{ padding: 16, textAlign: 'left', cursor: 'pointer', color: 'var(--tx)' }}
          onClick={() => navigate('/admin/grants')}
        >
          <div className="row sp">
            <Ticket size={18} />
            <ArrowRight size={15} />
          </div>
          <h4 style={{ margin: '10px 0 4px', fontSize: 14.5 }}>Akses Gratis & Promo</h4>
          <p className="sm" style={{ margin: 0, fontSize: 12 }}>
            Berikan paket Plus/Pro gratis untuk KOL/kompensasi atau atur kode promo aktif.
          </p>
        </button>
      </div>
    </div>
  );
};
