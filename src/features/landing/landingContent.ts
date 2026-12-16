export type BiText = readonly [id: string, en: string];

export type LandingSectionKey =
  | 'hero'
  | 'brokerStrip'
  | 'featuresOverview'
  | 'guardrails'
  | 'spotlight'
  | 'workflow'
  | 'pricing'
  | 'support'
  | 'faq'
  | 'footer';

/**
 * Sakelar visibilitas tiap section Landing Page.
 * Ubah ke `false` jika ingin menyembunyikan section tertentu tanpa menghapus kode.
 */
export const SECTION_VISIBILITY: Record<LandingSectionKey, boolean> = {
  hero: true,
  brokerStrip: true,
  featuresOverview: true,
  guardrails: true,
  spotlight: true,
  workflow: true,
  pricing: true,
  support: true,
  faq: true,
  footer: true,
};

export interface NavLinkItem {
  href: string;
  label: BiText;
}

export const LANDING_NAV = {
  brandName: 'ROAD TO JOURNAL',
  links: [
    { href: '#features', label: ['Fitur', 'Features'] },
    { href: '#guardrails', label: ['Kendali Risiko', 'Risk Guard'] },
    { href: '#workflow', label: ['Alur Kerja', 'Workflow'] },
    { href: '#pricing', label: ['Harga', 'Pricing'] },
    { href: '#faq', label: ['FAQ', 'FAQ'] },
  ] satisfies NavLinkItem[],
};

export const LANDING_HERO = {
  badgeTag: ['BARU · v3.0', 'NEW · v3.0'] as BiText,
  badgeText: [
    'Jurnal Eksekusi · Prop Firm Guard · Liquid Glass',
    'Execution Journal · Prop Firm Guard · Liquid Glass',
  ] as BiText,
  floatingPills: [
    {
      pos: 'tl' as const,
      title: 'XAUUSD',
      meta: '+3.0R · Grade A+',
      tone: 'gn' as const,
    },
    {
      pos: 'tr' as const,
      title: 'Trailing DD',
      meta: ['Aman · 82% Buffer', 'Safe · 82% Buffer'] as BiText,
      tone: 'blue' as const,
    },
    {
      pos: 'bl' as const,
      title: 'Voice Entry',
      meta: 'ID / EN Parser',
      tone: 'violet' as const,
    },
    {
      pos: 'br' as const,
      title: 'Score Index',
      meta: '7-Axis Analytics',
      tone: 'gn' as const,
    },
  ],
  headlineLine1: ['Trading Lebih Terukur.', 'Trade With Clarity.'] as BiText,
  headlineLine2: ['Konsisten Tanpa FOMO.', 'Master Your Discipline.'] as BiText,
  subtitle: [
    'Satu ruang kerja cepat untuk auto-sync MT5/MT4/cTrader & Crypto/IBKR, catat via suara/CSV, jaga batas drawdown Prop Firm, audit psikologi, dan cetak sertifikat performa.',
    'One fast workspace for real-time MT5/MT4/cTrader & Crypto/IBKR auto-sync, voice/CSV capture, Prop Firm drawdown guard, psychology audits, and performance certificates.',
  ] as BiText,
  primaryCta: ['Coba Pro Gratis 14 Hari', 'Start 14-Day Free Pro Trial'] as BiText,
  secondaryCta: ['Lihat Fitur Utama', 'Explore Features'] as BiText,
  triptych: {
    leftCard: {
      tag: ['CATAT OTOMATIS', 'FAST CAPTURE'] as BiText,
      title: ['Auto-Sync, Suara & CSV', 'Auto-Sync, Voice & CSV'] as BiText,
      sampleTranscript: [
        '"Buy emas 0.3 lot di 2655 tp 2679 sl 2647 profit 420"',
        '"Buy gold 0.3 lot at 2655 tp 2679 sl 2647 profit 420"',
      ] as BiText,
      parsedSymbol: 'XAUUSD',
      parsedSide: 'LONG',
      parsedPnl: '+$420',
      metrics: [
        { k: 'Lot', v: '0.30' },
        { k: 'Entry', v: '2655' },
        { k: 'TP', v: '2679' },
      ],
    },
    centerCard: {
      badge: ['PROP FIRM GUARD · REAL-TIME', 'PROP FIRM GUARD · REAL-TIME'] as BiText,
      title: ['Dashboard Ekuitas & Drawdown', 'Equity & Drawdown Guard'] as BiText,
      targetLabel: ['Progress Target Prop Firm', 'Prop Firm Target Progress'] as BiText,
      safeBadge: ['Trailing Floor Aman', 'Trailing Floor Safe'] as BiText,
    },
    rightCard: {
      tag: ['CERTIFICATE STUDIO', 'CERTIFICATE STUDIO'] as BiText,
      title: ['Kartu & Video P&L', 'Trade Card & Video'] as BiText,
      pairLine: 'XAUUSD · LONDON SESSION',
      pnl: '+$840.00',
      metaLine: '+3.0R · Grade A+ · 9:16 / 16:9',
      hidePnlLabel: ['Mode Sembunyikan P&L Tersedia', 'Hide P&L Mode Included'] as BiText,
    },
  },
};

export const BROKER_STRIP = {
  label: [
    'KOMPATIBEL DENGAN FORMAT RIWAYAT BROKER POPULER',
    'COMPATIBLE WITH POPULAR BROKER & PLATFORM EXPORTS',
  ] as BiText,
  items: [
    'MetaTrader 4',
    'MetaTrader 5',
    'cTrader',
    'Match-Trader',
    'TradeLocker',
    'TradingView CSV',
    'Binance / Bybit',
  ],
};

export type FeaturePreviewKind =
  | 'dashboard'
  | 'capture'
  | 'psychology'
  | 'calendar'
  | 'notes'
  | 'certificate';

export interface GeneralFeatureItem {
  id: FeaturePreviewKind;
  pill: BiText;
  title: BiText;
  desc: BiText;
  accent: 'blue' | 'gn' | 'violet';
}

export const FEATURES_OVERVIEW = {
  tag: ['FITUR UTAMA RTJ', 'CORE RTJ CAPABILITIES'] as BiText,
  title: [
    'Semua Alat Evaluasi Trader dalam Satu Layar.',
    'Every Trading Evaluation Tool Unified in One Screen.',
  ] as BiText,
  subtitle: [
    'Dirancang agar Anda tidak perlu berpindah antara spreadsheet, catatan terpisah, dan editor gambar—semua data eksekusi saling terhubung otomatis.',
    'Built so you never have to jump between spreadsheets, scattered notes, and image editors—every trade metric stays connected automatically.',
  ] as BiText,
  items: [
    {
      id: 'dashboard',
      pill: ['Analitik Inti', 'Core Analytics'],
      title: ['Dashboard Ekuitas & Score Index', 'Equity Dashboard & Score Index'],
      desc: [
        'Pantau kurva pertumbuhan saldo, Win Rate, Profit Factor, dan skor konsistensi 7-sumbu secara real-time dengan filter periode 7H, 30H, atau bulanan.',
        'Track your live equity curve, Win Rate, Profit Factor, and 7-axis consistency Score Index with instant 7D, 30D, and monthly filters.',
      ],
      accent: 'gn',
    },
    {
      id: 'capture',
      pill: ['Input Cepat', 'Fast Logging'],
      title: ['Dikte Suara, Pro Mode & Impor CSV', 'Voice Entry, Pro Mode & CSV Sync'],
      desc: [
        'Catat trade dengan suara berbahasa Indonesia/Inggris, form Pro (Grade A+–E, MAE/MFE, Partials, multi-screenshot), atau impor CSV MT4/MT5/TradingView.',
        'Dictate trades in ID/EN, log Pro fields (Grade A+–E, MAE/MFE, Partials, multi-screenshots), or import MT4/MT5/TradingView CSV histories.',
      ],
      accent: 'blue',
    },
    {
      id: 'psychology',
      pill: ['Audit Emosi', 'Emotion Audit'],
      title: ['Psikologi Trading & Deteksi FOMO', 'Psychology & Revenge Detection'],
      desc: [
        'Bandingkan langsung Win Rate dan Net P&L saat Anda mengeksekusi dengan tenang/disiplin dibanding saat FOMO atau Revenge Trading.',
        'Directly compare Win Rate and Net P&L when executing calmly and disciplined versus FOMO or Revenge Trading sessions.',
      ],
      accent: 'violet',
    },
    {
      id: 'calendar',
      pill: ['Kalender & News', 'Calendar & News'],
      title: ['Kalender P&L & Jadwal Berita Ekonomi', 'P&L Calendar & Economic News'],
      desc: [
        'Visualisasikan profit dan loss harian dalam grid kalender bulanan lengkap dengan penanda berita High/Medium/Low impact.',
        'Inspect daily profit and loss across a monthly heatmap calendar paired with High/Medium/Low impact economic news markers.',
      ],
      accent: 'gn',
    },
    {
      id: 'notes',
      pill: ['Playbook & Catatan', 'Playbook & Notes'],
      title: ['Hybrid Notes & Strategy Playbook', 'Hybrid Notes & Strategy Playbook'],
      desc: [
        'Dokumentasikan aturan setup tiap strategi, tulis review bertag (TP/SL/BE/REVIEW), pin catatan penting, dan centang checklist pra-entry.',
        'Document setup rules per strategy, write tag-filtered reviews (TP/SL/BE/REVIEW), pin key playbooks, and use rich checklists.',
      ],
      accent: 'blue',
    },
    {
      id: 'certificate',
      pill: ['Share Studio', 'Share Studio'],
      title: ['2-in-1 Certificate & Video Studio', '2-in-1 Certificate & Video Studio'],
      desc: [
        'Render kartu profit PNG HD atau video MP4 (22 latar animasi + 4 latar HD) dalam rasio 9:16, 1:1, atau 16:9 lengkap dengan mode Hide P&L.',
        'Render HD PNG trade cards or MP4 videos (22 animated + 4 HD backdrops) in 9:16, 1:1, or 16:9 ratios with optional Hide P&L mode.',
      ],
      accent: 'violet',
    },
  ] satisfies GeneralFeatureItem[],
};

export const GUARDRAILS_SECTION = {
  tag: ['KENDALI RISIKO PROP FIRM', 'PROP FIRM RISK GUARD'] as BiText,
  title: [
    '3 Pilar Kendali Sebelum Breach Akun.',
    '3 Guardrails That Protect Your Account.',
  ] as BiText,
  subtitle: [
    'Batas risiko jelas agar Anda fokus pada kualitas eksekusi, bukan panik menghitung drawdown secara manual.',
    'Clear risk boundaries so you can focus on clean execution instead of guessing your remaining drawdown buffer.',
  ] as BiText,
  cards: [
    {
      tag: ['BATAS DRAWDOWN', 'DRAWDOWN GUARD'] as BiText,
      title: ['Static, Trailing & Daily DD', 'Static, Trailing & Daily DD'] as BiText,
      rows: [
        { k: ['Mode Pantauan', 'Tracking Mode'] as BiText, v: 'Static / Trailing' },
        { k: ['Alert Risiko', 'Risk Alert'] as BiText, v: ['Otomatis >50% & >80%', 'Auto >50% & >80%'] as BiText },
      ],
      bullets: [
        ['Hitung ulang equity floor tiap kali trade tersimpan', 'Recalculates equity floor on every saved trade'],
        ['Pantau batas rugi harian sebelum over-trading', 'Monitors daily loss limit before over-trading'],
      ] as BiText[],
    },
    {
      tag: ['SKOR KONSISTENSI', 'CONSISTENCY SCORE'] as BiText,
      title: ['RTJ Score Index 7-Sumbu', '7-Axis RTJ Score Index'] as BiText,
      rows: [
        { k: ['Dimensi Evaluasi', 'Evaluated Axes'] as BiText, v: '7 Metrics' },
        { k: ['Skala Penilaian', 'Score Range'] as BiText, v: '0 – 100 pts' },
      ],
      bullets: [
        ['Mengukur Win Rate, Profit Factor, R:R & Disiplin', 'Measures Win Rate, Profit Factor, R:R & Discipline'],
        ['Identifikasi kelemahan strategi dalam satu radar', 'Spot strategy weak points inside one radar chart'],
      ] as BiText[],
    },
    {
      tag: ['INTEGRASI & PRIVASI', 'SYNC & PRIVACY'] as BiText,
      title: ['CSV Broker & Backup Penuh', 'Broker CSV & Full Backup'] as BiText,
      rows: [
        { k: ['Format Ekspor', 'Export Formats'] as BiText, v: 'JSON / CSV / PNG / MP4' },
        { k: ['Penyimpanan Cloud', 'Cloud Storage'] as BiText, v: ['Convex Terisolasi', 'Isolated Convex'] as BiText },
      ],
      bullets: [
        ['Mapping otomatis Ticket, Symbol, Lot, SL/TP & Profit', 'Auto-maps Ticket, Symbol, Lot, SL/TP & Profit'],
        ['Sanitasi catatan aman & backup kapan saja', 'Sanitized notes & full JSON/CSV backup anytime'],
      ] as BiText[],
    },
  ],
};

export const SPOTLIGHT_BANNER = {
  title: [
    'Mulai gratis selamanya, data tetap 100% milik Anda.',
    'Start free forever—your journal data always stays 100% yours.',
  ] as BiText,
  subtitle: [
    'Tanpa lock-in. Ekspor seluruh riwayat jurnal, catatan playbook, dan statistik Anda ke CSV atau JSON kapan saja.',
    'Zero vendor lock-in. Export your entire trade history, playbook notes, and metrics to CSV or JSON anytime.',
  ] as BiText,
  chips: [
    'Dark & Light Liquid Glass',
    'Bilingual ID / EN',
    'Real-Time Cloud Sync',
    'MT4 / MT5 / cTrader / Match-Trader',
    '22 Video Cert Backdrops',
    'DOMPurify Safe Notes',
  ],
  tileLeft: { value: 'Rp0', label: ['FREE PLAN', 'FREE PLAN'] as BiText },
  tileRight: { value: '100%', label: ['DATA PRIVACY', 'DATA PRIVACY'] as BiText },
};

export const WORKFLOW_SECTION = {
  tag: ['ALUR EKSEKUSI HARIAN', 'DAILY EXECUTION LOOP'] as BiText,
  title: [
    'Empat Langkah dari Entry hingga Evaluasi Konsisten.',
    'Four Steps From Execution to Verified Consistency.',
  ] as BiText,
  subtitle: [
    'Dirancang agar proses mencatat tidak terasa seperti beban administrasi, melainkan sistem kendali sebelum order berikutnya.',
    'Built so journaling never feels like chore—it serves as your risk control system before placing the next order.',
  ] as BiText,
  steps: [
    {
      step: '01',
      title: ['Catat dalam 10 Detik', 'Capture in 10 Seconds'] as BiText,
      desc: [
        'Tarik trade otomatis dari MT5/MT4/cTrader & Crypto/IBKR, gunakan dikte suara, impor CSV/HTML, atau catat di Pro Mode lengkap dengan Grade A+–E.',
        'Auto-sync trades from MT5/MT4/cTrader & Crypto/IBKR, dictate via voice, import CSV/HTML, or log Pro Mode setups with A+–E grades and chart screenshots.',
      ] as BiText,
    },
    {
      step: '02',
      title: ['Jaga Batas Prop Firm', 'Guard Prop Firm Limits'] as BiText,
      desc: [
        'Cek jarak sisa Max Drawdown (Static/Trailing) dan Daily Drawdown agar akun selalu berada di zona aman.',
        'Check remaining Static/Trailing Max Drawdown and Daily Limits so your account always stays in the safe zone.',
      ] as BiText,
    },
    {
      step: '03',
      title: ['Audit Emosi & Playbook', 'Audit Emotions & Playbook'] as BiText,
      desc: [
        'Evaluasi selisih performa saat Disiplin vs FOMO dan rapikan aturan setup di Strategy Playbook & Hybrid Notes.',
        'Compare performance when Disciplined vs FOMO and refine setup rules inside Strategy Playbook & Hybrid Notes.',
      ] as BiText,
    },
    {
      step: '04',
      title: ['Cetak Bukti Kinerja', 'Showcase Performance'] as BiText,
      desc: [
        'Ekspor Trade Card PNG/MP4 (22 latar video) atau ringkasan Score Index & Kalender P&L bulanan Anda.',
        'Export MP4/PNG Trade Cards (22 video backdrops) or monthly Score Index & P&L Calendar summaries.',
      ] as BiText,
    },
  ],
};

export const PRICING_SECTION = {
  tag: ['HARGA & PAKET', 'PRICING & PLANS'] as BiText,
  title: [
    'Mulai Gratis, Upgrade Saat Akun Anda Berkembang.',
    'Start Free, Upgrade Only When You Outgrow It.',
  ] as BiText,
  subtitle: [
    'Daftar gratis langsung dapat 14 hari akses penuh Pro tanpa kartu kredit. Setelah selesai, akun otomatis beralih ke paket Free — data Anda tidak pernah dihapus.',
    'Sign up free and get 14 days of full Pro access with no credit card required. Afterwards your account automatically switches to Free—your data is never deleted.',
  ] as BiText,
};

export const SUPPORT_CARD = {
  tag: ['DUKUNGAN & ONBOARDING', 'SUPPORT & ONBOARDING'] as BiText,
  title: ['Siap Catat Trade Anda secara Real-Time?', 'Ready to Journal Your Trades in Real Time?'] as BiText,
  desc: [
    'Masuk dengan Google atau Email dalam hitungan detik untuk sinkronisasi cloud lintas perangkat, atau hubungi support kami untuk pertanyaan teknis.',
    'Sign in with Google or Email in seconds for real-time cross-device cloud sync, or contact our support team for technical questions.',
  ] as BiText,
};

export interface FaqEntry {
  q: BiText;
  a: BiText;
}

export const FAQ_SECTION = {
  tag: ['FAQ', 'FAQ'] as BiText,
  title: ['Pertanyaan Umum', 'Common Questions'] as BiText,
  subtitle: [
    'Jawaban ringkas mengenai cara mulai cepat, perhitungan drawdown prop firm, keamanan cloud Convex, dan impor riwayat broker.',
    'Concise technical answers on quick onboarding, prop firm drawdown math, Convex cloud security, and broker CSV imports.',
  ] as BiText,
  items: [
    {
      q: [
        'Apakah bisa langsung dipakai tanpa setup yang rumit?',
        'Can I get started without complex setup?',
      ],
      a: [
        'Ya. Daftar dalam 10 detik lewat Google OAuth atau Email/Password — pengguna baru langsung mendapat 14 hari akses penuh Pro tanpa kartu kredit. Setelah 14 hari berakhir, akun otomatis beralih ke paket Free tanpa kehilangan satu pun data trade Anda.',
        'Yes. Sign up in 10 seconds with Google OAuth or Email/Password—new users receive 14 days of full Pro access with no credit card required. After 14 days, your account automatically transitions to Free without deleting any trade data.',
      ],
    },
    {
      q: [
        'Bagaimana cara kerja pemantau Drawdown Prop Firm?',
        'How does the Prop Firm Drawdown Guard work?',
      ],
      a: [
        'Setiap akun mendukung mode Static maupun Trailing Drawdown serta batas Daily Drawdown. Dashboard menghitung ulang equity floor dan jarak buffer tersisa setiap kali Anda menyimpan atau mengimpor trade.',
        'Each account supports Static or Trailing Drawdown plus a Daily Drawdown limit. The dashboard recalculates your equity floor and remaining buffer whenever you save or import a trade.',
      ],
    },
    {
      q: [
        'Apakah catatan, screenshot, dan strategi saya aman?',
        'Are my notes, screenshots, and strategy data private?',
      ],
      a: [
        '100% milik Anda. Seluruh data tersimpan terisolasi per akun di database cloud Convex, catatan disanitasi aman dengan DOMPurify, dan dapat diekspor kapan saja ke JSON dan CSV.',
        '100% yours. All data is stored isolated per account in Convex Cloud, notes are sanitized with DOMPurify, and you can export to JSON and CSV anytime.',
      ],
    },
    {
      q: [
        'Apakah bisa impor riwayat trade dari MT4, MT5, atau TradingView?',
        'Can I import trade history from MT4, MT5, or TradingView?',
      ],
      a: [
        'Bisa. Halaman Integrasi Broker dilengkapi parser CSV yang memetakan Ticket, Time, Symbol, Type, Lot, Entry, SL/TP, dan Profit secara otomatis ke jurnal Anda.',
        'Yes. The Broker Integration page includes a CSV parser that maps Ticket, Time, Symbol, Type, Lot, Entry, SL/TP, and Profit automatically into your journal.',
      ],
    },
    {
      q: [
        'Apakah Landing Page dan aplikasi mendukung Dark Mode dan Light Mode?',
        'Do both the Landing Page and app support Dark Mode and Light Mode?',
      ],
      a: [
        'Ya. Anda dapat beralih antara Dark Obsidian Liquid Glass dan Light Air Crystal Glass kapan saja melalui tombol tema di navbar atau footer.',
        'Yes. You can switch between Dark Obsidian Liquid Glass and Light Air Crystal Glass anytime using the theme toggle in the navbar or footer.',
      ],
    },
  ] satisfies FaqEntry[],
};

export const FOOTER_CONTENT = {
  tagline: [
    'Platform trading journal Liquid Glass untuk retail trader, funded trader, dan prop firm challenge. Trade with discipline, grow with data.',
    'Liquid Glass trading journal workspace for retail traders, funded traders, and prop firm challenges. Trade with discipline, grow with data.',
  ] as BiText,
  riskNote: [
    'Peringatan Risiko: Trading Forex, CFD, komoditas, indeks, dan kripto mengandung risiko tinggi. Road to Journal adalah perangkat lunak pencatatan dan analitik, bukan penyedia sinyal atau penasehat keuangan.',
    'Risk Warning: Trading Forex, CFD, commodities, indices, and crypto carries high risk. Road to Journal is a journaling and analytics tool, not a signal provider or financial advisor.',
  ] as BiText,
  copyright: '© 2026 ROAD TO JOURNAL. All rights reserved.',
};
