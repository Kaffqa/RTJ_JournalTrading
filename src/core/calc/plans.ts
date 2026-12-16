import type { BillingCycle, PlanId } from '../types/journal';

export interface PlanDefinition {
  id: PlanId;
  name: string;
  headline: [string, string];
  subline: [string, string];
  prices: {
    month: number;
    year: number;
    life?: number;
  };
  notes?: Partial<Record<BillingCycle, [string, string]>>;
  features: [string, string][];
  footnote: [string, string];
  preLabel?: [string, string];
  featured?: boolean;
}

export const UNIFIED_PLANS: PlanDefinition[] = [
  {
    id: 'free',
    name: 'Free',
    headline: ['Jurnal untuk semua', 'Journal for everyone'],
    subline: [
      'Gratis selamanya untuk mulai mencatat dan mengevaluasi trading.',
      'Free forever to start logging and evaluating your trades.',
    ],
    prices: { month: 0, year: 0, life: 0 },
    features: [
      ['1 akun, catat trade tanpa batas (Basic Mode)', '1 account, unlimited trades (Basic Mode)'],
      ['Dashboard, equity curve, alert drawdown dan target', 'Dashboard, equity curve, drawdown & target alerts'],
      ['Journal + Score Index lengkap', 'Full Journal + Score Index'],
      ['Analytics inti: per sesi dan per simbol', 'Core analytics: by session & symbol'],
      ['P&L Calendar bulan berjalan', 'Current month P&L Calendar'],
      ['5 strategi dan catatan teks', '5 strategies and text notes'],
      ['Sertifikat PNG dengan 4 background bawaan', 'PNG certificate with 4 built-in backgrounds'],
      ['Export CSV / JSON, data selalu milikmu', 'Export CSV / JSON, your data stays yours'],
    ],
    footnote: [
      'Pengguna baru mendapat 14 hari akses penuh Pro gratis tanpa kartu kredit, lalu otomatis kembali ke Free.',
      'New users get 14 days of full Pro access free with no credit card, then automatically switch to Free.',
    ],
  },
  {
    id: 'plus',
    name: 'Plus',
    featured: true,
    headline: ['Jurnal serius', 'Serious journaling'],
    subline: [
      'Lebih banyak akun dan analisis lengkap.',
      'More accounts and full analysis.',
    ],
    prices: { month: 24999, year: 199000 },
    notes: {
      year: ['Setara Rp16.600 per bulan', 'About Rp16,600 per month'],
    },
    preLabel: ['Semua di Free, ditambah:', 'Everything in Free, plus:'],
    features: [
      ['Hingga 3 akun trading', 'Up to 3 trading accounts'],
      ['Pro Mode di Add Trade + Psikologi Trading', 'Pro Mode in Add Trade + Trading Psychology'],
      ['P&L Calendar semua riwayat + Catatan & Impor News', 'Full P&L Calendar history + News Log & Import'],
      ['Analytics lengkap: konfluensi, emosi, distribusi pair', 'Full analytics: confluence, emotion, pair distribution'],
      ['Strategi tanpa batas, Hybrid Notes dengan gambar & tag', 'Unlimited strategies, Hybrid Notes with images & tags'],
      ['Sertifikat PNG HD 2×, semua ukuran, background sendiri', '2× HD PNG certificate, all ratios, custom backgrounds'],
      ['Impor CSV / HTML dari broker', 'Broker CSV / HTML import'],
    ],
    footnote: [
      'Prabayar tanpa perpanjangan otomatis (non-auto-debit). Data tidak pernah dihapus.',
      'Prepaid without auto-renewal (non-auto-debit). Your data is never deleted.',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    headline: ['Trader profesional', 'Professional trader'],
    subline: [
      'Otomatis dan konten tanpa batas.',
      'Automation and unlimited content.',
    ],
    prices: { month: 49999, year: 399000, life: 999000 },
    notes: {
      month: ['Tanpa komitmen', 'No commitment'],
      year: ['Hemat 33% dari Rp599.988', 'Save 33% vs Rp599,988'],
      life: ['Founder Rp699.000 untuk 100 pembeli pertama', 'Founder Rp699,000 for the first 100 buyers'],
    },
    preLabel: ['Semua di Plus, ditambah:', 'Everything in Plus, plus:'],
    features: [
      ['Akun trading tanpa batas', 'Unlimited trading accounts'],
      ['Sambung broker otomatis (MT4, MT5, cTrader, Crypto, IBKR)', 'Auto broker sync (MT4, MT5, cTrader, Crypto, IBKR)'],
      ['Sertifikat video MP4/WebM dengan suara, 22 video background', 'MP4/WebM video certificate with audio, 22 video backgrounds'],
      ['Voice Trade Entry (Dikte Suara)', 'Voice Trade Entry Dictation'],
      ['Akses awal fitur baru & dukungan prioritas', 'Early access & priority support'],
    ],
    footnote: [
      'Prabayar tanpa perpanjangan otomatis (non-auto-debit).',
      'Prepaid without auto-renewal (non-auto-debit).',
    ],
  },
];
