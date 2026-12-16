import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useConvexAuth, useMutation, useQuery } from 'convex/react';
import { ConvexError } from 'convex/values';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import type {
  AppSettings,
  CurrencyCode,
  CustomChipStore,
  EconomicNewsItem,
  HybridNote,
  NewsImpact,
  PsychologyLog,
  Trade,
  TradingAccount,
  UserProfile,
} from '../types/journal';
import {
  DEFAULT_ACCOUNT,
  DEFAULT_SETTINGS,
  normalizeLegacyNotes,
} from '../storage/localStorageAdapter';
import {
  compressImageToBlob,
  dataUrlToBlob,
  uploadBlobToConvex,
  type CompressOptions,
} from '../storage/mediaUpload';
import { useToast } from '../../shared/ui/ToastContext';

const UI_PREF_KEY = 'rtj_ui_pref';

export interface AppState {
  ACC: Record<string, TradingAccount>;
  acc: string;
  cur: CurrencyCode;
  notes: HybridNote[];
  news: Record<string, EconomicNewsItem[]>;
  rules: Record<string, string>;
  psy: PsychologyLog[];
  lang: 'id' | 'en';
  country: string;
  theme: 'dark' | 'light';
  prof: UserProfile;
  settings: AppSettings;
  customChips: CustomChipStore;
  customNoteTags: string[];
}

interface AppContextValue {
  state: AppState;
  activeAccount: TradingAccount;
  trades: Trade[];
  isCloudLoading: boolean;
  setTheme: (t: 'dark' | 'light') => void;
  setActiveAccount: (name: string) => void;
  saveAccount: (
    oldName: string | null,
    newName: string,
    account: TradingAccount
  ) => Promise<boolean>;
  deleteAccount: (name: string) => void;
  resetAccountTrades: (name: string) => void;
  addOrUpdateTrade: (trade: Omit<Trade, 'id'>, editId?: number | null) => Trade;
  deleteTrade: (id: number) => void;
  appendTradesToAccount: (
    accountName: string,
    newTrades: Trade[],
    brokerPatch?: Partial<NonNullable<TradingAccount['br']>>
  ) => void;
  updateBrokerConfig: (
    accountName: string,
    updater: (prev: TradingAccount) => TradingAccount
  ) => void;
  addPsychologyLog: (log: Omit<PsychologyLog, 'id'>) => void;
  saveNote: (note: Partial<HybridNote> & { id?: number }) => HybridNote;
  deleteNote: (id: number) => void;
  togglePinNote: (id: number) => void;
  addNoteComment: (noteId: number, text: string) => void;
  deleteNoteComment: (noteId: number, idx: number) => void;
  addNews: (date: string, item: EconomicNewsItem) => void;
  deleteNews: (date: string, idx: number) => void;
  importNewsArray: (items: (EconomicNewsItem | Record<string, unknown>)[]) => number;
  setStrategyRule: (strategyName: string, rules: string) => void;
  updatePreferences: (patch: {
    cur?: CurrencyCode;
    country?: string;
    theme?: 'dark' | 'light';
    lang?: 'id' | 'en';
    prof?: UserProfile;
    tz?: string;
    df?: string;
  }) => Promise<boolean>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<boolean>;
  resetSettings: () => void;
  addCustomChip: (key: keyof CustomChipStore, value: string) => void;
  addCustomNoteTag: (tag: string) => void;
  importJsonBundle: (raw: Record<string, unknown>) => boolean;
  wipeAllData: () => void;
  uploadImage: (file: File, options?: CompressOptions) => Promise<string>;
  discardUploadedImage: (url: string) => void;
  storageQuotaError: boolean;
}

const AppStateContext = createContext<AppContextValue | null>(null);

function loadUiPref(): { lang: 'id' | 'en'; theme: 'dark' | 'light' } {
  try {
    const raw = localStorage.getItem(UI_PREF_KEY);
    if (!raw) return { lang: 'id', theme: 'dark' };
    const parsed = JSON.parse(raw) as { lang?: string; theme?: string };
    return {
      lang: parsed.lang === 'en' ? 'en' : 'id',
      theme: parsed.theme === 'light' ? 'light' : 'dark',
    };
  } catch {
    return { lang: 'id', theme: 'dark' };
  }
}

function saveUiPref(lang: 'id' | 'en', theme: 'dark' | 'light'): void {
  try {
    localStorage.setItem(UI_PREF_KEY, JSON.stringify({ lang, theme }));
  } catch {
    // ignore storage limits
  }
}

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useConvexAuth();
  const { toast } = useToast();

  const viewerBundle = useQuery(api.users.getViewerBundle, isAuthenticated ? {} : 'skip');
  const workspaceData = useQuery(
    api.trades.getWorkspaceData,
    isAuthenticated ? {} : 'skip'
  );

  const generateUploadUrlMutation = useMutation(api.files.generateUploadUrl);
  const finalizeUploadMutation = useMutation(api.files.finalizeUpload);
  const deleteStorageFileMutation = useMutation(api.files.deleteStorageFile);

  const updatePreferencesMutation = useMutation(api.users.updatePreferences);
  const updateSettingsMutation = useMutation(api.users.updateSettings);
  const resetSettingsMutation = useMutation(api.users.resetSettings);
  const addCustomChipMutation = useMutation(api.users.addCustomChip);
  const addCustomNoteTagMutation = useMutation(api.users.addCustomNoteTag);

  const saveAccountMutation = useMutation(api.accounts.saveAccount);
  const deleteAccountMutation = useMutation(api.accounts.deleteAccount);
  const resetAccountTradesMutation = useMutation(api.accounts.resetAccountTrades);
  const updateBrokerConfigMutation = useMutation(api.accounts.updateBrokerConfig);

  const upsertTradeMutation = useMutation(api.trades.upsertTrade);
  const deleteTradeMutation = useMutation(api.trades.deleteTrade);
  const appendTradesMutation = useMutation(api.trades.appendTrades);
  const wipeAllUserDataMutation = useMutation(api.trades.wipeAllUserData);

  const saveNoteMutation = useMutation(api.journalExtras.saveNote);
  const deleteNoteMutation = useMutation(api.journalExtras.deleteNote);
  const togglePinNoteMutation = useMutation(api.journalExtras.togglePinNote);
  const addNoteCommentMutation = useMutation(api.journalExtras.addNoteComment);
  const deleteNoteCommentMutation = useMutation(api.journalExtras.deleteNoteComment);
  const addPsychologyLogMutation = useMutation(api.journalExtras.addPsychologyLog);
  const setStrategyRuleMutation = useMutation(api.journalExtras.setStrategyRule);
  const addNewsMutation = useMutation(api.journalExtras.addNews);
  const deleteNewsMutation = useMutation(api.journalExtras.deleteNews);
  const importNewsArrayMutation = useMutation(api.journalExtras.importNewsArray);
  const migrateLocalBundleMutation = useMutation(api.migration.migrateLocalBundle);

  const [uiPref, setUiPref] = useState(loadUiPref);
  const [optimisticAccName, setOptimisticAccName] = useState<string | null>(null);
  const [optimisticTheme, setOptimisticTheme] = useState<'dark' | 'light' | null>(null);
  const [optimisticLang, setOptimisticLang] = useState<'id' | 'en' | null>(null);
  const storageUrlMapRef = useRef<Map<string, Id<'_storage'>>>(new Map());

  // Keep storage CDN URL -> Id<'_storage'> reverse lookup populated
  useEffect(() => {
    const map = storageUrlMapRef.current;
    if (viewerBundle?.user.avatarStorageUrl && viewerBundle.user.avatarStorageId) {
      map.set(viewerBundle.user.avatarStorageUrl, viewerBundle.user.avatarStorageId);
    }
    if (workspaceData?.storageUrlPairs) {
      for (const pair of workspaceData.storageUrlPairs) {
        map.set(pair.url, pair.storageId);
      }
    }
  }, [viewerBundle, workspaceData]);

  // Sync language & theme attributes onto <html>
  const effectiveLang: 'id' | 'en' =
    optimisticLang ??
    (isAuthenticated && viewerBundle?.preferences.lang
      ? viewerBundle.preferences.lang
      : uiPref.lang);
  const effectiveTheme: 'dark' | 'light' =
    optimisticTheme ??
    (isAuthenticated && viewerBundle?.preferences.theme
      ? viewerBundle.preferences.theme
      : uiPref.theme);

  useEffect(() => {
    document.documentElement.dataset.theme = effectiveTheme;
    document.documentElement.lang = effectiveLang;
    saveUiPref(effectiveLang, effectiveTheme);
  }, [effectiveTheme, effectiveLang]);

  const reportError = useCallback(
    (err: unknown, fallback = 'Gagal menyinkronkan data ke Convex.') => {
      let msg = fallback;
      if (err instanceof ConvexError) {
        const data = err.data as { message?: string } | string | null;
        if (typeof data === 'string' && data) {
          msg = data;
        } else if (data && typeof data === 'object' && typeof data.message === 'string' && data.message) {
          msg = data.message;
        } else if (err.message) {
          msg = err.message;
        }
      } else if (err instanceof Error && err.message) {
        msg = err.message;
      }
      toast(msg, 'err');
    },
    [toast]
  );

  const partitionUrls = useCallback((urls: string[] = []) => {
    const imageStorageIds: Id<'_storage'>[] = [];
    const imageUrls: string[] = [];
    const map = storageUrlMapRef.current;
    for (const u of urls) {
      if (!u) continue;
      const sid = map.get(u);
      if (sid) {
        imageStorageIds.push(sid);
      } else if (!u.startsWith('data:')) {
        imageUrls.push(u);
      }
    }
    return { imageStorageIds, imageUrls };
  }, []);

  const uploadImage = useCallback(
    async (file: File, options: CompressOptions = {}): Promise<string> => {
      const blob = await compressImageToBlob(file, options);
      const uploaded = await uploadBlobToConvex(
        blob,
        () => generateUploadUrlMutation({}),
        (args) => finalizeUploadMutation(args)
      );
      storageUrlMapRef.current.set(uploaded.url, uploaded.storageId);
      return uploaded.url;
    },
    [generateUploadUrlMutation, finalizeUploadMutation]
  );

  const discardUploadedImage = useCallback(
    (url: string) => {
      if (!isAuthenticated || !url) return;
      const storageId = storageUrlMapRef.current.get(url);
      if (!storageId) return;
      storageUrlMapRef.current.delete(url);
      void deleteStorageFileMutation({ storageId }).catch(() => {
        // Best-effort orphan upload cleanup
      });
    },
    [isAuthenticated, deleteStorageFileMutation]
  );

  const state = useMemo<AppState>(() => {
    const defAcc = DEFAULT_ACCOUNT();
    const defSettings = DEFAULT_SETTINGS();

    const accRecord: Record<string, TradingAccount> = {};
    if (workspaceData?.accounts.length) {
      for (const entry of workspaceData.accounts) {
        accRecord[entry.name] = entry.account;
      }
    } else {
      accRecord['My Account'] = defAcc;
    }

    const serverAcc = viewerBundle?.preferences.activeAccountName;
    const preferredAcc = optimisticAccName && accRecord[optimisticAccName]
      ? optimisticAccName
      : serverAcc && accRecord[serverAcc]
        ? serverAcc
        : Object.keys(accRecord)[0] || 'My Account';

    return {
      ACC: accRecord,
      acc: preferredAcc,
      cur: (viewerBundle?.preferences.cur as CurrencyCode) || 'USD',
      notes: workspaceData?.notes || [],
      news: workspaceData?.news || {},
      rules: workspaceData?.rules || {},
      psy: workspaceData?.psy || [],
      lang: effectiveLang,
      country: viewerBundle?.preferences.country || 'ID',
      theme: effectiveTheme,
      prof: {
        name: viewerBundle?.user.name || '',
        user: viewerBundle?.user.username || '',
        email: viewerBundle?.user.email || '',
        av: viewerBundle?.user.avatarUrl || '',
      },
      settings: viewerBundle?.settings
        ? {
            dir: viewerBundle.settings.dir,
            sess: viewerBundle.settings.sess,
            emo: viewerBundle.settings.emo,
            start: viewerBundle.settings.start,
            hide: viewerBundle.settings.hide,
            tz: viewerBundle.settings.tz,
            df: viewerBundle.settings.df,
            plan: viewerBundle.settings.plan,
            bill: viewerBundle.settings.bill,
            since: viewerBundle.settings.since,
            trialEndsAt: viewerBundle.settings.trialEndsAt,
            isTrialActive: viewerBundle.settings.isTrialActive,
            currentPeriodEnd: viewerBundle.settings.currentPeriodEnd,
            isLifetimeActive: viewerBundle.settings.isLifetimeActive,
            subStatus: viewerBundle.settings.subStatus,
            nt: viewerBundle.settings.nt,
          }
        : defSettings,
      customChips: viewerBundle?.customChips || {},
      customNoteTags: viewerBundle?.customNoteTags || [],
    };
  }, [
    workspaceData,
    viewerBundle,
    optimisticAccName,
    effectiveLang,
    effectiveTheme,
  ]);

  const setTheme = useCallback(
    (theme: 'dark' | 'light') => {
      setOptimisticTheme(theme);
      setUiPref((prev) => {
        saveUiPref(prev.lang, theme);
        return { ...prev, theme };
      });
      if (isAuthenticated) {
        void updatePreferencesMutation({ theme })
          .then(() => setOptimisticTheme(null))
          .catch((e) => {
            setOptimisticTheme(null);
            reportError(e);
          });
      }
    },
    [isAuthenticated, updatePreferencesMutation, reportError]
  );

  const setActiveAccount = useCallback(
    (name: string) => {
      if (!state.ACC[name]) return;
      setOptimisticAccName(name);
      if (isAuthenticated) {
        void updatePreferencesMutation({ activeAccountName: name })
          .then(() => setOptimisticAccName(null))
          .catch((e) => {
            setOptimisticAccName(null);
            reportError(e);
          });
      }
    },
    [state.ACC, isAuthenticated, updatePreferencesMutation, reportError]
  );

  const mapTradeToServer = useCallback(
    (trade: Omit<Trade, 'id'>, clientId?: number) => {
      const { imageStorageIds, imageUrls } = partitionUrls(trade.imgs || []);
      const shotSid = trade.shot ? storageUrlMapRef.current.get(trade.shot) : undefined;
      return {
        clientId,
        bid: trade.bid,
        src: trade.src,
        sym: trade.sym,
        dir: trade.dir,
        date: trade.date,
        entry: trade.entry,
        exit: trade.exit,
        sl: trade.sl,
        tp: trade.tp,
        pnl: trade.pnl,
        rr: trade.rr,
        lot: trade.lot,
        sess: trade.sess,
        emo: trade.emo,
        conf: trade.conf,
        strat: trade.strat,
        note: trade.note,
        imageStorageIds,
        imageUrls,
        shotStorageId: shotSid,
        shotUrl: !shotSid && trade.shot && !trade.shot.startsWith('data:') ? trade.shot : undefined,
        f: trade.f,
      };
    },
    [partitionUrls]
  );

  const saveAccount = useCallback(
    async (
      oldName: string | null,
      newName: string,
      accountData: TradingAccount
    ): Promise<boolean> => {
      if (!isAuthenticated) return false;
      try {
        await saveAccountMutation({
          oldName,
          newName,
          bal: accountData.bal,
          dd: accountData.dd,
          ddd: accountData.ddd,
          type: accountData.type,
          ddType: accountData.ddType,
          target: accountData.target,
          br: accountData.br,
        });
        if (!oldName && accountData.t?.length) {
          await appendTradesMutation({
            accountName: newName,
            trades: accountData.t.map((trade, idx) =>
              mapTradeToServer(trade, trade.id || idx + 1)
            ),
          });
        }
        return true;
      } catch (e) {
        reportError(e);
        return false;
      }
    },
    [isAuthenticated, saveAccountMutation, appendTradesMutation, mapTradeToServer, reportError]
  );

  const deleteAccount = useCallback(
    (name: string) => {
      if (!isAuthenticated) return;
      void deleteAccountMutation({ name }).catch((e) => reportError(e));
    },
    [isAuthenticated, deleteAccountMutation, reportError]
  );

  const resetAccountTrades = useCallback(
    (name: string) => {
      if (!isAuthenticated) return;
      void resetAccountTradesMutation({ name }).catch((e) => reportError(e));
    },
    [isAuthenticated, resetAccountTradesMutation, reportError]
  );

  const addOrUpdateTrade = useCallback(
    (trade: Omit<Trade, 'id'>, editId?: number | null): Trade => {
      const current = state.ACC[state.acc];
      const nextId = editId || Math.max(0, ...(current?.t || []).map((x) => x.id)) + 1;
      const saved: Trade = { id: nextId, ...trade };

      if (isAuthenticated) {
        void upsertTradeMutation({
          accountName: state.acc,
          editClientId: editId ?? null,
          trade: mapTradeToServer(trade, nextId),
        }).catch((e) => reportError(e));
      }
      return saved;
    },
    [state.ACC, state.acc, isAuthenticated, upsertTradeMutation, mapTradeToServer, reportError]
  );

  const deleteTrade = useCallback(
    (id: number) => {
      if (!isAuthenticated) return;
      void deleteTradeMutation({
        accountName: state.acc,
        clientId: id,
      }).catch((e) => reportError(e));
    },
    [state.acc, isAuthenticated, deleteTradeMutation, reportError]
  );

  const appendTradesToAccount = useCallback(
    (
      accountName: string,
      newTrades: Trade[],
      brokerPatch?: Partial<NonNullable<TradingAccount['br']>>
    ) => {
      if (!isAuthenticated) return;
      const target = state.ACC[accountName];
      const mergedBr =
        target?.br && brokerPatch ? { ...target.br, ...brokerPatch } : undefined;
      void appendTradesMutation({
        accountName,
        trades: newTrades.map((t) => mapTradeToServer(t, t.id)),
        brokerPatch: mergedBr,
      }).catch((e) => reportError(e));
    },
    [state.ACC, isAuthenticated, appendTradesMutation, mapTradeToServer, reportError]
  );

  const updateBrokerConfig = useCallback(
    (accountName: string, updater: (prev: TradingAccount) => TradingAccount) => {
      if (!isAuthenticated) return;
      const target = state.ACC[accountName];
      if (!target) return;
      const nextAcc = updater(target);
      void updateBrokerConfigMutation({
        accountName,
        br: nextAcc.br,
        clearBroker: !nextAcc.br,
      }).catch((e) => reportError(e));
    },
    [state.ACC, isAuthenticated, updateBrokerConfigMutation, reportError]
  );

  const addPsychologyLog = useCallback(
    (log: Omit<PsychologyLog, 'id'>) => {
      if (!isAuthenticated) return;
      void addPsychologyLogMutation({
        clientId: Date.now(),
        date: log.date,
        emo: log.emo,
        score: log.score,
        revenge: log.revenge,
        note: log.note,
      }).catch((e) => reportError(e));
    },
    [isAuthenticated, addPsychologyLogMutation, reportError]
  );

  const saveNote = useCallback(
    (note: Partial<HybridNote> & { id?: number }): HybridNote => {
      const now = Date.now();
      const { imageStorageIds, imageUrls } = partitionUrls(note.imgs || []);
      const result: HybridNote = {
        id: note.id || now,
        title: note.title || '',
        body: note.body || '',
        bodyHtml: note.bodyHtml,
        tags: note.tags || [],
        imgs: note.imgs || [],
        pin: note.pin ? 1 : 0,
        ts: note.ts || now,
        up: now,
        cm: note.cm || [],
      };

      if (isAuthenticated) {
        void saveNoteMutation({
          clientId: note.id,
          title: result.title,
          body: result.body,
          bodyHtml: result.bodyHtml,
          tags: result.tags,
          imageStorageIds,
          imageUrls,
          pin: result.pin,
          ts: result.ts,
        }).catch((e) => reportError(e));
      }
      return result;
    },
    [isAuthenticated, partitionUrls, saveNoteMutation, reportError]
  );

  const deleteNote = useCallback(
    (id: number) => {
      if (!isAuthenticated) return;
      void deleteNoteMutation({ clientId: id }).catch((e) => reportError(e));
    },
    [isAuthenticated, deleteNoteMutation, reportError]
  );

  const togglePinNote = useCallback(
    (id: number) => {
      if (!isAuthenticated) return;
      void togglePinNoteMutation({ clientId: id }).catch((e) => reportError(e));
    },
    [isAuthenticated, togglePinNoteMutation, reportError]
  );

  const addNoteComment = useCallback(
    (noteId: number, text: string) => {
      if (!isAuthenticated) return;
      void addNoteCommentMutation({ clientId: noteId, text }).catch((e) =>
        reportError(e)
      );
    },
    [isAuthenticated, addNoteCommentMutation, reportError]
  );

  const deleteNoteComment = useCallback(
    (noteId: number, idx: number) => {
      if (!isAuthenticated) return;
      void deleteNoteCommentMutation({ clientId: noteId, idx }).catch((e) =>
        reportError(e)
      );
    },
    [isAuthenticated, deleteNoteCommentMutation, reportError]
  );

  const addNews = useCallback(
    (date: string, item: EconomicNewsItem) => {
      if (!isAuthenticated) return;
      void addNewsMutation({ date, ...item }).catch((e) => reportError(e));
    },
    [isAuthenticated, addNewsMutation, reportError]
  );

  const deleteNews = useCallback(
    (date: string, idx: number) => {
      if (!isAuthenticated) return;
      const target = (state.news[date] || [])[idx];
      if (!target) return;
      void deleteNewsMutation({
        date,
        ev: target.ev,
        time: target.time,
      }).catch((e) => reportError(e));
    },
    [isAuthenticated, state.news, deleteNewsMutation, reportError]
  );

  const importNewsArray = useCallback(
    (items: (EconomicNewsItem | Record<string, unknown>)[]): number => {
      const normalized: {
        date: string;
        time: string;
        cur: string;
        ev: string;
        imp: NewsImpact;
        act: string;
        fc: string;
        pv: string;
      }[] = [];

      for (const item of items) {
        const n = item as Record<string, unknown>;
        const date = String(n.date || '');
        const ev = String(n.event || n.ev || '');
        if (!date || !ev) continue;
        const impRaw = String(n.impact || n.imp || 'Low');
        const imp: NewsImpact =
          impRaw === 'High' || impRaw === 'Medium' ? impRaw : 'Low';
        normalized.push({
          date,
          time: String(n.time || ''),
          cur: String(n.cur || n.currency || '').toUpperCase(),
          ev,
          imp,
          act: String(n.actual || n.act || ''),
          fc: String(n.forecast || n.fc || ''),
          pv: String(n.previous || n.pv || ''),
        });
      }

      if (isAuthenticated && normalized.length > 0) {
        void importNewsArrayMutation({ items: normalized }).catch((e) =>
          reportError(e)
        );
      }
      return normalized.length;
    },
    [isAuthenticated, importNewsArrayMutation, reportError]
  );

  const setStrategyRule = useCallback(
    (strategyName: string, rules: string) => {
      if (!isAuthenticated) return;
      void setStrategyRuleMutation({ strategyName, rules }).catch((e) =>
        reportError(e)
      );
    },
    [isAuthenticated, setStrategyRuleMutation, reportError]
  );

  const updatePreferences = useCallback(
    async (patch: {
      cur?: CurrencyCode;
      country?: string;
      theme?: 'dark' | 'light';
      lang?: 'id' | 'en';
      prof?: UserProfile;
      tz?: string;
      df?: string;
    }): Promise<boolean> => {
      if (patch.theme !== undefined || patch.lang !== undefined) {
        if (patch.theme !== undefined) setOptimisticTheme(patch.theme);
        if (patch.lang !== undefined) setOptimisticLang(patch.lang);
        setUiPref((prev) => {
          const next = {
            lang: patch.lang ?? prev.lang,
            theme: patch.theme ?? prev.theme,
          };
          saveUiPref(next.lang, next.theme);
          return next;
        });
      }
      if (!isAuthenticated) return false;

      const avatarSid = patch.prof?.av
        ? storageUrlMapRef.current.get(patch.prof.av)
        : undefined;
      const clearAvatar =
        patch.prof !== undefined && !patch.prof.av ? true : undefined;

      try {
        await updatePreferencesMutation({
          cur: patch.cur,
          country: patch.country,
          theme: patch.theme,
          lang: patch.lang,
          name: patch.prof?.name,
          username: patch.prof?.user,
          avatarStorageId: avatarSid,
          clearAvatar,
          tz: patch.tz,
          df: patch.df,
        });
        if (patch.theme !== undefined) setOptimisticTheme(null);
        if (patch.lang !== undefined) setOptimisticLang(null);
        return true;
      } catch (e) {
        if (patch.theme !== undefined) setOptimisticTheme(null);
        if (patch.lang !== undefined) setOptimisticLang(null);
        reportError(e);
        return false;
      }
    },
    [isAuthenticated, updatePreferencesMutation, reportError]
  );

  const updateSettings = useCallback(
    async (patch: Partial<AppSettings>): Promise<boolean> => {
      if (!isAuthenticated) return false;
      try {
        await updateSettingsMutation({
          dir: patch.dir,
          sess: patch.sess,
          emo: patch.emo,
          start: patch.start,
          hide: patch.hide,
          tz: patch.tz,
          df: patch.df,
          nt: patch.nt,
        });
        return true;
      } catch (e) {
        reportError(e);
        return false;
      }
    },
    [isAuthenticated, updateSettingsMutation, reportError]
  );

  const resetSettings = useCallback(() => {
    if (!isAuthenticated) return;
    void resetSettingsMutation({}).catch((e) => reportError(e));
  }, [isAuthenticated, resetSettingsMutation, reportError]);

  const addCustomChip = useCallback(
    (key: keyof CustomChipStore, value: string) => {
      if (!isAuthenticated) return;
      void addCustomChipMutation({ key, value }).catch((e) => reportError(e));
    },
    [isAuthenticated, addCustomChipMutation, reportError]
  );

  const addCustomNoteTag = useCallback(
    (tag: string) => {
      if (!isAuthenticated) return;
      void addCustomNoteTagMutation({ tag }).catch((e) => reportError(e));
    },
    [isAuthenticated, addCustomNoteTagMutation, reportError]
  );

  const importJsonBundle = useCallback(
    (j: Record<string, unknown>): boolean => {
      if (!isAuthenticated) return false;

      let accMap: Record<string, TradingAccount> | null = null;
      if (j.acc && typeof j.acc === 'object') {
        accMap = j.acc as Record<string, TradingAccount>;
      } else if (typeof j.name === 'string' && j.data && typeof j.data === 'object') {
        accMap = { [j.name]: j.data as TradingAccount };
      }
      if (!accMap) return false;

      const runImport = async () => {
        const uploadDataUrlIfNeeded = async (src: string): Promise<Id<'_storage'> | string | null> => {
          if (!src) return null;
          if (!src.startsWith('data:image/')) return src;
          try {
            const uploaded = await uploadBlobToConvex(
              dataUrlToBlob(src),
              () => generateUploadUrlMutation({}),
              (args) => finalizeUploadMutation(args)
            );
            storageUrlMapRef.current.set(uploaded.url, uploaded.storageId);
            return uploaded.storageId;
          } catch {
            return null;
          }
        };

        const accounts = await Promise.all(
          Object.entries(accMap!).map(async ([name, acc]) => ({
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
                const imgsRes = await Promise.all((tr.imgs || []).map(uploadDataUrlIfNeeded));
                const shotRes = tr.shot ? await uploadDataUrlIfNeeded(tr.shot) : null;
                const imageStorageIds = imgsRes.filter(
                  (x): x is Id<'_storage'> => typeof x === 'string' && !x.startsWith('http')
                );
                const imageUrls = imgsRes.filter(
                  (x): x is string => typeof x === 'string' && x.startsWith('http')
                );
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
                  imageStorageIds,
                  imageUrls,
                  shotStorageId: shotIsStorage ? (shotRes as Id<'_storage'>) : undefined,
                  shotUrl: !shotIsStorage && typeof shotRes === 'string' ? shotRes : undefined,
                  f: tr.f,
                };
              })
            ),
          }))
        );

        const rawNotes = j.notes ? normalizeLegacyNotes(j.notes) : [];
        const notes = await Promise.all(
          rawNotes.map(async (n) => {
            const imgsRes = await Promise.all((n.imgs || []).map(uploadDataUrlIfNeeded));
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

        const psy = Array.isArray(j.psy)
          ? (j.psy as PsychologyLog[]).map((p, idx) => ({
              clientId: p.id || Date.now() + idx,
              date: p.date,
              emo: p.emo,
              score: Number(p.score) || 3,
              revenge: Boolean(p.revenge),
              note: p.note || '',
            }))
          : [];

        const rules =
          j.rules && typeof j.rules === 'object'
            ? Object.entries(j.rules as Record<string, string>).map(([strategyName, text]) => ({
                strategyName,
                rules: String(text || ''),
              }))
            : [];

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
        if (j.news && typeof j.news === 'object') {
          for (const [date, items] of Object.entries(
            j.news as Record<string, EconomicNewsItem[]>
          )) {
            if (!Array.isArray(items)) continue;
            for (const it of items) {
              news.push({
                date,
                time: it.time || '',
                cur: it.cur || 'USD',
                ev: it.ev || '',
                imp: it.imp || 'Low',
                act: it.act || '',
                fc: it.fc || '',
                pv: it.pv || '',
              });
            }
          }
        }

        await migrateLocalBundleMutation({
          accounts,
          notes,
          psy,
          rules,
          news,
        });
      };

      void runImport().catch((e) => reportError(e));
      return true;
    },
    [
      isAuthenticated,
      generateUploadUrlMutation,
      finalizeUploadMutation,
      migrateLocalBundleMutation,
      reportError,
    ]
  );

  const wipeAllData = useCallback(() => {
    if (!isAuthenticated) return;
    setOptimisticAccName(null);
    void wipeAllUserDataMutation({}).catch((e) => reportError(e));
  }, [isAuthenticated, wipeAllUserDataMutation, reportError]);

  const activeAccount =
    state.ACC[state.acc] || Object.values(state.ACC)[0] || DEFAULT_ACCOUNT();
  const trades = activeAccount.t || [];
  const isCloudLoading =
    isAuthenticated && (viewerBundle === undefined || workspaceData === undefined);

  return (
    <AppStateContext.Provider
      value={{
        state,
        activeAccount,
        trades,
        isCloudLoading,
        setTheme,
        setActiveAccount,
        saveAccount,
        deleteAccount,
        resetAccountTrades,
        addOrUpdateTrade,
        deleteTrade,
        appendTradesToAccount,
        updateBrokerConfig,
        addPsychologyLog,
        saveNote,
        deleteNote,
        togglePinNote,
        addNoteComment,
        deleteNoteComment,
        addNews,
        deleteNews,
        importNewsArray,
        setStrategyRule,
        updatePreferences,
        updateSettings,
        resetSettings,
        addCustomChip,
        addCustomNoteTag,
        importJsonBundle,
        wipeAllData,
        uploadImage,
        discardUploadedImage,
        storageQuotaError: false,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
};

export function useAppState(): AppContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used inside AppStateProvider');
  return ctx;
}
