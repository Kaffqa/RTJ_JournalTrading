export interface HelpGuideItem {
  id: string;
  keywords: string;
  titleId: string;
  titleEn: string;
  stepsId: string[];
  stepsEn: string[];
  route?: string;
  routeLabelId?: string;
  routeLabelEn?: string;
}

export const HELP_GUIDE_ITEMS: HelpGuideItem[] = [
  {
    id: 'start',
    keywords: 'mulai setup awal akun balance drawdown strategi pemula start onboarding',
    titleId: 'Urutan Mulai Cepat (4 Langkah)',
    titleEn: 'Quick Start Order (4 Steps)',
    stepsId: [
      'Buka menu Akun untuk mengatur saldo awal, mata uang, target profit, dan batas drawdown.',
      'Buat aturan entry di menu Strategi agar performa tiap setup terukur otomatis di Analitik.',
      'Catat trade pertama di Tambah Trade (Manual / Voice Entry) atau hubungkan broker di Integrasi Broker.',
      'Pantau Score Index, Kalender P&L, dan ekspor Sertifikat Kinerja PNG/Video.',
    ],
    stepsEn: [
      'Open Account to configure starting balance, currency, profit target, and drawdown limits.',
      'Create setup rules in Strategies so each playbook is tracked in Analytics.',
      'Log your first trade in Add Trade (Manual / Voice Entry) or connect a broker in Broker Integration.',
      'Track Score Index, P&L Calendar, and export PNG/Video Performance Certificates.',
    ],
    route: '/app/account',
    routeLabelId: 'Buka Pengaturan Akun',
    routeLabelEn: 'Open Account Setup',
  },
  {
    id: 'mt5-ea',
    keywords: 'mt5 mt4 ctrader ea webhook desktop web terminal metatrader auto sync realtime',
    titleId: 'Sambung MT5 / MT4 / cTrader (Auto-Sync 0 Detik)',
    titleEn: 'Connect MT5 / MT4 / cTrader (Real-Time Auto-Sync)',
    stepsId: [
      'Wajib menggunakan aplikasi MT5 / MT4 / cTrader Desktop (Windows/Mac). Web Terminal browser & aplikasi HP tidak mendukung Expert Advisor.',
      'Di Integrasi Broker pilih MT5/MT4/cTrader -> Buat Sync Token -> unduh file script (.mq5 / .mq4 / .cs).',
      'Pindahkan file ke MQL5/Experts (atau MQL4/Experts), buka di MetaEditor lalu tekan F7 (Compile) sampai 0 errors.',
      'Di MetaTrader buka Tools -> Options -> Expert Advisors -> centang Allow algorithmic trading & Allow WebRequest, lalu masukkan URL Webhook RTJ.',
      'Aktifkan tombol Algo Trading (hijau) lalu tarik EA ke 1 chart apa saja. Semua pair di akun itu otomatis masuk saat posisi ditutup.',
    ],
    stepsEn: [
      'Requires MT5 / MT4 / cTrader Desktop (Windows/Mac). Browser Web Terminals and mobile apps do not support Expert Advisors.',
      'In Broker Integration choose MT5/MT4/cTrader -> Generate Sync Token -> download the pre-configured script (.mq5 / .mq4 / .cs).',
      'Copy the file to MQL5/Experts (or MQL4/Experts), open in MetaEditor, and press F7 (Compile) until 0 errors.',
      'In MetaTrader open Tools -> Options -> Expert Advisors -> enable Allow algorithmic trading & Allow WebRequest, then add the RTJ Webhook URL.',
      'Turn on Algo Trading (green) and attach the EA to any single chart. Every closed trade on that account syncs automatically.',
    ],
    route: '/app/broker',
    routeLabelId: 'Buka Integrasi Broker',
    routeLabelEn: 'Open Broker Integration',
  },
  {
    id: 'crypto-api',
    keywords: 'binance bybit kraken bitunix ibkr interactive brokers api key read only flex',
    titleId: 'Sambung Binance, Bybit, Kraken, Bitunix & IBKR',
    titleEn: 'Connect Binance, Bybit, Kraken, Bitunix & IBKR',
    stepsId: [
      'Buat API Key baru di dashboard exchange Anda dengan izin READ-ONLY saja (JANGAN aktifkan izin Trade atau Withdraw).',
      'Untuk Interactive Brokers, buat Activity Flex Query (Trades, format XML) dan aktifkan Flex Web Service untuk mendapatkan Flex Token & Query ID.',
      'Tempel kredensial di modal broker RTJ. Semua kunci dienkripsi AES-256-GCM di server dan ditarik otomatis tiap 30 menit atau via tombol Sync Sekarang.',
      'Jika exchange memblokir IP region cloud (HTTP 451/403), gunakan jalur Impor CSV di halaman yang sama.',
    ],
    stepsEn: [
      'Create a new API Key in your exchange dashboard with READ-ONLY permission only (NEVER enable Trade or Withdraw).',
      'For Interactive Brokers, create an Activity Flex Query (Trades, XML format) and enable Flex Web Service to get your Flex Token & Query ID.',
      'Paste credentials into the RTJ broker modal. Keys are encrypted with AES-256-GCM on the server and synced every 30 minutes or via Sync Now.',
      'If an exchange geo-blocks cloud IPs (HTTP 451/403), use the CSV Import section on the same page.',
    ],
    route: '/app/broker',
    routeLabelId: 'Buka Integrasi Broker',
    routeLabelEn: 'Open Broker Integration',
  },
  {
    id: 'csv-import',
    keywords: 'csv html impor import statement tradingview matchtrader tradelocker coinbase duplikat',
    titleId: 'Impor File CSV / HTML (Anti-Duplikat)',
    titleEn: 'Import CSV / HTML Statements (Anti-Duplicate)',
    stepsId: [
      'Ekspor riwayat trading (Account Statement / Trade History) berformat .csv atau .html dari MT4/MT5, TradingView, MatchTrader, TradeLocker, Binance, Bybit, atau Coinbase.',
      'Buka Integrasi Broker -> bagian Impor Statement CSV / HTML -> pilih akun tujuan -> tarik file ke kotak unggah.',
      'Sistem otomatis mem-parsing transaksi dan melewati trade yang sudah pernah diimpor agar tidak dobel.',
    ],
    stepsEn: [
      'Export your Trade History / Account Statement (.csv or .html) from MT4/MT5, TradingView, MatchTrader, TradeLocker, Binance, Bybit, or Coinbase.',
      'Open Broker Integration -> CSV / HTML Statement Import -> select target account -> drag and drop the file.',
      'The parser imports trades cleanly and skips any previously imported records automatically.',
    ],
    route: '/app/broker',
    routeLabelId: 'Buka Area Impor',
    routeLabelEn: 'Open Import Area',
  },
  {
    id: 'trade-voice',
    keywords: 'tambah trade basic pro mode smc ict fvg voice entry suara dikte ketik cepat rr',
    titleId: 'Basic vs Pro Mode & Voice Trade Entry',
    titleEn: 'Basic vs Pro Mode & Voice Trade Entry',
    stepsId: [
      'Basic Mode cocok untuk input cepat (pair, buy/sell, entry, exit, P&L, lot, catatan).',
      'Pro Mode (Plus/Pro) menambahkan tag konfluensi SMC/ICT (FVG, OB, Liquidity, CISD), emosi, dan Setup Grade A+ sampai E.',
      'Voice Entry (Pro): klik Voice Entry (Bicara) di Chrome/Edge lalu ucapkan contoh: "Buy emas 0.1 lot di 2750 stop loss 2740 tp 2780 profit 150 dollar".',
      'Jika sedang di tempat ramai atau memakai Firefox, klik tombol Ketik Cepat di sebelahnya untuk mengetik kalimat dikte langsung.',
    ],
    stepsEn: [
      'Basic Mode is built for fast logging (symbol, buy/sell, entry, exit, P&L, lot, notes).',
      'Pro Mode (Plus/Pro) adds SMC/ICT confluence tags (FVG, OB, Liquidity, CISD), emotions, and A+ to E setup grading.',
      'Voice Entry (Pro): click Voice Entry (Speak) in Chrome/Edge and say e.g. "Buy gold 0.1 lot at 2750 stop loss 2740 tp 2780 profit 150 dollar".',
      'In noisy places or on Firefox, click Quick Dictate right beside it to type the dictation sentence directly.',
    ],
    route: '/app/add',
    routeLabelId: 'Buka Tambah Trade',
    routeLabelEn: 'Open Add Trade',
  },
  {
    id: 'certificate',
    keywords: 'sertifikat certificate studio png video mp4 webm suara geser drag background',
    titleId: 'Sertifikat Kinerja (PNG HD & Video MP4/WebM)',
    titleEn: 'Performance Certificate Studio (HD PNG & Video)',
    stepsId: [
      'Pilih trade yang ingin dicetak di menu Sertifikat Kinerja, lalu pilih mode Image/Video Studio atau Share Report.',
      'Geser (drag) langsung gambar di kanvas preview untuk mengatur posisi objek, dan atur zoom/blur di tab Adjust.',
      'Paket Plus membuka PNG HD 2x & upload background sendiri; paket Pro membuka 22 video background & ekspor Video MP4/WebM bersuara.',
    ],
    stepsEn: [
      'Pick a trade in Certificate Studio, then switch between Image/Video Studio or Share Report.',
      'Drag directly on the preview canvas to reposition the backdrop, and fine-tune zoom/blur in the Adjust tab.',
      'Plus unlocks 2x HD PNG & custom uploads; Pro unlocks 22 video backdrops & MP4/WebM video export with audio.',
    ],
    route: '/app/certificate',
    routeLabelId: 'Buka Sertifikat Studio',
    routeLabelEn: 'Open Certificate Studio',
  },
  {
    id: 'billing',
    keywords: 'paket free plus pro lifetime upgrade harga bayar midtrans qris va promo',
    titleId: 'Paket Free, Plus, Pro & Pembayaran Midtrans',
    titleEn: 'Free, Plus, Pro Plans & Midtrans Payments',
    stepsId: [
      'Paket Free gratis selamanya (1 akun, catat trade tanpa batas, analitik inti, ekspor CSV/JSON).',
      'Paket Plus membuka hingga 3 akun, Pro Mode, Psikologi, Kalender penuh, Impor CSV/HTML, dan Sertifikat PNG HD.',
      'Paket Pro membuka akun tanpa batas, Broker Auto-Sync (MT4/MT5/cTrader/Crypto/IBKR), Voice Entry, dan Sertifikat Video.',
      'Pembayaran via QRIS, Virtual Account (BCA/Mandiri/BNI/BRI/Permata), dan GoPay aktif otomatis real-time setelah terverifikasi Midtrans.',
    ],
    stepsEn: [
      'Free is free forever (1 account, unlimited trade logs, core analytics, CSV/JSON export).',
      'Plus unlocks up to 3 accounts, Pro Mode, Psychology, full Calendar, CSV/HTML Import, and HD PNG Certificates.',
      'Pro unlocks unlimited accounts, Broker Auto-Sync (MT4/MT5/cTrader/Crypto/IBKR), Voice Entry, and Video Certificates.',
      'Payments via QRIS, Virtual Account (BCA/Mandiri/BNI/BRI/Permata), and GoPay activate automatically in real time once confirmed.',
    ],
    route: '/app/settings',
    routeLabelId: 'Lihat Paket & Billing',
    routeLabelEn: 'View Plans & Billing',
  },
  {
    id: 'security',
    keywords: 'keamanan data backup ekspor json csv hapus akun password lupa sandi',
    titleId: 'Keamanan Data, Backup & Ganti Password',
    titleEn: 'Data Security, Backup & Password Management',
    stepsId: [
      'Seluruh jurnal tersinkronisasi aman di cloud Convex dan terisolasi per akun.',
      'Anda dapat mengunduh backup penuh JSON atau CSV kapan saja di Pengaturan -> Data.',
      'Ganti password akun dapat dilakukan di Pengaturan -> Akun, atau gunakan Lupa Password (OTP 6 digit via email) di layar masuk.',
    ],
    stepsEn: [
      'All journal records sync securely to Convex cloud and stay strictly isolated per user account.',
      'You can export a full JSON or CSV backup anytime under Settings -> Data.',
      'Update your password in Settings -> Account, or use Forgot Password (6-digit email OTP) on the sign-in screen.',
    ],
    route: '/app/settings',
    routeLabelId: 'Buka Pengaturan',
    routeLabelEn: 'Open Settings',
  },
];
