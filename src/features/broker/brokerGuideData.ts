export interface BrokerPlatformGuide {
  warningId: string;
  warningEn: string;
  stepsId: string[];
  stepsEn: string[];
  tipId?: string;
  tipEn?: string;
}

export const BROKER_PLATFORM_GUIDES: Record<string, BrokerPlatformGuide> = {
  MT5: {
    warningId:
      'Memerlukan MetaTrader 5 Desktop (Windows/Mac) atau VPS untuk menjalankan EA. Trade yang dibuka/ditutup dari MT5 di HP tetap otomatis tersinkronisasi selama MT5 Desktop/VPS login di akun yang sama.',
    warningEn:
      'Requires MetaTrader 5 Desktop (Windows/Mac) or a VPS to run the EA. Trades placed/closed from MT5 Mobile still auto-sync as long as MT5 Desktop/VPS is logged into the same account.',
    stepsId: [
      'Pilih akun jurnal RTJ, klik Buat Sync Token & File EA, lalu klik Unduh RTJ_AutoSync_MT5.mq5.',
      'Di MT5 Desktop buka menu File -> Open Data Folder -> buka folder MQL5 -> Experts, lalu tempel file RTJ_AutoSync_MT5.mq5 di sana (timpa jika sudah ada file lama).',
      'Tekan F4 di MT5 untuk membuka MetaEditor -> buka RTJ_AutoSync_MT5.mq5 -> tekan F7 (Compile) dan pastikan hasilnya 0 errors.',
      'Kembali ke MT5, buka Tools -> Options -> tab Expert Advisors -> centang "Allow algorithmic trading" DAN "Allow WebRequest for listed URL".',
      'Klik "+ add new URL", tempel Webhook URL RTJ (cukup domainnya atau URL penuh), lalu klik OK.',
      'Pastikan tombol "Algo Trading" di toolbar atas MT5 menyala HIJAU.',
      'Di panel Navigator (kiri) -> klik kanan Expert Advisors -> Refresh -> tarik RTJ_AutoSync_MT5 ke 1 chart apa saja -> di tab Common centang "Allow Algo Trading" -> klik OK.',
      'Cek tab Experts di bagian bawah MT5: saat pertama dipasang, EA otomatis menarik riwayat 90 hari terakhir (ubah lewat parameter InpSyncHistoryDays; isi 0 untuk semua riwayat). Setelah muncul "RTJ AutoSync MT5 backfill selesai", setiap posisi baru yang ditutup (PC maupun HP) ikut masuk otomatis.',
    ],
    stepsEn: [
      'Select your RTJ journal account, click Generate Sync Token & EA, then click Download RTJ_AutoSync_MT5.mq5.',
      'In MT5 Desktop open File -> Open Data Folder -> MQL5 -> Experts, and paste RTJ_AutoSync_MT5.mq5 there (replace any older file).',
      'Press F4 in MT5 to open MetaEditor -> open RTJ_AutoSync_MT5.mq5 -> press F7 (Compile) and verify 0 errors.',
      'Back in MT5, open Tools -> Options -> Expert Advisors -> check both "Allow algorithmic trading" AND "Allow WebRequest for listed URL".',
      'Click "+ add new URL", paste the RTJ Webhook URL, and click OK.',
      'Make sure the "Algo Trading" button on the top MT5 toolbar is GREEN.',
      'In the left Navigator panel -> right-click Expert Advisors -> Refresh -> drag RTJ_AutoSync_MT5 onto any single chart -> on Common tab check "Allow Algo Trading" -> click OK.',
      'Check the Experts tab at the bottom: on startup, the EA automatically backfills the last 90 days (adjust via InpSyncHistoryDays; 0 = all history). Once you see "RTJ AutoSync MT5 backfill selesai", every new closed position (PC or Mobile) syncs in real time.',
    ],
    tipId:
      'Tips: Jika sebelumnya sudah memakai EA lama, unduh ulang file terbaru lalu Compile ulang (F7) agar fitur backfill riwayat aktif. Jika muncul HTTP -1 (err=4014), pastikan URL Webhook terdaftar di Allow WebRequest. Untuk history sangat besar, Anda juga tetap bisa memakai tab Import CSV/HTML.',
    tipEn:
      'Tip: If you used an older EA file, re-download the latest script and re-compile (F7) to enable automatic history backfill. If you see HTTP -1 (err=4014), confirm the Webhook URL is added under Allow WebRequest. For very large archives, Import CSV/HTML remains available.',
  },
  MT4: {
    warningId:
      'Memerlukan MetaTrader 4 Desktop (Windows/Mac) atau VPS untuk menjalankan EA. Trade dari MT4 HP tetap otomatis tersinkronisasi selama MT4 Desktop/VPS aktif di akun yang sama.',
    warningEn:
      'Requires MetaTrader 4 Desktop (Windows/Mac) or a VPS to run the EA. Trades from MT4 Mobile still auto-sync while MT4 Desktop/VPS is running on the same account.',
    stepsId: [
      'Pilih akun jurnal RTJ, klik Buat Sync Token & File EA, lalu unduh file RTJ_AutoSync_MT4.mq4.',
      'Di MT4 Desktop buka File -> Open Data Folder -> MQL4 -> Experts, lalu tempel file tersebut.',
      'Tekan F4 (MetaEditor) -> buka RTJ_AutoSync_MT4.mq4 -> tekan F7 (Compile) sampai 0 errors.',
      'Kembali ke MT4 -> Tools -> Options -> tab Expert Advisors -> centang "Allow automated trading" DAN "Allow WebRequest for listed URL" -> tempel Webhook URL RTJ -> klik OK.',
      'Pastikan tombol "AutoTrading" di toolbar atas MT4 menyala HIJAU.',
      'Klik kanan Expert Advisors di Navigator -> Refresh -> tarik RTJ_AutoSync_MT4 ke 1 chart apa saja -> centang "Allow live trading" -> klik OK.',
      'Cek tab Experts di bawah MT4: saat aktif, EA otomatis menarik riwayat 90 hari terakhir (parameter InpSyncHistoryDays; 0 = semua). Pastikan di tab Account History Anda klik kanan -> All History agar seluruh riwayat terlihat oleh EA.',
    ],
    stepsEn: [
      'Select your RTJ journal account, click Generate Sync Token & EA, then download RTJ_AutoSync_MT4.mq4.',
      'In MT4 Desktop open File -> Open Data Folder -> MQL4 -> Experts and paste the file.',
      'Press F4 (MetaEditor) -> open RTJ_AutoSync_MT4.mq4 -> press F7 (Compile) until 0 errors.',
      'Back in MT4 -> Tools -> Options -> Expert Advisors -> check "Allow automated trading" AND "Allow WebRequest for listed URL" -> paste the RTJ Webhook URL -> click OK.',
      'Ensure the "AutoTrading" button on the top MT4 toolbar is GREEN.',
      'Right-click Expert Advisors in Navigator -> Refresh -> attach RTJ_AutoSync_MT4 to any chart -> check "Allow live trading" -> click OK.',
      'Check the Experts tab below: on startup, the EA automatically backfills the last 90 days (InpSyncHistoryDays; 0 = all). Right-click the Account History tab -> All History so MT4 exposes older orders to the EA.',
    ],
    tipId:
      'Tips: MT4 hanya mengirim history yang sedang tampil di filter tab Account History. Jika memakai EA versi lama, unduh ulang & compile ulang (F7). Untuk arsip sangat besar, unggah report HTML di tab Import CSV/HTML.',
    tipEn:
      'Tip: MT4 only exposes closed orders matching the active filter in the Account History tab. If using an older EA, re-download & re-compile (F7). For very large archives, upload your HTML report via Import CSV/HTML.',
  },
  cTrader: {
    warningId:
      'Memerlukan cTrader Desktop (tab Automate) atau cTrader Cloud. Trade dari HP tetap ikut tersinkronisasi selama cBot berjalan pada akun yang sama.',
    warningEn:
      'Requires cTrader Desktop (Automate tab) or cTrader Cloud. Mobile trades sync automatically while the cBot is running on the same account.',
    stepsId: [
      'Klik Buat Sync Token & File EA, lalu unduh file RTJ_AutoSync_cTrader.cs.',
      'Buka cTrader Desktop -> masuk ke tab Automate -> cBots -> klik New cBot.',
      'Buka file .cs yang baru diunduh dengan Notepad, salin semua isinya, lalu timpa seluruh kode di editor cTrader.',
      'Klik tombol Build di atas editor dan pastikan status Build Succeeded (0 errors).',
      'Tambahkan 1 instance cBot ke pair apa saja, lalu klik tombol Play (Start) dan izinkan akses jaringan jika diminta.',
      'Saat pertama berjalan, cBot otomatis menarik riwayat 90 hari terakhir (atur lewat parameter Sync History Days; isi 0 untuk semua). Selanjutnya setiap posisi yang ditutup (PC maupun HP) langsung terkirim real-time ke RTJ.',
    ],
    stepsEn: [
      'Click Generate Sync Token & EA, then download RTJ_AutoSync_cTrader.cs.',
      'Open cTrader Desktop -> go to Automate -> cBots -> click New cBot.',
      'Open the downloaded .cs file in a text editor, copy all code, and replace the template in cTrader.',
      'Click Build and verify Build Succeeded (0 errors).',
      'Add one cBot instance to any symbol, press Play (Start), and grant network access if prompted.',
      'On startup, the cBot automatically backfills the last 90 days (adjustable via Sync History Days; 0 = all). Every new closed position (PC or Mobile) then syncs to RTJ in real time.',
    ],
  },
  Binance: {
    warningId:
      '100% Cloud Auto-Sync (cocok untuk trading di HP tanpa PC!). Wajib izin READ-ONLY saja — matikan Enable Trading & Withdrawals. Kunci dienkripsi AES-256-GCM.',
    warningEn:
      '100% Cloud Auto-Sync (works even if you trade strictly on mobile!). Use READ-ONLY permission only — disable Trading & Withdrawals. Keys are encrypted with AES-256-GCM.',
    stepsId: [
      'Buka aplikasi/web Binance -> Profile -> API Management -> Create API -> pilih System generated.',
      'Beri nama label (misal "RTJ ReadOnly") lalu selesaikan verifikasi keamanan 2FA.',
      'Pada API Restrictions, pastikan HANYA "Enable Reading" yang dicentang (jangan centang Spot/Futures Trading atau Withdraw).',
      'Salin API Key dan Secret Key, lalu tempel pada kolom di bawah dan klik Simpan.',
      'Cloud RTJ otomatis menarik Futures Realized PnL setiap 30 menit, atau tekan Sync Sekarang kapan saja.',
    ],
    stepsEn: [
      'Open Binance app/web -> Profile -> API Management -> Create API -> System generated.',
      'Give it a label (e.g. "RTJ ReadOnly") and complete 2FA security verification.',
      'Under API Restrictions, keep ONLY "Enable Reading" checked (never enable Trading or Withdrawals).',
      'Copy the API Key and Secret Key, paste them below, and click Save.',
      'RTJ Cloud automatically pulls Futures Realized PnL every 30 minutes, or click Sync Now anytime.',
    ],
  },
  Bybit: {
    warningId:
      '100% Cloud Auto-Sync (jalan di HP tanpa perlu PC menyala!). Wajib izin READ-ONLY (Contract / Positions / Closed P&L saja).',
    warningEn:
      '100% Cloud Auto-Sync (works for mobile traders with no PC required!). Use READ-ONLY permission (Contract / Positions / Closed P&L only).',
    stepsId: [
      'Buka Bybit -> menu API -> Create New Key -> pilih System-generated API Keys.',
      'Pilih "API Transaction" lalu pilih izin "Read-Only" (jangan pilih Read-Write).',
      'Centang bagian Contract / Positions / Closed P&L, lalu simpan dan selesaikan 2FA.',
      'Salin API Key & API Secret, tempel di kolom bawah, lalu klik Simpan — riwayat Linear Closed PnL otomatis ditarik tiap 30 menit.',
    ],
    stepsEn: [
      'Open Bybit -> API -> Create New Key -> System-generated API Keys.',
      'Select "API Transaction" and choose "Read-Only" (never Read-Write).',
      'Check Contract / Positions / Closed P&L, save, and complete 2FA.',
      'Copy API Key & API Secret below and click Save — Linear Closed PnL syncs automatically every 30 minutes.',
    ],
  },
  Kraken: {
    warningId:
      '100% Cloud Auto-Sync (tanpa PC menyala). Wajib izin READ-ONLY (centang Query Closed Orders & Trades saja).',
    warningEn:
      '100% Cloud Auto-Sync (no PC needed). Use READ-ONLY permission (enable Query Closed Orders & Trades only).',
    stepsId: [
      'Buka Kraken -> Security -> API -> Create API Key.',
      'Hanya aktifkan izin "Query Closed Orders & Trades" (biarkan semua izin order/withdraw mati).',
      'Salin API Key dan Private Key (Base64), lalu tempel pada kolom di bawah dan klik Simpan.',
      'RTJ menarik riwayat trade secara otomatis tiap 30 menit atau via tombol Sync Sekarang.',
    ],
    stepsEn: [
      'Open Kraken -> Security -> API -> Create API Key.',
      'Enable only "Query Closed Orders & Trades" (leave all order/withdraw permissions off).',
      'Copy your API Key and Base64 Private Key, paste them below, and click Save.',
      'RTJ pulls trade history automatically every 30 minutes or via Sync Now.',
    ],
  },
  Bitunix: {
    warningId:
      '100% Cloud Auto-Sync (tanpa PC menyala). Wajib izin READ-ONLY (tanpa Trade / Withdraw). Kunci dienkripsi AES-256-GCM.',
    warningEn:
      '100% Cloud Auto-Sync (no PC needed). Use READ-ONLY permission (disable Trade / Withdraw). Keys are encrypted with AES-256-GCM.',
    stepsId: [
      'Buka Bitunix -> API Management -> Create API.',
      'Pilih izin Read-Only saja lalu selesaikan verifikasi keamanan.',
      'Salin API Key & Secret Key, tempel di bawah, lalu klik Simpan untuk sinkronisasi otomatis tiap 30 menit.',
    ],
    stepsEn: [
      'Open Bitunix -> API Management -> Create API.',
      'Select Read-Only permission only and complete security verification.',
      'Copy your API Key & Secret Key, paste them below, and click Save for automatic 30-minute sync.',
    ],
  },
  'Interactive Brokers': {
    warningId:
      '100% Cloud Read-Only menggunakan IBKR Flex Web Service (Flex Token + Query ID), jalan otomatis tanpa PC menyala.',
    warningEn:
      '100% Cloud Read-Only using IBKR Flex Web Service (Flex Token + Query ID), syncs automatically with no PC required.',
    stepsId: [
      'Login ke IBKR Client Portal -> Performance & Reports -> Flex Queries.',
      'Buat Activity Flex Query baru, centang bagian Trades (format XML), simpan, lalu catat Query ID-nya.',
      'Buka Flex Web Service Configuration -> aktifkan layanan -> salin Flex Token.',
      'Tempel Flex Token dan Query ID di kolom bawah lalu klik Simpan.',
    ],
    stepsEn: [
      'Sign in to IBKR Client Portal -> Performance & Reports -> Flex Queries.',
      'Create a new Activity Flex Query with Trades enabled (XML format), save, and note the Query ID.',
      'Open Flex Web Service Configuration -> enable the service -> copy the Flex Token.',
      'Paste your Flex Token and Query ID below and click Save.',
    ],
  },
};

export const CSV_EXPORT_GUIDES: {
  platform: string;
  stepsId: string;
  stepsEn: string;
}[] = [
  {
    platform: 'MT4 / MT5',
    stepsId: 'Tab History -> klik kanan -> Report -> HTML (simpan file .html).',
    stepsEn: 'History tab -> right-click -> Report -> HTML (save .html file).',
  },
  {
    platform: 'TradingView',
    stepsId: 'Panel Trading bawah -> Account History / Trade History -> Export CSV.',
    stepsEn: 'Bottom Trading Panel -> Account History / Trade History -> Export CSV.',
  },
  {
    platform: 'MatchTrader & TradeLocker',
    stepsId: 'Menu History / Closed Positions -> tombol Export CSV atau Statement HTML.',
    stepsEn: 'History / Closed Positions menu -> Export CSV or HTML Statement.',
  },
  {
    platform: 'Binance / Bybit / Coinbase',
    stepsId: 'Orders -> Trade History / Realized P&L -> Export Statement (.csv).',
    stepsEn: 'Orders -> Trade History / Realized P&L -> Export Statement (.csv).',
  },
];
