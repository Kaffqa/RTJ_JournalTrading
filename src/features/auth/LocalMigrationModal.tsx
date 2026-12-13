import React, { useEffect, useState } from 'react';
import { useMutation } from 'convex/react';
import { CloudUpload, Database, Loader2, Trash2 } from 'lucide-react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { useAuthSession } from '@/core/state/AuthSessionContext';
import {
  CUSTOM_CHIPS_KEY,
  NOTE_TAGS_KEY,
  SETTINGS_KEY,
  STORAGE_KEY,
  normalizeLegacyNotes,
} from '@/core/storage/localStorageAdapter';
import { dataUrlToBlob, uploadBlobToConvex } from '@/core/storage/mediaUpload';
import type {
  CustomChipStore,
  EconomicNewsItem,
  HybridNote,
  NewsImpact,
  PersistedJournalData,
  PsychologyLog,
} from '@/core/types/journal';
import { useTranslation } from '@/shared/i18n/useTranslation';
import { Modal } from '@/shared/ui/Modal';
import { useToast } from '@/shared/ui/ToastContext';

const MIGRATION_FLAG_PREFIX = 'rtj_v3_migrated_';

interface DetectedLocalData {
  data: PersistedJournalData;
  customChips: CustomChipStore;
  customNoteTags: string[];
  accountsCount: number;
  tradesCount: number;
  notesCount: number;
  psyCount: number;
  base64ImagesCount: number;
}

function countDataUrls(val: string | undefined): number {
  return val && val.startsWith('data:image/') ? 1 : 0;
}

function detectLocalDataForUser(userId: string): DetectedLocalData | null {
  try {
    if (localStorage.getItem(`${MIGRATION_FLAG_PREFIX}${userId}`)) {
      return null;
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<PersistedJournalData>;
    if (!parsed || !parsed.ACC) return null;

    // Exclude Demo Prop 50K from legacy storage before evaluating whether real user data exists
    const realAccountsEntries = Object.entries(parsed.ACC).filter(
      ([name]) => name !== 'Demo Prop 50K'
    );
    const tradesCount = realAccountsEntries.reduce(
      (sum, [, acc]) => sum + (Array.isArray(acc.t) ? acc.t.length : 0),
      0
    );
    const realNotes = normalizeLegacyNotes(parsed.notes).filter(
      (n) => !n.tags.includes('DEMO')
    );
    const realPsy = Array.isArray(parsed.psy)
      ? parsed.psy.filter((p) => p.id < 920001 || p.id > 920004)
      : [];
    const rulesCount = parsed.rules ? Object.keys(parsed.rules).length : 0;
    const hasCustomAccountSetup =
      realAccountsEntries.length > 1 ||
      (realAccountsEntries.length === 1 &&
        (realAccountsEntries[0][0] !== 'My Account' ||
          realAccountsEntries[0][1].bal !== 10000));

    if (
      tradesCount === 0 &&
      realNotes.length === 0 &&
      realPsy.length === 0 &&
      rulesCount === 0 &&
      !hasCustomAccountSetup
    ) {
      return null;
    }

    let base64ImagesCount = countDataUrls(parsed.pref?.prof?.av);
    for (const [, acc] of realAccountsEntries) {
      for (const tr of acc.t || []) {
        base64ImagesCount += countDataUrls(tr.shot || undefined);
        for (const img of tr.imgs || []) base64ImagesCount += countDataUrls(img);
      }
    }
    for (const n of realNotes) {
      for (const img of n.imgs || []) base64ImagesCount += countDataUrls(img);
    }

    const chipsRaw = localStorage.getItem(CUSTOM_CHIPS_KEY);
    const tagsRaw = localStorage.getItem(NOTE_TAGS_KEY);

    return {
      data: {
        ACC: Object.fromEntries(realAccountsEntries),
        notes: realNotes,
        news: parsed.news || {},
        rules: parsed.rules || {},
        psy: realPsy,
        cur: parsed.cur || 'USD',
        acc:
          parsed.acc && parsed.acc !== 'Demo Prop 50K'
            ? parsed.acc
            : realAccountsEntries[0]?.[0] || 'My Account',
        pref: {
          lang: parsed.pref?.lang === 'en' ? 'en' : 'id',
          country: parsed.pref?.country || 'ID',
          theme: parsed.pref?.theme === 'light' ? 'light' : 'dark',
          prof: parsed.pref?.prof || { name: '', user: '' },
        },
      },
      customChips: chipsRaw ? (JSON.parse(chipsRaw) as CustomChipStore) : {},
      customNoteTags: tagsRaw ? (JSON.parse(tagsRaw) as string[]) : [],
      accountsCount: realAccountsEntries.length,
      tradesCount,
      notesCount: realNotes.length,
      psyCount: realPsy.length,
      base64ImagesCount,
    };
  } catch {
    return null;
  }
}

export const LocalMigrationModal: React.FC = () => {
  const { user, isAuthenticated } = useAuthSession();
  const { L } = useTranslation();
  const { toast } = useToast();

  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const finalizeUpload = useMutation(api.files.finalizeUpload);
  const migrateLocalBundle = useMutation(api.migration.migrateLocalBundle);

  const [detected, setDetected] = useState<DetectedLocalData | null>(null);
  const [migrating, setMigrating] = useState(false);
  const [progressText, setProgressText] = useState('');

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      setDetected(null);
      return;
    }
    setDetected(detectLocalDataForUser(user.id));
  }, [isAuthenticated, user?.id]);

  if (!detected || !user?.id) return null;

  const markMigrationCompleted = (flagValue: string) => {
    try {
      localStorage.setItem(`${MIGRATION_FLAG_PREFIX}${user.id}`, flagValue);
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(SETTINGS_KEY);
      localStorage.removeItem(CUSTOM_CHIPS_KEY);
      localStorage.removeItem(NOTE_TAGS_KEY);
    } catch {
      // ignore
    }
    setDetected(null);
  };

  const handleMigrate = async () => {
    if (migrating) return;
    setMigrating(true);
    let uploadedCount = 0;

    const uploadAsset = async (src: string | null | undefined): Promise<Id<'_storage'> | string | null> => {
      if (!src) return null;
      if (!src.startsWith('data:image/')) return src;
      try {
        uploadedCount++;
        setProgressText(
          L(
            `Mengunggah gambar ${uploadedCount}/${detected.base64ImagesCount}...`,
            `Uploading image ${uploadedCount}/${detected.base64ImagesCount}...`
          )
        );
        const res = await uploadBlobToConvex(
          dataUrlToBlob(src),
          () => generateUploadUrl({}),
          (args) => finalizeUpload(args)
        );
        return res.storageId;
      } catch {
        return null;
      }
    };

    try {
      const profileAvatarRes = await uploadAsset(detected.data.pref.prof.av);
      const profileAvatarStorageId =
        typeof profileAvatarRes === 'string' && !profileAvatarRes.startsWith('http')
          ? (profileAvatarRes as Id<'_storage'>)
          : undefined;

      const accounts = await Promise.all(
        Object.entries(detected.data.ACC).map(async ([name, acc]) => ({
          name,
          bal: Number(acc.bal) || 10000,
          dd: Number(acc.dd) || 1000,
          ddd: acc.ddd,
          type: acc.type || 'Personal Account',
          ddType: acc.ddType || 'static',
          target: Number(acc.target) || 0,
          br: acc.br,
          trades: await Promise.all(
            (acc.t || []).map(async (tr, idx) => {
              const imgsRes = await Promise.all((tr.imgs || []).map(uploadAsset));
              const shotRes = tr.shot ? await uploadAsset(tr.shot) : null;
              const shotIsStorage =
                typeof shotRes === 'string' && !shotRes.startsWith('http');
              return {
                clientId: tr.id || Date.now() + idx,
                bid: tr.bid,
                src: tr.src,
                sym: tr.sym,
                dir: tr.dir,
                date: tr.date,
                entry: tr.entry,
                exit: tr.exit,
                sl: tr.sl,
                tp: tr.tp,
                pnl: Number(tr.pnl) || 0,
                rr: Number(tr.rr) || 0,
                lot: Number(tr.lot) || 0.01,
                sess: tr.sess || 'London',
                emo: tr.emo || 'Disciplined',
                conf: Array.isArray(tr.conf) ? tr.conf : [],
                strat: tr.strat || '',
                note: tr.note || '',
                imageStorageIds: imgsRes.filter(
                  (x): x is Id<'_storage'> => typeof x === 'string' && !x.startsWith('http')
                ),
                imageUrls: imgsRes.filter(
                  (x): x is string => typeof x === 'string' && x.startsWith('http')
                ),
                shotStorageId: shotIsStorage ? (shotRes as Id<'_storage'>) : undefined,
                shotUrl: !shotIsStorage && typeof shotRes === 'string' ? shotRes : undefined,
                f: tr.f,
              };
            })
          ),
        }))
      );

      const notes = await Promise.all(
        (detected.data.notes as HybridNote[]).map(async (n) => {
          const imgsRes = await Promise.all((n.imgs || []).map(uploadAsset));
          return {
            clientId: n.id,
            title: n.title,
            body: n.body,
            bodyHtml: n.bodyHtml,
            tags: n.tags,
            imageStorageIds: imgsRes.filter(
              (x): x is Id<'_storage'> => typeof x === 'string' && !x.startsWith('http')
            ),
            imageUrls: imgsRes.filter(
              (x): x is string => typeof x === 'string' && x.startsWith('http')
            ),
            pin: n.pin,
            ts: n.ts,
            up: n.up,
            cm: n.cm,
          };
        })
      );

      setProgressText(L('Menyimpan jurnal ke database cloud...', 'Saving journal to cloud...'));

      const psy = (detected.data.psy as PsychologyLog[]).map((p) => ({
        clientId: p.id,
        date: p.date,
        emo: p.emo,
        score: p.score,
        revenge: p.revenge,
        note: p.note,
      }));

      const rules = Object.entries(detected.data.rules || {}).map(([strategyName, text]) => ({
        strategyName,
        rules: text,
      }));

      const news: {
        date: string;
        time: string;
        cur: string;
        ev: string;
        imp: NewsImpact;
        act: string;
        fc: string;
        pv: string;
      }[] = [];
      for (const [date, items] of Object.entries(
        detected.data.news as Record<string, EconomicNewsItem[]>
      )) {
        for (const it of items || []) {
          news.push({
            date,
            time: it.time,
            cur: it.cur,
            ev: it.ev,
            imp: it.imp,
            act: it.act,
            fc: it.fc,
            pv: it.pv,
          });
        }
      }

      const result = await migrateLocalBundle({
        accounts,
        activeAccountName: detected.data.acc,
        cur: detected.data.cur,
        country: detected.data.pref.country,
        theme: detected.data.pref.theme,
        lang: detected.data.pref.lang,
        profileAvatarStorageId,
        customChips: detected.customChips,
        customNoteTags: detected.customNoteTags,
        notes,
        psy,
        rules,
        news,
      });

      markMigrationCompleted('migrated');
      toast(
        L(
          `Migrasi selesai: ${result.tradesImported} trade & ${result.notesImported} catatan tersimpan di cloud!`,
          `Migration complete: ${result.tradesImported} trades & ${result.notesImported} notes synced to cloud!`
        )
      );
    } catch (err) {
      toast(
        err instanceof Error ? err.message : L('Migrasi gagal, coba lagi.', 'Migration failed.'),
        'err'
      );
    } finally {
      setMigrating(false);
      setProgressText('');
    }
  };

  return (
    <Modal open onClose={() => (!migrating ? markMigrationCompleted('skipped') : undefined)} size="auth">
      <div className="auth-modal">
        <div className="row" style={{ gap: 10, marginBottom: 10 }}>
          <span className="pill w">
            <Database size={13} style={{ marginRight: 5 }} />
            LOCAL STORAGE DETECTED
          </span>
        </div>
        <h2 className="auth-title" style={{ marginBottom: 6 }}>
          {L('Migrasi Data Lokal ke Cloud', 'Migrate Local Data to Cloud')}
        </h2>
        <p className="sm" style={{ margin: '0 0 14px', lineHeight: 1.55 }}>
          {L(
            'Kami mendeteksi riwayat jurnal trading tersimpan di browser Anda sebelum akun cloud diaktifkan. Pindahkan ke Convex agar tersinkronisasi di semua perangkat.',
            'We found existing journal data stored in this browser. Move it to your Convex cloud workspace for real-time cross-device sync.'
          )}
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 8,
            padding: 12,
            borderRadius: 14,
            background: 'var(--sf2)',
            border: '1px solid var(--bd-1)',
            marginBottom: 14,
            fontSize: 12.5,
          }}
        >
          <div>
            <span className="sm">{L('Akun Trading', 'Accounts')}:</span>{' '}
            <b className="num">{detected.accountsCount}</b>
          </div>
          <div>
            <span className="sm">Trades:</span>{' '}
            <b className="num">{detected.tradesCount}</b>
          </div>
          <div>
            <span className="sm">{L('Catatan', 'Notes')}:</span>{' '}
            <b className="num">{detected.notesCount}</b>
          </div>
          <div>
            <span className="sm">{L('Gambar Lokal', 'Local Images')}:</span>{' '}
            <b className="num">{detected.base64ImagesCount}</b>
          </div>
        </div>

        {migrating && progressText && (
          <div className="alr gn" style={{ marginBottom: 12, fontSize: 12.5 }}>
            <Loader2 size={14} className="spin" /> {progressText}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button
            type="button"
            className="btn y"
            style={{ width: '100%', padding: 11 }}
            disabled={migrating}
            onClick={handleMigrate}
          >
            {migrating ? <Loader2 size={15} className="spin" /> : <CloudUpload size={15} />}
            {migrating
              ? L('Memindahkan ke Cloud...', 'Migrating to Cloud...')
              : L('Upload & Gabungkan ke Cloud', 'Upload & Merge to Cloud')}
          </button>
          <button
            type="button"
            className="btn sec"
            style={{ width: '100%', padding: 10 }}
            disabled={migrating}
            onClick={() => markMigrationCompleted('skipped')}
          >
            <Trash2 size={14} /> {L('Lewati & Mulai Fresh dari Cloud', 'Skip & Start Fresh from Cloud')}
          </button>
        </div>
      </div>
    </Modal>
  );
};
