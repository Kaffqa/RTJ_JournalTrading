import DOMPurify from 'dompurify';
import type {
  AppSettings,
  CustomChipStore,
  HybridNote,
  PersistedJournalData,
  TradingAccount,
} from '../types/journal';

export const STORAGE_KEY = 'rtj_v3';
export const SETTINGS_KEY = `${STORAGE_KEY}_set`;
export const CUSTOM_CHIPS_KEY = `${STORAGE_KEY}_cust`;
export const NOTE_TAGS_KEY = `${STORAGE_KEY}_ntags`;

export const DEFAULT_ACCOUNT = (): TradingAccount => ({
  bal: 10000,
  dd: 1000,
  ddd: 0,
  type: 'Personal Account',
  ddType: 'static',
  target: 0,
  t: [],
});

export const DEFAULT_SETTINGS = (): AppSettings => ({
  dir: 'Buy',
  sess: 'London',
  emo: 'Disciplined',
  start: 'dashboard',
  hide: 0,
  tz: 'Asia/Jakarta',
  df: 'DD/MM/YYYY',
  plan: 'free',
  bill: 'month',
  since: Date.now(),
  nt: { dd: 1, tg: 1, cf: 1 },
});

export const DEFAULT_JOURNAL_DATA = (): PersistedJournalData => ({
  ACC: { 'My Account': DEFAULT_ACCOUNT() },
  notes: [],
  news: {},
  rules: {},
  psy: [],
  cur: 'USD',
  acc: 'My Account',
  pref: {
    lang: 'id',
    country: 'ID',
    theme: 'dark',
    prof: { name: '', user: '', email: '', av: '' },
  },
});

/**
 * Normalizes legacy notes from either `grafity` (Notion format: { id, t, h, pin, ts, up })
 * or `cek sound leee` (Forum format: { id, title, body, tags, imgs, pin, cm, ts, up })
 * into the unified HybridNote structure.
 */
export function normalizeLegacyNotes(rawNotes: unknown): HybridNote[] {
  if (!Array.isArray(rawNotes)) return [];
  const seen = new Set<number>();

  return rawNotes.map((raw: Record<string, unknown>, i: number) => {
    const idBase = typeof raw.id === 'number' && Number.isFinite(raw.id) ? raw.id : Date.now() + i;
    let id = idBase;
    while (seen.has(id)) id++;
    seen.add(id);

    // Legacy Notion style { t, h }
    if (raw.title === undefined && (raw.t !== undefined || raw.h !== undefined)) {
      const legacyTitle = String(raw.t || '').trim();
      const legacyHtml =
        typeof raw.h === 'string' && raw.h
          ? DOMPurify.sanitize(raw.h)
          : '';
      const plainText = legacyHtml
        ? legacyHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
        : legacyTitle.length > 80
          ? legacyTitle
          : '';
      return {
        id,
        title: legacyTitle.slice(0, 140),
        body: plainText,
        bodyHtml: legacyHtml || undefined,
        tags: [],
        imgs: [],
        pin: raw.pin ? 1 : 0,
        ts: typeof raw.ts === 'number' ? raw.ts : Date.now() - i,
        up: typeof raw.up === 'number' ? raw.up : Date.now() - i,
        cm: [],
      };
    }

    const body = String(raw.body || '');
    const bodyHtml =
      typeof raw.bodyHtml === 'string' && raw.bodyHtml
        ? DOMPurify.sanitize(raw.bodyHtml)
        : undefined;
    return {
      id,
      title: String(raw.title || ''),
      body,
      bodyHtml,
      tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
      imgs: Array.isArray(raw.imgs) ? raw.imgs.map(String) : [],
      pin: raw.pin ? 1 : 0,
      ts: typeof raw.ts === 'number' ? raw.ts : Date.now() - i,
      up: typeof raw.up === 'number' ? raw.up : Date.now() - i,
      cm: Array.isArray(raw.cm)
        ? raw.cm.map((c: Record<string, unknown>) => ({
            t: String(c?.t || ''),
            ts: typeof c?.ts === 'number' ? c.ts : Date.now(),
          }))
        : [],
    };
  });
}

export function loadJournalData(): PersistedJournalData {
  const def = DEFAULT_JOURNAL_DATA();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return def;
    const j = JSON.parse(raw);
    if (!j || !j.ACC || !Object.keys(j.ACC).length) return def;

    const accKeys = Object.keys(j.ACC);
    const activeAcc = j.acc && j.ACC[j.acc] ? j.acc : accKeys[0];
    const pref = j.pref || {};

    return {
      ACC: j.ACC,
      notes: normalizeLegacyNotes(j.notes),
      news: j.news && typeof j.news === 'object' ? j.news : {},
      rules: j.rules && typeof j.rules === 'object' ? j.rules : {},
      psy: Array.isArray(j.psy) ? j.psy : [],
      cur: j.cur || 'USD',
      acc: activeAcc,
      pref: {
        lang: pref.lang === 'en' ? 'en' : 'id',
        country: pref.country || 'ID',
        theme: pref.theme === 'light' ? 'light' : 'dark',
        prof: {
          name: pref.prof?.name || '',
          user: pref.prof?.user || '',
          email: pref.prof?.email || '',
          av: pref.prof?.av || '',
        },
      },
    };
  } catch {
    return def;
  }
}

export function saveJournalData(data: PersistedJournalData): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function loadSettings(): AppSettings {
  const def = DEFAULT_SETTINGS();
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(def));
      return def;
    }
    const j = JSON.parse(raw);
    return {
      ...def,
      ...j,
      since: j?.since || def.since,
      nt: { ...def.nt, ...(j?.nt || {}) },
    };
  } catch {
    return def;
  }
}

export function saveSettings(s: AppSettings): boolean {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

export function loadCustomChips(): CustomChipStore {
  try {
    return JSON.parse(localStorage.getItem(CUSTOM_CHIPS_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

export function saveCustomChips(c: CustomChipStore): void {
  try {
    localStorage.setItem(CUSTOM_CHIPS_KEY, JSON.stringify(c));
  } catch {
    // ignore quota error
  }
}

export function loadCustomNoteTags(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(NOTE_TAGS_KEY) || '[]');
    return Array.isArray(raw) ? raw.map(String) : [];
  } catch {
    return [];
  }
}

export function saveCustomNoteTags(tags: string[]): void {
  try {
    localStorage.setItem(NOTE_TAGS_KEY, JSON.stringify(tags));
  } catch {
    // ignore
  }
}

export const LOCAL_STORAGE_LIMIT_KB = 5000;

export function estimateStorageKB(): number {
  let bytes = 0;
  try {
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith(STORAGE_KEY)) {
        bytes += (k.length + (localStorage.getItem(k) || '').length) * 2;
      }
    }
  } catch {
    return 0;
  }
  return Math.round(bytes / 1024);
}

export function getStorageUsageInfo() {
  const usedKB = estimateStorageKB();
  const pct = Math.min(100, Math.round((usedKB / LOCAL_STORAGE_LIMIT_KB) * 100));
  return {
    usedKB,
    limitKB: LOCAL_STORAGE_LIMIT_KB,
    pct,
    warn: pct >= 70,
  };
}
