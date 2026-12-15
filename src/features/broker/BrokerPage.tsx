import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAction, useMutation, useQuery } from 'convex/react';
import {
  Activity,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  FolderUp,
  Info,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  RefreshCw,
  Trash2,
  Webhook,
} from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import {
  filterDuplicateTrades,
  mapRawTradeToTrade,
  parseBrokerStatementFile,
} from '@/core/calc/csvParser';
import { canCreateMoreAccounts, hasPlanAccess } from '@/core/calc/tradingMath';
import { useAppState } from '@/core/state/AppStateContext';
import { useAuthSession } from '@/core/state/AuthSessionContext';
import type { AccountType } from '@/core/types/journal';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { GlassSelect } from '@/shared/ui/GlassSelect';
import { Modal } from '@/shared/ui/Modal';
import { useToast } from '@/shared/ui/ToastContext';
import { UpgradePromptBanner } from '@/shared/ui/UpgradePromptBanner';
import { BROKER_PLATFORM_GUIDES, CSV_EXPORT_GUIDES } from './brokerGuideData';
import {
  buildCTraderCbotSource,
  buildMt4EaSource,
  buildMt5EaSource,
  downloadTextFile,
} from './brokerScripts';

interface BrokerPlatform {
  name: string;
  ab: string;
  color: string;
  mode: 'webhook' | 'api' | 'csv';
  badge: string;
  domain: string;
  hintId: string;
  hintEn: string;
}

const BROKER_PLATFORMS: BrokerPlatform[] = [
  {
    name: 'MT5',
    ab: 'M5',
    color: '#2f6fbf',
    mode: 'webhook',
    badge: 'EA Webhook',
    domain: 'metatrader5.com',
    hintId: 'Real-time 0 detik via EA .mq5 gratis',
    hintEn: 'Real-time push via free .mq5 EA',
  },
  {
    name: 'MT4',
    ab: 'M4',
    color: '#2f6fbf',
    mode: 'webhook',
    badge: 'EA Webhook',
    domain: 'metatrader4.com',
    hintId: 'Real-time via EA .mq4 gratis',
    hintEn: 'Real-time push via free .mq4 EA',
  },
  {
    name: 'cTrader',
    ab: 'cT',
    color: '#c9302c',
    mode: 'webhook',
    badge: 'cBot Webhook',
    domain: 'ctrader.com',
    hintId: 'Real-time via cBot .cs gratis',
    hintEn: 'Real-time push via free .cs cBot',
  },
  {
    name: 'Binance',
    ab: 'Bn',
    color: '#b8901a',
    mode: 'api',
    badge: 'Read-Only API',
    domain: 'binance.com',
    hintId: 'Direct API Key Read-Only + Auto-Sync 30m',
    hintEn: 'Direct Read-Only API + 30m Auto-Sync',
  },
  {
    name: 'Bybit',
    ab: 'By',
    color: '#444',
    mode: 'api',
    badge: 'Read-Only API',
    domain: 'bybit.com',
    hintId: 'Direct API v5 Closed PnL + Auto-Sync 30m',
    hintEn: 'Direct API v5 Closed PnL + 30m Auto-Sync',
  },
  {
    name: 'Kraken',
    ab: 'Kr',
    color: '#5741d9',
    mode: 'api',
    badge: 'Read-Only API',
    domain: 'kraken.com',
    hintId: 'Direct API TradesHistory + Auto-Sync 30m',
    hintEn: 'Direct API TradesHistory + 30m Auto-Sync',
  },
  {
    name: 'Bitunix',
    ab: 'Bx',
    color: '#5a9a1a',
    mode: 'api',
    badge: 'Read-Only API',
    domain: 'bitunix.com',
    hintId: 'Direct API History + Auto-Sync 30m',
    hintEn: 'Direct API History + 30m Auto-Sync',
  },
  {
    name: 'Interactive Brokers',
    ab: 'IB',
    color: '#b31b1b',
    mode: 'api',
    badge: 'IBKR Flex',
    domain: 'interactivebrokers.com',
    hintId: 'Flex Web Service Token + Query ID (Gratis)',
    hintEn: 'Free Flex Web Service Token + Query ID',
  },
  {
    name: 'TradingView',
    ab: 'TV',
    color: '#2b2b33',
    mode: 'csv',
    badge: 'CSV / HTML',
    domain: 'tradingview.com',
    hintId: 'Impor riwayat eksekusi CSV/HTML',
    hintEn: 'Import execution history CSV/HTML',
  },
  {
    name: 'MatchTrader',
    ab: 'MT',
    color: '#0e8a8a',
    mode: 'csv',
    badge: 'CSV / HTML',
    domain: 'match-trader.com',
    hintId: 'Impor statement CSV/HTML prop firm',
    hintEn: 'Import prop firm CSV/HTML statement',
  },
  {
    name: 'TradeLocker',
    ab: 'TL',
    color: '#2b2b33',
    mode: 'csv',
    badge: 'CSV / HTML',
    domain: 'tradelocker.com',
    hintId: 'Impor statement CSV/HTML',
    hintEn: 'Import CSV/HTML statement',
  },
  {
    name: 'Coinbase',
    ab: 'Cb',
    color: '#1652f0',
    mode: 'csv',
    badge: 'CSV / HTML',
    domain: 'coinbase.com',
    hintId: 'Impor riwayat ekspor CSV',
    hintEn: 'Import CSV statement export',
  },
];

function getConvexWebhookUrl(): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const site = (env?.VITE_CONVEX_SITE_URL || '').trim().replace(/\/+$/, '');
  if (site) return `${site}/webhooks/broker-sync`;
  const cloud = (env?.VITE_CONVEX_URL || '').trim().replace(/\/+$/, '');
  if (cloud.includes('.convex.cloud')) {
    return `${cloud.replace('.convex.cloud', '.convex.site')}/webhooks/broker-sync`;
  }
  return 'https://YOUR-CONVEX-DEPLOYMENT.convex.site/webhooks/broker-sync';
}

function parseErr(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'data' in err) {
    const data = (err as { data?: { message?: string } }).data;
    if (data?.message) return data.message;
  }
  return err instanceof Error ? err.message : fallback;
}

const BrokerIconBadge: React.FC<{ platform: BrokerPlatform; big?: boolean }> = ({
  platform,
  big = false,
}) => {
  const [hasLogo, setHasLogo] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <span
      className={`bi ${big ? 'big' : ''} ${hasLogo ? 'hasl' : ''}`}
      style={{ background: platform.color }}
    >
      {platform.ab}
      {!failed && (
        <img
          className="bli"
          src={`https://www.google.com/s2/favicons?domain=${platform.domain}&sz=128`}
          alt={platform.name}
          onLoad={() => setHasLogo(true)}
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
};

export const BrokerPage: React.FC = () => {
  const {
    state,
    setActiveAccount,
    saveAccount,
    appendTradesToAccount,
  } = useAppState();
  const { L } = useTranslation();
  const { toast } = useToast();
  const { openCheckout } = useAuthSession();
  const navigate = useNavigate();

  const canImportCsv = hasPlanAccess(state.settings, 'plus');
  const canAutoSync = hasPlanAccess(state.settings, 'pro');

  const brokerData = useQuery(api.brokerSync.listMyBrokerConnections, {});
  const createWebhookConn = useMutation(api.brokerSync.createWebhookConnection);
  const saveApiConn = useAction(api.brokerSync.saveApiBrokerConnection);
  const syncConnNow = useAction(api.brokerSync.syncBrokerConnectionNow);
  const toggleAutoSyncMut = useMutation(api.brokerSync.toggleBrokerAutoSync);
  const disconnectConnMut = useMutation(api.brokerSync.disconnectBrokerConnection);

  const webhookUrl = useMemo(() => getConvexWebhookUrl(), []);
  const accountNames = useMemo(() => Object.keys(state.ACC), [state.ACC]);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedPlatform, setSelectedPlatform] = useState<BrokerPlatform | null>(null);
  const [targetMode, setTargetMode] = useState<'existing' | 'new'>('existing');
  const [existingTargetAcc, setExistingTargetAcc] = useState<string>(state.acc);
  const [newAccName, setNewAccName] = useState('');
  const [newAccType, setNewAccType] = useState<AccountType>('Personal Account');
  const [newAccBal, setNewAccBal] = useState('10000');

  // Webhook fields
  const [serverName, setServerName] = useState('');
  const [loginNumber, setLoginNumber] = useState('');
  const [createdToken, setCreatedToken] = useState<{
    platform: 'MT5' | 'MT4' | 'cTrader';
    accountName: string;
    rawToken: string;
  } | null>(null);
  const [pinging, setPinging] = useState(false);

  // Direct API fields
  const [apiKey, setApiKey] = useState('');
  const [apiSecret, setApiSecret] = useState('');
  const [ibkrQueryId, setIbkrQueryId] = useState('');
  const [autoSyncFlag, setAutoSyncFlag] = useState(true);

  const [busy, setBusy] = useState(false);
  const [showModalGuide, setShowModalGuide] = useState(false);
  const [showCsvGuide, setShowCsvGuide] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState<{
    id: Id<'brokerConnections'>;
    label: string;
  } | null>(null);

  // CSV Import state
  const fileRef = useRef<HTMLInputElement>(null);
  const [csvTargetAcc, setCsvTargetAcc] = useState<string>(state.acc);
  const [csvDrag, setCsvDrag] = useState(false);
  const [csvBusy, setCsvBusy] = useState(false);
  const [csvResult, setCsvResult] = useState<{
    fileName: string;
    imported: number;
    skipped: number;
    accountName: string;
  } | null>(null);

  const openPlatformModal = (platform: BrokerPlatform) => {
    setPickerOpen(false);
    if (platform.mode === 'csv') {
      toast(
        L(
          `${platform.name} memakai jalur Impor Statement CSV / HTML di bawah.`,
          `${platform.name} uses the CSV / HTML Statement Import below.`
        )
      );
      return;
    }
    if (!canAutoSync) {
      openCheckout('pro', 'month');
      return;
    }
    setSelectedPlatform(platform);
    setShowModalGuide(false);
    setTargetMode('existing');
    setExistingTargetAcc(state.acc);
    setNewAccName(`${platform.name} Live`);
    setServerName('');
    setLoginNumber('');
    setApiKey('');
    setApiSecret('');
    setIbkrQueryId('');
    setAutoSyncFlag(true);
    setCreatedToken(null);
  };

  const ensureTargetAccount = async (): Promise<string> => {
    if (targetMode === 'existing') {
      return existingTargetAcc || state.acc;
    }
    if (!canCreateMoreAccounts(state.settings.plan, accountNames.length)) {
      throw new Error(
        L(
          'Batas akun paket Anda tercapai. Gunakan akun yang sudah ada atau upgrade.',
          'Account limit reached. Use an existing account or upgrade.'
        )
      );
    }
    const clean = newAccName.trim();
    if (!clean) {
      throw new Error(L('Nama akun baru wajib diisi.', 'New account name is required.'));
    }
    if (!state.ACC[clean]) {
      const ok = await saveAccount(null, clean, {
        bal: Number(newAccBal) || 10000,
        dd: 1000,
        ddd: 0,
        type: newAccType,
        ddType: 'static',
        target: 0,
        t: [],
      });
      if (!ok) {
        throw new Error(L('Gagal membuat akun trading baru.', 'Failed to create new trading account.'));
      }
    }
    setActiveAccount(clean);
    return clean;
  };

  const handleCreateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlatform || busy) return;
    setBusy(true);
    try {
      const targetAcc = await ensureTargetAccount();
      const platform = selectedPlatform.name as 'MT5' | 'MT4' | 'cTrader';
      const res = await createWebhookConn({
        accountName: targetAcc,
        platform,
        server: serverName.trim() || undefined,
        loginNumber: loginNumber.trim() || undefined,
      });
      setCreatedToken({
        platform,
        accountName: targetAcc,
        rawToken: res.rawToken,
      });
      toast(
        L(
          `Sync Token ${platform} berhasil dibuat! Unduh script EA/cBot di bawah.`,
          `${platform} Sync Token generated! Download the EA/cBot script below.`
        )
      );
    } catch (err) {
      toast(parseErr(err, L('Gagal membuat koneksi webhook.', 'Failed to create webhook.')), 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadScript = () => {
    if (!createdToken) return;
    const args = {
      webhookUrl,
      token: createdToken.rawToken,
      accountName: createdToken.accountName,
    };
    if (createdToken.platform === 'MT5') {
      downloadTextFile('RTJ_AutoSync_MT5.mq5', buildMt5EaSource(args));
    } else if (createdToken.platform === 'MT4') {
      downloadTextFile('RTJ_AutoSync_MT4.mq4', buildMt4EaSource(args));
    } else {
      downloadTextFile('RTJ_AutoSync_cTrader.cs', buildCTraderCbotSource(args));
    }
    toast(L('File script berhasil diunduh.', 'Script file downloaded.'));
  };

  const handleTestWebhookPing = async () => {
    if (!createdToken || pinging) return;
    setPinging(true);
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-RTJ-Token': createdToken.rawToken,
        },
        body: JSON.stringify({ ping: true }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        status?: string;
        error?: string;
      };
      if (res.ok && data.ok && data.status === 'pong') {
        toast(
          L(
            'Test Ping berhasil! Webhook siap menerima trade real-time.',
            'Test Ping succeeded! Webhook is ready for real-time trades.'
          )
        );
      } else {
        toast(data.error || `Webhook response: ${data.status || res.status}`, 'err');
      }
    } catch (err) {
      toast(
        err instanceof Error ? err.message : L('Gagal menghubungi URL webhook.', 'Webhook ping failed.'),
        'err'
      );
    } finally {
      setPinging(false);
    }
  };

  const handleConnectApi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlatform || busy) return;
    setBusy(true);
    try {
      const targetAcc = await ensureTargetAccount();
      const res = await saveApiConn({
        accountName: targetAcc,
        platform: selectedPlatform.name,
        apiKey: apiKey.trim(),
        apiSecret: selectedPlatform.name === 'Interactive Brokers' ? ibkrQueryId.trim() : apiSecret.trim(),
        queryId: selectedPlatform.name === 'Interactive Brokers' ? ibkrQueryId.trim() : undefined,
        autoSync: autoSyncFlag,
      });
      toast(
        L(
          `${selectedPlatform.name} terhubung! ${res.imported} trade baru diimpor.`,
          `${selectedPlatform.name} connected! ${res.imported} new trades imported.`
        )
      );
      setSelectedPlatform(null);
    } catch (err) {
      toast(parseErr(err, L('Gagal menghubungkan API broker.', 'Failed to connect broker API.')), 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleSyncNow = async (connectionId: Id<'brokerConnections'>) => {
    setSyncingId(String(connectionId));
    try {
      const res = await syncConnNow({ connectionId });
      toast(
        L(
          `Sinkronisasi selesai: ${res.imported} trade baru (${res.skipped} duplikat).`,
          `Sync complete: ${res.imported} new trades (${res.skipped} duplicates).`
        )
      );
    } catch (err) {
      toast(parseErr(err, L('Gagal sinkronisasi broker.', 'Broker sync failed.')), 'err');
    } finally {
      setSyncingId(null);
    }
  };

  const handleCsvFile = async (file: File | undefined) => {
    if (!file) return;
    if (!canImportCsv) {
      openCheckout('plus', 'month');
      return;
    }
    setCsvBusy(true);
    setCsvResult(null);
    try {
      const text = await file.text();
      const targetAccName = csvTargetAcc || state.acc;
      const targetAcc = state.ACC[targetAccName];
      if (!targetAcc) {
        throw new Error(L('Akun tujuan tidak ditemukan.', 'Target account not found.'));
      }
      const parsed = parseBrokerStatementFile(text, file.name);
      if (!parsed.trades.length) {
        throw new Error(
          L(
            'Tidak ada baris trade yang valid ditemukan di file CSV/HTML ini.',
            'No valid trade rows found in this CSV/HTML file.'
          )
        );
      }
      const mapped = parsed.trades.map((row, idx) => mapRawTradeToTrade(row, Date.now() + idx));
      const { unique, skippedCount } = filterDuplicateTrades(mapped, targetAcc.t);
      if (unique.length > 0) {
        appendTradesToAccount(targetAccName, unique);
      }
      setCsvResult({
        fileName: file.name,
        imported: unique.length,
        skipped: skippedCount,
        accountName: targetAccName,
      });
      toast(
        L(
          `Impor selesai: ${unique.length} trade masuk (${skippedCount} duplikat dilewati).`,
          `Import done: ${unique.length} trades added (${skippedCount} duplicates skipped).`
        )
      );
    } catch (err) {
      toast(
        err instanceof Error ? err.message : L('Gagal membaca file statement.', 'Failed to parse statement.'),
        'err'
      );
    } finally {
      setCsvBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const connections = brokerData?.connections ?? [];
  const logs = brokerData?.logs ?? [];
  const encryptionConfigured = brokerData?.encryptionConfigured ?? true;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="tw-page-head">
        <div>
          <h2 className="tw-page-title">{L('Integrasi Broker & Auto-Sync', 'Broker Integration & Auto-Sync')}</h2>
          <p className="tw-page-sub">
            {L(
              'Hubungkan MT5/MT4/cTrader via EA Webhook real-time (100% gratis), Direct Read-Only API Crypto/IBKR, atau impor statement CSV/HTML.',
              'Connect MT5/MT4/cTrader via free real-time EA Webhooks, Direct Read-Only Crypto/IBKR APIs, or CSV/HTML statement import.'
            )}
          </p>
        </div>
        <button
          type="button"
          className="btn y"
          onClick={() => (canAutoSync ? setPickerOpen(true) : openCheckout('pro', 'month'))}
        >
          <Link2 size={15} /> {L('Sambung Broker Auto-Sync', 'Connect Broker Auto-Sync')}
        </button>
      </div>

      {!canAutoSync && (
        <UpgradePromptBanner
          requiredPlan="pro"
          title={L('Auto-Sync Broker Real-Time (Khusus Paket Pro)', 'Real-Time Broker Auto-Sync (Pro Plan)')}
          description={L(
            'Upgrade ke RTJ Pro untuk mengaktifkan Webhook EA MT5/MT4/cTrader 0 detik dan Auto-Sync Read-Only API Binance, Bybit, Kraken, Bitunix & IBKR Flex. Paket Plus tetap dapat memakai Impor CSV/HTML di bawah.',
            'Upgrade to RTJ Pro for real-time MT5/MT4/cTrader EA Webhooks and Direct Read-Only API Auto-Sync for Binance, Bybit, Kraken, Bitunix & IBKR Flex.'
          )}
        />
      )}

      {canAutoSync && !encryptionConfigured && (
        <div className="alr rd" style={{ fontSize: 12.5 }}>
          <Lock size={14} style={{ verticalAlign: -2, marginRight: 6 }} />
          <b>BROKER_ENCRYPTION_KEY</b>{' '}
          {L(
            'belum diset di Convex Environment Variables. Jalur Webhook MT5/MT4/cTrader tetap bisa digunakan, sedangkan Direct API Key Crypto/IBKR membutuhkan BROKER_ENCRYPTION_KEY (min. 32 karakter).',
            'is not configured in Convex Environment Variables. Webhook EA/cBot works normally, while Direct API Key storage requires BROKER_ENCRYPTION_KEY (32+ chars).'
          )}
        </div>
      )}

      {/* ACTIVE CONNECTIONS */}
      <div className="card" style={{ padding: 20 }}>
        <div className="row sp" style={{ marginBottom: 14 }}>
          <div>
            <div className="lab">{L('KONEKSI BROKER AKTIF', 'ACTIVE BROKER CONNECTIONS')}</div>
            <h3 style={{ margin: '4px 0 0', fontSize: 16 }}>
              {L('Akun Tersambung ke Cloud Convex', 'Accounts Synced to Convex Cloud')}
            </h3>
          </div>
          <span className="pill">{connections.length} {L('koneksi', 'connected')}</span>
        </div>

        {connections.length === 0 ? (
          <div className="empty" style={{ padding: '28px 16px' }}>
            <Link2 size={22} style={{ opacity: 0.45, marginBottom: 8 }} />
            <div className="sm">
              {L(
                'Belum ada broker auto-sync yang tersambung. Klik "Sambung Broker Auto-Sync" di kanan atas untuk mulai.',
                'No auto-sync broker connected yet. Click "Connect Broker Auto-Sync" above to start.'
              )}
            </div>
          </div>
        ) : (
          <div className="grid g2">
            {connections.map((c) => {
              const plat =
                BROKER_PLATFORMS.find((p) => p.name === c.platform) || BROKER_PLATFORMS[0];
              return (
                <div
                  key={c.id}
                  className="card"
                  style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}
                >
                  <div className="row sp" style={{ gap: 10 }}>
                    <div className="row" style={{ gap: 10, minWidth: 0 }}>
                      <BrokerIconBadge platform={plat} />
                      <div style={{ minWidth: 0 }}>
                        <b style={{ fontSize: 14 }}>{c.platform}</b>
                        <div className="sm" style={{ fontSize: 12 }}>
                          {L('Akun:', 'Account:')} <b>{c.accountName}</b>
                        </div>
                      </div>
                    </div>
                    <span
                      className={`pill ${
                        c.status === 'connected'
                          ? 'w'
                          : c.status === 'paused_plan_required'
                            ? ''
                            : 'l'
                      }`}
                    >
                      {c.status === 'connected'
                        ? L('TERHUBUNG', 'CONNECTED')
                        : c.status === 'paused_plan_required'
                          ? 'PAUSED (PRO)'
                          : 'ERROR'}
                    </span>
                  </div>

                  <div className="sm" style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>
                    {c.syncMode === 'webhook' ? (
                      <>
                        <Webhook size={12} style={{ verticalAlign: -2, marginRight: 5 }} />
                        Token: <code>{c.tokenPrefix}</code>
                      </>
                    ) : (
                      <>
                        <KeyRound size={12} style={{ verticalAlign: -2, marginRight: 5 }} />
                        API Key: <code>{c.apiKeyMask}</code>
                      </>
                    )}
                    {c.lastSync && (
                      <div style={{ marginTop: 3 }}>
                        {L('Sinkronisasi terakhir:', 'Last sync:')}{' '}
                        {new Date(c.lastSync).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        ({c.lastImportedCount} trade)
                      </div>
                    )}
                  </div>

                  {c.lastError && (
                    <div className="alr rd" style={{ padding: '7px 10px', fontSize: 11.5 }}>
                      {c.lastError}
                    </div>
                  )}

                  <div className="row sp" style={{ gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                    {c.syncMode === 'api' ? (
                      <div className="row" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className="btn sec"
                          style={{ padding: '6px 10px', fontSize: 12 }}
                          disabled={syncingId === String(c.id)}
                          onClick={() => void handleSyncNow(c.id)}
                        >
                          {syncingId === String(c.id) ? (
                            <Loader2 size={13} className="spin" />
                          ) : (
                            <RefreshCw size={13} />
                          )}
                          <span>{L('Sync Sekarang', 'Sync Now')}</span>
                        </button>
                        <button
                          type="button"
                          className={`btn ${c.autoSync ? 'y' : 'sec'}`}
                          style={{ padding: '6px 10px', fontSize: 12 }}
                          onClick={() =>
                            void toggleAutoSyncMut({
                              connectionId: c.id,
                              autoSync: !c.autoSync,
                            }).then(() =>
                              toast(
                                !c.autoSync
                                  ? L('Auto-Sync 30 menit aktif.', '30m Auto-Sync enabled.')
                                  : L('Auto-Sync dijeda.', 'Auto-Sync paused.')
                              )
                            )
                          }
                        >
                          <Clock size={13} /> {c.autoSync ? 'Auto 30m ON' : 'Auto OFF'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="btn sec"
                        style={{ padding: '6px 10px', fontSize: 12 }}
                        onClick={() => openPlatformModal(plat)}
                      >
                        <Download size={13} /> {L('Regenerasi Token / Unduh EA', 'Regenerate / Download EA')}
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn sec"
                      style={{ padding: '6px 10px', fontSize: 12 }}
                      onClick={() =>
                        setConfirmDisconnect({
                          id: c.id,
                          label: `${c.platform} (${c.accountName})`,
                        })
                      }
                    >
                      <Trash2 size={13} /> {L('Putuskan', 'Disconnect')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* CSV / HTML STATEMENT IMPORT */}
      <div className="card" style={{ padding: 20 }}>
        <div className="row sp" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
          <div>
            <div className="lab">{L('IMPOR STATEMENT BROKER (PLUS & PRO)', 'BROKER STATEMENT IMPORT (PLUS & PRO)')}</div>
            <h3 style={{ margin: '4px 0 0', fontSize: 16 }}>
              {L('Impor Massal CSV / HTML dari Semua 12 Platform', 'Bulk CSV / HTML Import for All 12 Platforms')}
            </h3>
          </div>
          <div style={{ minWidth: 200 }}>
            <GlassSelect
              value={csvTargetAcc}
              options={accountNames}
              onChange={setCsvTargetAcc}
            />
          </div>
        </div>

        {!canImportCsv ? (
          <UpgradePromptBanner
            requiredPlan="plus"
            title={L('Impor CSV / HTML tersedia di Paket Plus & Pro', 'CSV / HTML Import available on Plus & Pro')}
            description={L(
              'Unggah laporan riwayat trade dari MT4, MT5, cTrader, TradingView, MatchTrader, TradeLocker, Binance, Bybit, atau Coinbase dengan deteksi duplikat otomatis.',
              'Upload history statements from MT4, MT5, cTrader, TradingView, MatchTrader, TradeLocker, Binance, Bybit, or Coinbase with automatic duplicate filtering.'
            )}
          />
        ) : (
          <>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.html,.htm,.txt"
              style={{ display: 'none' }}
              onChange={(e) => void handleCsvFile(e.target.files?.[0])}
            />
            <div
              className={`dropz ${csvDrag ? 'on' : ''}`}
              style={{
                border: '1px dashed var(--bd2)',
                borderRadius: 16,
                padding: '28px 18px',
                textAlign: 'center',
                cursor: 'pointer',
                background: csvDrag ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.02)',
              }}
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setCsvDrag(true);
              }}
              onDragLeave={() => setCsvDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setCsvDrag(false);
                void handleCsvFile(e.dataTransfer.files?.[0]);
              }}
            >
              {csvBusy ? (
                <Loader2 size={24} className="spin" style={{ margin: '0 auto 8px' }} />
              ) : (
                <FolderUp size={24} style={{ margin: '0 auto 8px', opacity: 0.78 }} />
              )}
              <div style={{ fontWeight: 600, fontSize: 14 }}>
                {L('Tarik & lepas file CSV / HTML di sini, atau klik untuk memilih', 'Drag & drop CSV / HTML file here, or click to browse')}
              </div>
              <div className="sm" style={{ fontSize: 12, marginTop: 4 }}>
                MT4/MT5 Report HTML · cTrader CSV · TradingView · MatchTrader · TradeLocker · Binance · Bybit · Coinbase
              </div>
            </div>

            <div className="guide-acc" style={{ marginTop: 12 }}>
              <button
                type="button"
                className="guide-acc-btn"
                onClick={() => setShowCsvGuide((v) => !v)}
              >
                <span className="row" style={{ gap: 7 }}>
                  <BookOpen size={14} />
                  <span>{L('Cara Ekspor File CSV / HTML dari Broker Anda', 'How to Export CSV / HTML from Your Broker')}</span>
                </span>
                {showCsvGuide ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
              {showCsvGuide && (
                <div className="guide-acc-body">
                  <ul>
                    {CSV_EXPORT_GUIDES.map((item) => (
                      <li key={item.platform}>
                        <b style={{ color: 'var(--tx)' }}>{item.platform}:</b>{' '}
                        {L(item.stepsId, item.stepsEn)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {csvResult && (
              <div
                className="row sp"
                style={{
                  marginTop: 12,
                  padding: '10px 14px',
                  borderRadius: 12,
                  border: '1px solid rgba(48,209,88,0.32)',
                  background: 'rgba(48,209,88,0.08)',
                  fontSize: 12.5,
                }}
              >
                <div className="row" style={{ gap: 8 }}>
                  <CheckCircle2 size={16} className="gn" />
                  <span>
                    <b>{csvResult.fileName}</b> → <b>{csvResult.imported}</b> trade masuk ke{' '}
                    <b>{csvResult.accountName}</b> ({csvResult.skipped} duplikat dilewati)
                  </span>
                </div>
                <button
                  type="button"
                  className="btn sec"
                  style={{ padding: '4px 10px', fontSize: 11.5 }}
                  onClick={() => {
                    setActiveAccount(csvResult.accountName);
                    navigate('/app/journal');
                  }}
                >
                  {L('Lihat di Jurnal', 'View in Journal')}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* LIVE SYNC LOGS */}
      <div className="card" style={{ padding: 20 }}>
        <div className="lab" style={{ marginBottom: 10 }}>
          {L('RIWAYAT SINKRONISASI REAL-TIME', 'REAL-TIME SYNC LOGS')}
        </div>
        {logs.length === 0 ? (
          <div className="sm" style={{ fontSize: 12.5 }}>
            {L('Belum ada log sinkronisasi auto-sync.', 'No auto-sync logs yet.')}
          </div>
        ) : (
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th>WAKTU</th>
                  <th>PLATFORM</th>
                  <th>PEMICU</th>
                  <th>STATUS</th>
                  <th>PESAN</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="sm" style={{ fontSize: 11.5, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                      {new Date(l.createdAt).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td><b>{l.platform}</b></td>
                    <td className="sm" style={{ fontSize: 12 }}>{l.trigger.toUpperCase()}</td>
                    <td>
                      <span className={`pill ${l.status === 'success' ? 'w' : l.status === 'paused' ? '' : 'l'}`}>
                        {l.status.toUpperCase()}
                      </span>
                    </td>
                    <td style={{ fontSize: 12.5 }}>{l.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* PLATFORM PICKER MODAL */}
      <Modal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title={L('Pilih Platform Broker (100% Gratis)', 'Choose Broker Platform (100% Free)')}
        size="wide"
      >
        <div className="grid g3" style={{ gap: 10 }}>
          {BROKER_PLATFORMS.map((p) => (
            <button
              key={p.name}
              type="button"
              className="card"
              style={{
                padding: 12,
                textAlign: 'left',
                cursor: 'pointer',
                color: 'var(--tx)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
              onClick={() => openPlatformModal(p)}
            >
              <div className="row sp">
                <div className="row" style={{ gap: 8 }}>
                  <BrokerIconBadge platform={p} />
                  <b style={{ fontSize: 13.5 }}>{p.name}</b>
                </div>
                <span className={`pill ${p.mode !== 'csv' ? 'w' : ''}`} style={{ fontSize: 10 }}>
                  {p.badge}
                </span>
              </div>
              <div className="sm" style={{ fontSize: 11.5 }}>
                {L(p.hintId, p.hintEn)}
              </div>
            </button>
          ))}
        </div>
      </Modal>

      {/* CONNECT WEBHOOK OR DIRECT API MODAL */}
      <Modal
        open={Boolean(selectedPlatform)}
        onClose={() => {
          setSelectedPlatform(null);
          setCreatedToken(null);
        }}
        title={
          selectedPlatform
            ? `${L('Sambungkan', 'Connect')} ${selectedPlatform.name} (${selectedPlatform.badge})`
            : ''
        }
        size="wide"
      >
        {selectedPlatform && selectedPlatform.mode === 'webhook' ? (
          createdToken ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div
                className="alr"
                style={{
                  borderColor: 'rgba(48,209,88,0.34)',
                  background: 'rgba(48,209,88,0.09)',
                  fontSize: 12.5,
                }}
              >
                <CheckCircle2 size={15} className="gn" style={{ verticalAlign: -3, marginRight: 6 }} />
                {L(
                  'Sync Token hanya ditampilkan sekali demi keamanan. Simpan atau langsung unduh file EA/cBot yang sudah berisi token Anda.',
                  'Sync Token is shown once for security. Copy it or download the pre-configured EA/cBot file below.'
                )}
              </div>

              <div className="f" style={{ marginBottom: 0 }}>
                <label>Webhook URL (Tambahkan ke Allow WebRequest di MetaTrader)</label>
                <div className="row" style={{ gap: 8 }}>
                  <input readOnly value={webhookUrl} style={{ flex: 1, fontFamily: 'monospace', fontSize: 12 }} />
                  <button
                    type="button"
                    className="btn sec"
                    onClick={() => {
                      void navigator.clipboard?.writeText(webhookUrl);
                      toast('Webhook URL disalin');
                    }}
                  >
                    <Copy size={14} /> Salin
                  </button>
                </div>
              </div>

              <div className="f" style={{ marginBottom: 0 }}>
                <label>Sync Token Akun ({createdToken.accountName})</label>
                <div className="row" style={{ gap: 8 }}>
                  <input readOnly value={createdToken.rawToken} style={{ flex: 1, fontFamily: 'monospace', fontSize: 12 }} />
                  <button
                    type="button"
                    className="btn sec"
                    onClick={() => {
                      void navigator.clipboard?.writeText(createdToken.rawToken);
                      toast('Sync Token disalin');
                    }}
                  >
                    <Copy size={14} /> Salin
                  </button>
                </div>
              </div>

              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn y" onClick={handleDownloadScript}>
                  <Download size={14} />{' '}
                  {createdToken.platform === 'MT5'
                    ? 'Unduh RTJ_AutoSync_MT5.mq5'
                    : createdToken.platform === 'MT4'
                      ? 'Unduh RTJ_AutoSync_MT4.mq4'
                      : 'Unduh RTJ_AutoSync_cTrader.cs'}
                </button>
                <button
                  type="button"
                  className="btn sec"
                  disabled={pinging}
                  onClick={() => void handleTestWebhookPing()}
                >
                  {pinging ? <Loader2 size={14} className="spin" /> : <Activity size={14} />}
                  <span>{L('Test Koneksi Webhook', 'Test Webhook Ping')}</span>
                </button>
              </div>

              {BROKER_PLATFORM_GUIDES[createdToken.platform] && (
                <div className="guide-acc">
                  <div className="guide-acc-body" style={{ paddingTop: 12 }}>
                    <div style={{ fontWeight: 600, fontSize: 12.5, marginBottom: 8 }}>
                      {L(
                        `Panduan Lengkap Pemasangan ${createdToken.platform}:`,
                        `Complete ${createdToken.platform} Setup Steps:`
                      )}
                    </div>
                    <ol style={{ margin: '0 0 8px', paddingLeft: 18 }}>
                      {(L('id', 'en') === 'id'
                        ? BROKER_PLATFORM_GUIDES[createdToken.platform].stepsId
                        : BROKER_PLATFORM_GUIDES[createdToken.platform].stepsEn
                      ).map((step, i) => (
                        <li key={i} style={{ marginBottom: 4 }}>
                          {step}
                        </li>
                      ))}
                    </ol>
                    {BROKER_PLATFORM_GUIDES[createdToken.platform].tipId && (
                      <div className="sm" style={{ fontSize: 11.5, lineHeight: 1.5, marginTop: 6 }}>
                        {L(
                          BROKER_PLATFORM_GUIDES[createdToken.platform].tipId!,
                          BROKER_PLATFORM_GUIDES[createdToken.platform].tipEn ||
                            BROKER_PLATFORM_GUIDES[createdToken.platform].tipId!
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleCreateWebhook} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {BROKER_PLATFORM_GUIDES[selectedPlatform.name] && (
                <>
                  <div className="alr yl row" style={{ gap: 8, margin: 0, fontSize: 12, padding: '8px 11px' }}>
                    <Info size={14} style={{ flex: 'none' }} />
                    <span>
                      {L(
                        BROKER_PLATFORM_GUIDES[selectedPlatform.name].warningId,
                        BROKER_PLATFORM_GUIDES[selectedPlatform.name].warningEn
                      )}
                    </span>
                  </div>
                  <div className="guide-acc">
                    <button
                      type="button"
                      className="guide-acc-btn"
                      onClick={() => setShowModalGuide((v) => !v)}
                    >
                      <span className="row" style={{ gap: 7 }}>
                        <BookOpen size={14} />
                        <span>{L('Lihat Panduan Setup & Cara Pasang EA', 'View Setup & EA Installation Guide')}</span>
                      </span>
                      {showModalGuide ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>
                    {showModalGuide && (
                      <div className="guide-acc-body">
                        <ol>
                          {(L('id', 'en') === 'id'
                            ? BROKER_PLATFORM_GUIDES[selectedPlatform.name].stepsId
                            : BROKER_PLATFORM_GUIDES[selectedPlatform.name].stepsEn
                          ).map((st, idx) => (
                            <li key={idx}>{st}</li>
                          ))}
                        </ol>
                        {BROKER_PLATFORM_GUIDES[selectedPlatform.name].tipId && (
                          <div className="sm" style={{ fontSize: 11.5, lineHeight: 1.5, marginTop: 8 }}>
                            {L(
                              BROKER_PLATFORM_GUIDES[selectedPlatform.name].tipId!,
                              BROKER_PLATFORM_GUIDES[selectedPlatform.name].tipEn ||
                                BROKER_PLATFORM_GUIDES[selectedPlatform.name].tipId!
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}

              <div className="seg" style={{ display: 'flex', width: '100%' }}>
                <button
                  type="button"
                  className={targetMode === 'existing' ? 'on' : ''}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => setTargetMode('existing')}
                >
                  {L('Akun Sudah Ada', 'Existing Account')}
                </button>
                <button
                  type="button"
                  className={targetMode === 'new' ? 'on' : ''}
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => setTargetMode('new')}
                >
                  {L('Buat Akun Baru', 'Create New Account')}
                </button>
              </div>

              {targetMode === 'existing' ? (
                <div className="f" style={{ marginBottom: 0 }}>
                  <label>{L('Akun Tujuan', 'Target Account')}</label>
                  <GlassSelect
                    value={existingTargetAcc}
                    options={accountNames}
                    onChange={setExistingTargetAcc}
                  />
                </div>
              ) : (
                <div className="grid g3">
                  <div className="f" style={{ marginBottom: 0 }}>
                    <label>{L('Nama Akun', 'Account Name')}</label>
                    <input value={newAccName} onChange={(e) => setNewAccName(e.target.value)} required />
                  </div>
                  <div className="f" style={{ marginBottom: 0 }}>
                    <label>{L('Tipe Akun', 'Account Type')}</label>
                    <GlassSelect
                      value={newAccType}
                      options={['Personal Account', 'Funded Account', 'Prop Challenge', 'Demo Account']}
                      onChange={(v) => setNewAccType(v as AccountType)}
                    />
                  </div>
                  <div className="f" style={{ marginBottom: 0 }}>
                    <label>{L('Saldo Awal', 'Starting Balance')}</label>
                    <input type="number" value={newAccBal} onChange={(e) => setNewAccBal(e.target.value)} />
                  </div>
                </div>
              )}

              <div className="grid g2">
                <div className="f" style={{ marginBottom: 0 }}>
                  <label>{L('Nama Server Broker (Opsional)', 'Broker Server (Optional)')}</label>
                  <input
                    value={serverName}
                    onChange={(e) => setServerName(e.target.value)}
                    placeholder="ICMarketsSC-Live01 / FTMO-Server"
                  />
                </div>
                <div className="f" style={{ marginBottom: 0 }}>
                  <label>{L('Nomor Akun / Login (Opsional)', 'Account Login (Optional)')}</label>
                  <input
                    value={loginNumber}
                    onChange={(e) => setLoginNumber(e.target.value)}
                    placeholder="50219481"
                  />
                </div>
              </div>

              <div className="row" style={{ justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                <button type="button" className="btn sec" onClick={() => setSelectedPlatform(null)}>
                  {L('Batal', 'Cancel')}
                </button>
                <button type="submit" className="btn y" disabled={busy}>
                  {busy ? <Loader2 size={14} className="spin" /> : <Webhook size={14} />}
                  <span>{L('Buat Sync Token & File EA', 'Generate Sync Token & EA')}</span>
                </button>
              </div>
            </form>
          )
        ) : selectedPlatform && selectedPlatform.mode === 'api' ? (
          <form onSubmit={handleConnectApi} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {BROKER_PLATFORM_GUIDES[selectedPlatform.name] && (
              <>
                <div className="alr yl row" style={{ gap: 8, margin: 0, fontSize: 12, padding: '8px 11px' }}>
                  <Info size={14} style={{ flex: 'none' }} />
                  <span>
                    {L(
                      BROKER_PLATFORM_GUIDES[selectedPlatform.name].warningId,
                      BROKER_PLATFORM_GUIDES[selectedPlatform.name].warningEn
                    )}
                  </span>
                </div>
                <div className="guide-acc">
                  <button
                    type="button"
                    className="guide-acc-btn"
                    onClick={() => setShowModalGuide((v) => !v)}
                  >
                    <span className="row" style={{ gap: 7 }}>
                      <BookOpen size={14} />
                      <span>{L('Lihat Panduan Setup & Cara Ambil Key', 'View Setup & API Key Guide')}</span>
                    </span>
                    {showModalGuide ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>
                  {showModalGuide && (
                    <div className="guide-acc-body">
                      <ol>
                        {(L('id', 'en') === 'id'
                          ? BROKER_PLATFORM_GUIDES[selectedPlatform.name].stepsId
                          : BROKER_PLATFORM_GUIDES[selectedPlatform.name].stepsEn
                        ).map((st, idx) => (
                          <li key={idx}>{st}</li>
                        ))}
                      </ol>
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="f" style={{ marginBottom: 0 }}>
              <label>{L('Akun Tujuan', 'Target Account')}</label>
              <GlassSelect
                value={existingTargetAcc}
                options={accountNames}
                onChange={setExistingTargetAcc}
              />
            </div>

            <div className="f" style={{ marginBottom: 0 }}>
              <label>
                {selectedPlatform.name === 'Interactive Brokers' ? 'IBKR Flex Token' : 'Read-Only API Key'}
              </label>
              <input
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={
                  selectedPlatform.name === 'Interactive Brokers'
                    ? 'Tempel Flex Token...'
                    : 'Tempel API Key Read-Only...'
                }
                required
              />
            </div>

            <div className="f" style={{ marginBottom: 0 }}>
              <label>
                {selectedPlatform.name === 'Interactive Brokers' ? 'IBKR Flex Query ID' : 'API Secret'}
              </label>
              <input
                type={selectedPlatform.name === 'Interactive Brokers' ? 'text' : 'password'}
                value={selectedPlatform.name === 'Interactive Brokers' ? ibkrQueryId : apiSecret}
                onChange={(e) =>
                  selectedPlatform.name === 'Interactive Brokers'
                    ? setIbkrQueryId(e.target.value)
                    : setApiSecret(e.target.value)
                }
                placeholder={
                  selectedPlatform.name === 'Interactive Brokers'
                    ? 'Contoh: 984312'
                    : 'Tempel API Secret...'
                }
                required
              />
            </div>

            <label className="row" style={{ gap: 8, cursor: 'pointer', fontSize: 13 }}>
              <input
                type="checkbox"
                checked={autoSyncFlag}
                onChange={(e) => setAutoSyncFlag(e.target.checked)}
              />
              <span>{L('Aktifkan Auto-Sync otomatis setiap 30 menit', 'Enable automatic 30-minute Auto-Sync')}</span>
            </label>

            <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn sec" onClick={() => setSelectedPlatform(null)}>
                {L('Batal', 'Cancel')}
              </button>
              <button type="submit" className="btn y" disabled={busy}>
                {busy ? <Loader2 size={14} className="spin" /> : <KeyRound size={14} />}
                <span>{busy ? L('Memverifikasi API...', 'Verifying API...') : L('Verifikasi & Sambungkan', 'Verify & Connect')}</span>
              </button>
            </div>
          </form>
        ) : null}
      </Modal>

      {/* CONFIRM DISCONNECT MODAL */}
      <Modal
        open={Boolean(confirmDisconnect)}
        onClose={() => setConfirmDisconnect(null)}
        title={L('Putuskan Koneksi Broker?', 'Disconnect Broker?')}
      >
        <p className="sm" style={{ margin: '0 0 16px', lineHeight: 1.55 }}>
          {L(
            `Koneksi ${confirmDisconnect?.label || ''} akan diputus dan token/kredensial terenkripsi dihapus. Riwayat trade yang sudah masuk tetap aman.`,
            `Connection ${confirmDisconnect?.label || ''} will be disconnected and encrypted credentials deleted. Already imported trades stay intact.`
          )}
        </p>
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn sec" onClick={() => setConfirmDisconnect(null)}>
            {L('Batal', 'Cancel')}
          </button>
          <button
            type="button"
            className="btn y"
            onClick={() => {
              if (!confirmDisconnect) return;
              void disconnectConnMut({ connectionId: confirmDisconnect.id }).then(() => {
                toast(L('Koneksi broker diputus.', 'Broker disconnected.'));
                setConfirmDisconnect(null);
              });
            }}
          >
            {L('Ya, Putuskan', 'Yes, Disconnect')}
          </button>
        </div>
      </Modal>
    </div>
  );
};
