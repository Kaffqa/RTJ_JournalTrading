import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Award, CalendarDays, Eye, Search, User } from 'lucide-react';
import {
  calcAccountStatus,
  canCreateMoreAccounts,
  formatAmount,
  formatMoneySigned2,
  formatTradeDate,
  getAccountLimit,
  sum,
} from '@/core/calc/tradingMath';
import { useAppState } from '@/core/state/AppStateContext';
import { useAuthSession } from '@/core/state/AuthSessionContext';
import type { AccountType, DrawdownType, TradingAccount } from '@/core/types/journal';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { StatCard } from '@/shared/ui/Charts';
import { GlassSelect } from '@/shared/ui/GlassSelect';
import { Modal } from '@/shared/ui/Modal';
import { useToast } from '@/shared/ui/ToastContext';
import { UpgradePromptBanner } from '@/shared/ui/UpgradePromptBanner';

const ACCOUNT_TYPES: AccountType[] = ['Funded Account', 'Evaluation', 'Personal Account', 'Demo'];

export const AccountPage: React.FC = () => {
  const {
    state,
    setActiveAccount,
    saveAccount,
    deleteAccount,
  } = useAppState();
  const { L, lang } = useTranslation();
  const { toast } = useToast();
  const { openCheckout } = useAuthSession();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [confirmDeleteName, setConfirmDeleteName] = useState<string | null>(null);

  // Add/Edit Account modal
  const [editingName, setEditingName] = useState<string | null | undefined>(undefined);
  const [accForm, setAccForm] = useState<{
    name: string;
    bal: string;
    dd: string;
    ddd: string;
    ddType: DrawdownType;
    target: string;
    type: AccountType;
  }>({
    name: '',
    bal: '10000',
    dd: '1000',
    ddd: '0',
    ddType: 'static',
    target: '0',
    type: 'Personal Account',
  });
  const [syncLogOpen, setSyncLogOpen] = useState(false);

  const accountNames = Object.keys(state.ACC);
  const totalPnlAll = useMemo(
    () => sum(accountNames.map((n) => sum(state.ACC[n].t.map((x) => x.pnl)))),
    [accountNames, state.ACC]
  );
  const passedCount = useMemo(
    () => accountNames.filter((n) => calcAccountStatus(state.ACC[n]).st === 'PASSED').length,
    [accountNames, state.ACC]
  );
  const fundedCount = useMemo(
    () => accountNames.filter((n) => state.ACC[n].type === 'Funded Account').length,
    [accountNames, state.ACC]
  );

  const filteredNames = useMemo(() => {
    const q = query.trim().toLowerCase();
    return accountNames.filter((n) => {
      const a = state.ACC[n];
      const matchQ =
        !q || n.toLowerCase().includes(q) || (a.br && a.br.name.toLowerCase().includes(q));
      const matchF =
        filterType === 'all' ||
        (filterType === 'broker' ? !!a.br : filterType === 'manual' ? !a.br : a.type === filterType);
      return matchQ && matchF;
    });
  }, [accountNames, state.ACC, query, filterType]);

  const allSyncLogs = useMemo(() => {
    return accountNames
      .filter((n) => state.ACC[n].br)
      .flatMap((n) => (state.ACC[n].br?.log || []).map((l) => ({ ...l, n })))
      .sort((a, b) => b.t - a.t);
  }, [accountNames, state.ACC]);

  const openAccountModal = (name: string | null) => {
    if (name && state.ACC[name]) {
      const a = state.ACC[name];
      setAccForm({
        name,
        bal: String(a.bal),
        dd: String(a.dd),
        ddd: String(a.ddd || 0),
        ddType: a.ddType || 'static',
        target: String(a.target || 0),
        type: a.type,
      });
    } else {
      setAccForm({
        name: '',
        bal: '10000',
        dd: '1000',
        ddd: '0',
        ddType: 'static',
        target: '0',
        type: 'Personal Account',
      });
    }
    setEditingName(name);
  };

  const handleSaveAccount = async () => {
    const nm = accForm.name.trim();
    const bal = parseFloat(accForm.bal);
    const dd = parseFloat(accForm.dd);
    const ddd = parseFloat(accForm.ddd) || 0;
    const target = parseFloat(accForm.target) || 0;
    if (!nm) return toast(L('Nama akun wajib diisi', 'Account name is required'), 'err');
    if (Number.isNaN(bal) || bal < 0 || Number.isNaN(dd) || dd < 0 || target < 0 || ddd < 0) {
      return toast(L('Balance, drawdown, dan target harus angka valid', 'Balance, drawdown, and target must be valid numbers'), 'err');
    }
    if (nm !== editingName && state.ACC[nm]) {
      return toast(L('Nama akun sudah dipakai', 'Account name already in use'), 'err');
    }
    const existing = editingName ? state.ACC[editingName] : null;
    const payload: TradingAccount = {
      bal,
      dd,
      ddd,
      ddType: accForm.ddType,
      target,
      type: accForm.type,
      t: existing ? existing.t : [],
      br: existing?.br,
    };
    const ok = await saveAccount(editingName || null, nm, payload);
    if (!ok) return;
    setEditingName(undefined);
    toast(L('Akun disimpan', 'Account saved'));
  };

  const userName = state.prof.name || state.prof.user || 'Trader';
  const accountLimit = getAccountLimit(state.settings.plan);
  const canAddAccount = canCreateMoreAccounts(state.settings.plan, accountNames.length);
  const nextPlanForAccounts = state.settings.plan === 'free' ? 'plus' : 'pro';

  const handleOpenCreateAccount = () => {
    if (!canAddAccount) {
      openCheckout(nextPlanForAccounts, 'month');
      return;
    }
    openAccountModal(null);
  };

  return (
    <div>
      <div className="row sp" style={{ marginBottom: 18 }}>
        <h2 className="tw-page-title" style={{ fontSize: 22 }}>
          {L('Ringkasan Akun · ', 'Account Overview · ')}
          {userName}
        </h2>
        <div className="row">
          <button type="button" className="btn sec" onClick={handleOpenCreateAccount}>
            + {L('Akun Manual', 'Manual Account')}
          </button>
          <button type="button" className="btn axn" onClick={() => navigate('/app/broker')}>
            + {L('Tautkan Broker', 'Link Broker')}
          </button>
        </div>
      </div>

      {!canAddAccount && (
        <UpgradePromptBanner
          requiredPlan={nextPlanForAccounts}
          compact
          title={L(
            `Batas Akun Paket ${state.settings.plan === 'free' ? 'Free' : 'Plus'} Tercapai (${accountNames.length}/${accountLimit})`,
            `${state.settings.plan === 'free' ? 'Free' : 'Plus'} Account Limit Reached (${accountNames.length}/${accountLimit})`
          )}
          description={
            state.settings.plan === 'free'
              ? L(
                  'Paket Free mendukung 1 akun trading. Semua akun lama Anda tetap aman dibuka & dicatat, atau upgrade ke Plus (hingga 3 akun) / Pro (tanpa batas).',
                  'Free plan supports 1 trading account. Existing accounts remain usable, or upgrade to Plus (up to 3 accounts) / Pro (unlimited).'
                )
              : L(
                  'Paket Plus mendukung hingga 3 akun trading. Upgrade ke Pro untuk akun tanpa batas.',
                  'Plus plan supports up to 3 trading accounts. Upgrade to Pro for unlimited accounts.'
                )
          }
        />
      )}

      <div className="grid g4" style={{ marginBottom: 14 }}>
        <StatCard
          label="Total P&L"
          value={state.settings.hide ? '••••' : formatMoneySigned2(totalPnlAll, state.cur)}
          tone={totalPnlAll >= 0 ? 'gn' : 'rd'}
        />
        <StatCard label={L('Jumlah Akun', 'Number of Accounts')} value={accountNames.length} />
        <StatCard label={L('Akun Lulus', 'Accounts Passed')} value={passedCount} />
        <StatCard label={L('Akun Funded', 'Funded Accounts')} value={fundedCount} />
      </div>

      <div className="row sp axfl">
        <div className="axs2">
          <Search size={17} style={{ color: 'var(--mu)' }} />
          <input
            placeholder={L('Cari akun', 'Search account')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <GlassSelect
          className="axsel"
          align="right"
          style={{ width: 'auto' }}
          value={filterType}
          options={[
            { value: 'all', label: L('Semua', 'View All') },
            { value: 'broker', label: 'Broker' },
            { value: 'manual', label: 'Manual' },
            ...ACCOUNT_TYPES.map((t) => ({ value: t, label: t })),
          ]}
          onChange={setFilterType}
        />
      </div>

      <div className="grid ge">
        {filteredNames.length ? (
          filteredNames.map((n) => {
            const a = state.ACC[n];
            const st = calcAccountStatus(a);
            return (
              <div key={n} className={`axc ${st.st}`}>
                <div className="row sp" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
                  <div className="axh">
                    <span className="axu">
                      <User size={16} />
                    </span>
                    <b>{n}</b>
                  </div>
                  <div className="axb">
                    <span className="axp">{a.br ? a.br.name.toUpperCase() : 'MANUAL'}</span>
                    <span className={`axs ${st.st}`}>{st.st}</span>
                  </div>
                </div>
                <div className="axm row" style={{ gap: 6 }}>
                  <Award size={13} /> {L('Tipe', 'Type')}: <b>{a.type}</b>
                </div>
                <div className="axm row" style={{ gap: 6 }}>
                  <CalendarDays size={13} /> {L('Dimulai', 'Started')}:{' '}
                  <b>{st.sd && st.sd !== '–' ? formatTradeDate(st.sd, state.settings.df) : st.sd}</b>
                </div>
                <div className="axg">
                  <div>
                    <span>STARTING BALANCE</span>
                    <b>{state.settings.hide ? '••••' : formatAmount(a.bal, state.cur)}</b>
                  </div>
                  <div>
                    <span>EQUITY</span>
                    <b>{state.settings.hide ? '••••' : formatAmount(Math.round(st.eq * 100) / 100, state.cur)}</b>
                  </div>
                  <div>
                    <span>TOTAL P&amp;L</span>
                    <b className={st.pnl >= 0 ? 'gn' : 'rd'}>
                      {state.settings.hide ? '••••' : formatMoneySigned2(st.pnl, state.cur)}
                    </b>
                  </div>
                </div>
                <div className="axa">
                  <button
                    type="button"
                    className="btn sec"
                    onClick={() => (a.br ? navigate('/app/broker') : openAccountModal(n))}
                  >
                    {a.br
                      ? L('DETAIL KONEKSI', 'CONNECTION')
                      : L('EDIT AKUN', 'EDIT ACCOUNT')}
                  </button>
                  <button
                    type="button"
                    className="btn y"
                    onClick={() => {
                      setActiveAccount(n);
                      navigate('/app/dashboard');
                    }}
                  >
                    <Eye size={14} /> {L('BUKA DASHBOARD', 'VIEW DASHBOARD')}
                  </button>
                </div>
              </div>
            );
          })
        ) : (
          <div className="card empty" style={{ gridColumn: '1 / -1' }}>
            <p>{L('Tidak ada akun yang cocok.', 'No matching accounts.')}</p>
          </div>
        )}
      </div>

      <div style={{ marginTop: 14 }}>
        <button type="button" className="ib" onClick={() => setSyncLogOpen(true)}>
          {L('Riwayat sinkronisasi', 'Sync history')}
        </button>
      </div>

      {/* Add / Edit Account Modal */}
      <Modal open={editingName !== undefined} onClose={() => setEditingName(undefined)}>
        <div className="row sp" style={{ marginBottom: 14 }}>
          <b style={{ fontSize: 17 }}>
            {editingName ? L('Edit Akun', 'Edit Account') : L('Tambah Akun', 'Add Account')}
          </b>
          <button type="button" className="ib" onClick={() => setEditingName(undefined)}>
            ✕
          </button>
        </div>
        <div className="f">
          <label>{L('Nama Akun', 'Account Name')}</label>
          <input
            value={accForm.name}
            placeholder={L('mis. Apex 50K', 'e.g. Apex 50K')}
            onChange={(e) => setAccForm((p) => ({ ...p, name: e.target.value }))}
          />
        </div>
        <div className="grid ge">
          <div className="f">
            <label>{L('Balance Awal', 'Starting Balance')}</label>
            <input
              inputMode="decimal"
              value={accForm.bal}
              onChange={(e) => setAccForm((p) => ({ ...p, bal: e.target.value }))}
            />
          </div>
          <div className="f">
            <label>Max Drawdown (limit)</label>
            <input
              inputMode="decimal"
              value={accForm.dd}
              onChange={(e) => setAccForm((p) => ({ ...p, dd: e.target.value }))}
            />
          </div>
        </div>
        <div className="grid ge">
          <div className="f">
            <label>{L('Tipe Drawdown', 'Drawdown Type')}</label>
            <GlassSelect
              value={accForm.ddType}
              options={[
                { value: 'static', label: L('Static (tetap dari balance awal)', 'Static (fixed from starting balance)') },
                { value: 'trailing', label: L('Trailing (ikut equity tertinggi)', 'Trailing (follows highest equity)') },
              ]}
              onChange={(v) => setAccForm((p) => ({ ...p, ddType: v as DrawdownType }))}
            />
          </div>
          <div className="f">
            <label>Target Profit</label>
            <input
              inputMode="decimal"
              value={accForm.target}
              placeholder={L('0 = tanpa target', '0 = no target')}
              onChange={(e) => setAccForm((p) => ({ ...p, target: e.target.value }))}
            />
          </div>
        </div>
        <div className="f">
          <label>{L('Daily Drawdown (limit harian)', 'Daily Drawdown (daily limit)')}</label>
          <input
            inputMode="decimal"
            value={accForm.ddd}
            placeholder={L('0 = tanpa limit', '0 = no limit')}
            onChange={(e) => setAccForm((p) => ({ ...p, ddd: e.target.value }))}
          />
        </div>
        <div className="f">
          <label>{L('Tipe Akun', 'Account Type')}</label>
          <GlassSelect
            value={accForm.type}
            options={ACCOUNT_TYPES}
            onChange={(v) => setAccForm((p) => ({ ...p, type: v as AccountType }))}
          />
        </div>
        <div className="row">
          <button type="button" className="btn y" onClick={handleSaveAccount}>
            {L('Simpan', 'Save')}
          </button>
          {editingName && (
            <button
              type="button"
              className="btn dg"
              onClick={() => {
                if (accountNames.length < 2) {
                  return toast(L('Minimal harus ada 1 akun', 'At least 1 account is required'), 'err');
                }
                setConfirmDeleteName(editingName);
              }}
            >
              {L('Hapus Akun', 'Delete Account')}
            </button>
          )}
          <button type="button" className="btn sec" onClick={() => setEditingName(undefined)}>
            {L('Batal', 'Cancel')}
          </button>
        </div>
      </Modal>

      {/* Confirm Delete Account Modal */}
      <Modal open={confirmDeleteName !== null} onClose={() => setConfirmDeleteName(null)}>
        {confirmDeleteName && (
          <div>
            <b style={{ fontSize: 17 }}>
              {L(`Hapus akun "${confirmDeleteName}"?`, `Delete account "${confirmDeleteName}"?`)}
            </b>
            <p className="sm" style={{ margin: '8px 0 16px' }}>
              {L(
                'Seluruh trade pada akun ini akan dihapus permanen dari cloud Convex.',
                'All trades inside this account will be permanently deleted from Convex cloud.'
              )}
            </p>
            <div className="row">
              <button
                type="button"
                className="btn dg"
                onClick={() => {
                  deleteAccount(confirmDeleteName);
                  setConfirmDeleteName(null);
                  setEditingName(undefined);
                  toast(L('Akun dihapus', 'Account deleted'));
                }}
              >
                {L('Ya, Hapus Akun', 'Yes, Delete Account')}
              </button>
              <button
                type="button"
                className="btn sec"
                onClick={() => setConfirmDeleteName(null)}
              >
                {L('Batal', 'Cancel')}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Sync Logs Modal */}
      <Modal open={syncLogOpen} onClose={() => setSyncLogOpen(false)} size="wide">
        <div className="row sp" style={{ marginBottom: 12 }}>
          <b style={{ fontSize: 17 }}>{L('Riwayat sinkronisasi', 'Sync history')}</b>
          <button type="button" className="ib" onClick={() => setSyncLogOpen(false)}>
            ✕
          </button>
        </div>
        {allSyncLogs.length ? (
          allSyncLogs.map((l, idx) => (
            <div
              key={idx}
              className="row sp"
              style={{ padding: '9px 0', borderBottom: '1px solid var(--bd)' }}
            >
              <span>
                <span className="gn">●</span> {l.n} · {l.m}
              </span>
              <span className="sm">
                {new Date(l.t).toLocaleString(lang === 'en' ? 'en-US' : 'id-ID')}
              </span>
            </div>
          ))
        ) : (
          <p className="sm">
            {L(
              'Belum ada aktivitas. Tautkan broker untuk memulai.',
              'No activity yet. Link a broker to get started.'
            )}
          </p>
        )}
      </Modal>
    </div>
  );
};
