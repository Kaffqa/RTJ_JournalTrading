export type CurrencyCode = 'USD' | 'IDR' | 'EUR' | 'JPY' | 'GBP';
export type AccountType = 'Funded Account' | 'Evaluation' | 'Personal Account' | 'Demo';
export type DrawdownType = 'static' | 'trailing';
export type PlanId = 'free' | 'plus' | 'pro';
export type BillingCycle = 'month' | 'year' | 'life';
export type TradeSource = 'manual' | 'csv' | 'broker' | 'voice';
export type NewsImpact = 'High' | 'Medium' | 'Low';

export interface ProTradeFields {
  ac?: string;      // Asset Class
  tt?: string;      // Trade Type
  plan?: string;    // Followed my plan: 'Yes' | 'No'
  prr?: string;     // Planned R:R
  et?: string;      // Entry Time
  xt?: string;      // Exit Time
  par?: string[];   // Partials
  add?: string[];   // Add-ons
  mae?: string;     // Max Adverse Excursion
  mfe?: string;     // Max Favorable Excursion
  xr?: string;      // Exit Reason
  pb?: string;      // Playbook
  lq?: string[];    // Liquidity Target
  cf?: string[];    // Confluences
  cm?: string[];    // Confirmations
  bn?: string[];    // Bonus
  pl?: string;      // Post-loss entry
  ps?: string[];    // Positive emotions
  ng?: string[];    // Negative emotions
  gr?: string;      // Grade: A+..E (and legacy F)
}

export interface Trade {
  id: number;
  bid?: string;
  src?: TradeSource;
  sym: string;
  dir: 'Buy' | 'Sell';
  date: string;
  entry: string | number;
  exit: string | number;
  sl: string | number;
  tp: string | number;
  pnl: number;
  rr: number;
  lot: number;
  sess: string;
  emo: string;
  conf: string[];
  strat: string;
  note: string;
  imgs: string[];
  shot?: string | null;
  f?: ProTradeFields;
}

export interface BrokerSyncLog {
  t: number;
  m: string;
}

export interface BrokerConfig {
  name: string;
  ab: string;
  c: string;
  type: 'mt' | 'api' | 'csv';
  login?: string;
  server?: string;
  auto: boolean;
  demo: boolean;
  err?: number;
  last: number;
  log: BrokerSyncLog[];
  rid?: string;
}

export interface TradingAccount {
  bal: number;
  dd: number;
  ddd?: number; // Daily Drawdown
  type: AccountType;
  ddType: DrawdownType;
  target: number;
  t: Trade[];
  br?: BrokerConfig;
}

export interface EconomicNewsItem {
  time: string;
  cur: string;
  ev: string;
  imp: NewsImpact;
  act: string;
  fc: string;
  pv: string;
}

export interface PsychologyLog {
  id: number;
  date: string;
  emo: string;
  score: number;
  revenge: boolean;
  note: string;
}

export interface NoteComment {
  t: string;
  ts: number;
}

export interface HybridNote {
  id: number;
  title: string;
  body: string;      // Plaintext or markdown/summary
  bodyHtml?: string; // Sanitized Notion-style rich HTML (with headings, lists, to-do checkboxes)
  tags: string[];
  imgs: string[];
  pin: number;       // 0 | 1
  ts: number;
  up: number;
  cm: NoteComment[];
}

export interface UserProfile {
  name: string;
  user: string;
  email?: string;
  av?: string;
}

export interface AppSettings {
  dir: 'Buy' | 'Sell';
  sess: string;
  emo: string;
  start: string;
  hide: number;
  tz: string;
  df: string;
  plan: PlanId;
  bill: BillingCycle;
  since: number;
  trialEndsAt?: number;
  isTrialActive?: boolean;
  currentPeriodEnd?: number | null;
  isLifetimeActive?: boolean;
  subStatus?: 'active' | 'expired' | 'canceled';
  nt: {
    dd: number;
    tg: number;
    cf: number;
  };
}

export interface CustomChipStore {
  ex?: string[];
  pb?: string[];
  lq?: string[];
  cf?: string[];
  cm?: string[];
  bn?: string[];
  ps?: string[];
  ng?: string[];
}

export interface PersistedJournalData {
  ACC: Record<string, TradingAccount>;
  notes: HybridNote[];
  news: Record<string, EconomicNewsItem[]>;
  rules: Record<string, string>;
  psy: PsychologyLog[];
  cur: CurrencyCode;
  acc: string;
  pref: {
    lang: 'id' | 'en';
    country: string;
    theme: 'dark' | 'light';
    prof: UserProfile;
  };
}
