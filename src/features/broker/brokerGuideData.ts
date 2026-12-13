export interface BrokerPlatformGuide {
  warningId: string;
  warningEn: string;
  stepsId: string[];
  stepsEn: string[];
}

export const BROKER_PLATFORM_GUIDES: Record<string, BrokerPlatformGuide> = {
  MT5: {
    warningId:
      'Khusus MetaTrader 5 Desktop (Windows/Mac). MT5 Web Terminal browser & aplikasi HP tidak mendukung Expert Advisor.',
    warningEn:
      'Requires MetaTrader 5 Desktop (Windows/Mac). Browser Web Terminal and mobile apps do not support Expert Advisors.',
    stepsId: [
      'Klik Buat Sync Token & File EA di bawah, lalu unduh file RTJ_AutoSync_MT5.mq5.',
      'Di MT5 Desktop buka File -> Open Data Folder -> MQL5 -> Experts, lalu tempel file tersebut.',
      'Klik ganda file .mq5 (MetaEditor terbuka) -> tekan F7 (Compile) sampai 0 errors.',
      'Buka Tools -> Options -> Expert Advisors -> centang Allow algorithmic trading & Allow WebRequest, lalu masukkan URL Webhook RTJ.',
      'Aktifkan tombol Algo Trading (hijau) lalu tarik EA ke 1 chart apa saja.',
    ],
    stepsEn: [
      'Click Generate Sync Token & EA below, then download RTJ_AutoSync_MT5.mq5.',
      'In MT5 Desktop open File -> Open Data Folder -> MQL5 -> Experts and paste the file.',
      'Double-click the .mq5 file (MetaEditor opens) -> press F7 (Compile) until 0 errors.',
      'Open Tools -> Options -> Expert Advisors -> enable Allow algorithmic trading & Allow WebRequest, then add the RTJ Webhook URL.',
      'Enable Algo Trading (green) and drag the EA onto any single chart.',
    ],
  },
  MT4: {
    warningId:
      'Khusus MetaTrader 4 Desktop (Windows/Mac). MT4 Web & HP tidak mendukung Expert Advisor.',
    warningEn:
      'Requires MetaTrader 4 Desktop (Windows/Mac). MT4 Web and mobile apps do not support Expert Advisors.',
    stepsId: [
      'Klik Buat Sync Token & File EA di bawah, lalu unduh file RTJ_AutoSync_MT4.mq4.',
      'Di MT4 Desktop buka File -> Open Data Folder -> MQL4 -> Experts, lalu tempel file tersebut.',
      'Klik ganda file .mq4 di MetaEditor -> tekan F7 (Compile) sampai 0 errors.',
      'Buka Tools -> Options -> Expert Advisors -> centang Allow automated trading & Allow WebRequest, lalu masukkan URL Webhook RTJ.',
      'Nyalakan tombol AutoTrading (hijau) lalu tarik EA ke 1 chart.',
    ],
    stepsEn: [
      'Click Generate Sync Token & EA below, then download RTJ_AutoSync_MT4.mq4.',
      'In MT4 Desktop open File -> Open Data Folder -> MQL4 -> Experts and paste the file.',
      'Double-click the .mq4 file in MetaEditor -> press F7 (Compile) until 0 errors.',
      'Open Tools -> Options -> Expert Advisors -> enable Allow automated trading & Allow WebRequest, then add the RTJ Webhook URL.',
      'Turn on AutoTrading (green) and attach the EA to any chart.',
    ],
  },
  cTrader: {
    warningId:
      'Memerlukan cTrader Desktop (tab Automate). cBot berjalan real-time saat posisi ditutup.',
    warningEn:
      'Requires cTrader Desktop (Automate tab). The cBot pushes trades in real time on position close.',
    stepsId: [
      'Klik Buat Sync Token & File EA di bawah, lalu unduh RTJ_AutoSync_cTrader.cs.',
      'Di cTrader Desktop masuk ke Automate -> cBots -> New cBot.',
      'Ganti seluruh kode dengan isi file .cs yang diunduh, lalu klik Build.',
      'Tambahkan 1 instance cBot ke chart mana saja dan klik Play.',
    ],
    stepsEn: [
      'Click Generate Sync Token & EA below, then download RTJ_AutoSync_cTrader.cs.',
      'In cTrader Desktop open Automate -> cBots -> New cBot.',
      'Replace the template code with the downloaded .cs file, then click Build.',
      'Add an instance to any chart and click Play.',
    ],
  },
  Binance: {
    warningId:
      'Wajib izin READ-ONLY saja (matikan Enable Trading & Enable Withdrawals). Kunci dienkripsi AES-256-GCM.',
    warningEn:
      'Use READ-ONLY permission only (disable Trading & Withdrawals). Keys are encrypted with AES-256-GCM.',
    stepsId: [
      'Buka Binance -> Profile -> API Management -> Create API (System generated).',
      'Pastikan hanya Enable Reading yang aktif (jangan centang Spot/Futures Trading atau Withdraw).',
      'Salin API Key dan Secret Key, lalu tempel pada kolom di bawah.',
      'Sinkronisasi menarik Futures Realized PnL otomatis setiap 30 menit atau via tombol Sync Sekarang.',
    ],
    stepsEn: [
      'Open Binance -> Profile -> API Management -> Create API (System generated).',
      'Keep only Enable Reading active (never enable Trading or Withdrawals).',
      'Copy the API Key and Secret Key, then paste them below.',
      'Sync pulls Futures Realized PnL automatically every 30 minutes or via Sync Now.',
    ],
  },
  Bybit: {
    warningId:
      'Wajib izin READ-ONLY (centang Contract / Positions / Closed P&L saja). Jangan aktifkan Trade/Withdraw.',
    warningEn:
      'Use READ-ONLY permission (enable Contract / Positions / Closed P&L only). Never enable Trade/Withdraw.',
    stepsId: [
      'Buka Bybit -> API -> Create New Key -> System-generated API Keys.',
      'Pilih Read-Only lalu centang bagian Contract / Positions / Closed P&L.',
      'Salin API Key & API Secret dan tempel di bawah (menarik Linear Closed PnL otomatis tiap 30 menit).',
    ],
    stepsEn: [
      'Open Bybit -> API -> Create New Key -> System-generated API Keys.',
      'Select Read-Only and enable Contract / Positions / Closed P&L.',
      'Copy API Key & API Secret below (pulls Linear Closed PnL automatically every 30 minutes).',
    ],
  },
  Kraken: {
    warningId:
      'Wajib izin READ-ONLY (centang Query Closed Orders & Trades saja).',
    warningEn:
      'Use READ-ONLY permission (enable Query Closed Orders & Trades only).',
    stepsId: [
      'Buka Kraken -> Security -> API -> Create API Key.',
      'Hanya aktifkan izin Query Closed Orders & Trades.',
      'Salin API Key dan Private Key (Base64), lalu tempel pada kolom di bawah.',
    ],
    stepsEn: [
      'Open Kraken -> Security -> API -> Create API Key.',
      'Enable only Query Closed Orders & Trades permission.',
      'Copy your API Key and Base64 Private Key, then paste them below.',
    ],
  },
  Bitunix: {
    warningId:
      'Wajib izin READ-ONLY (tanpa izin Trade / Withdraw). Kunci dienkripsi AES-256-GCM.',
    warningEn:
      'Use READ-ONLY permission (disable Trade / Withdraw). Keys are encrypted with AES-256-GCM.',
    stepsId: [
      'Buka Bitunix -> API Management -> Create API.',
      'Pilih izin Read-Only saja lalu salin API Key & Secret Key.',
      'Tempel di bawah untuk menarik riwayat posisi Futures otomatis tiap 30 menit.',
    ],
    stepsEn: [
      'Open Bitunix -> API Management -> Create API.',
      'Select Read-Only permission only, then copy your API Key & Secret Key.',
      'Paste below to sync Futures position history every 30 minutes.',
    ],
  },
  'Interactive Brokers': {
    warningId:
      '100% Read-Only menggunakan IBKR Flex Web Service (Flex Token + Query ID).',
    warningEn:
      '100% Read-Only using IBKR Flex Web Service (Flex Token + Query ID).',
    stepsId: [
      'Login ke IBKR Client Portal -> Performance & Reports -> Flex Queries.',
      'Buat Activity Flex Query baru, centang bagian Trades (format XML), lalu catat Query ID-nya.',
      'Buka Flex Web Service Configuration, aktifkan layanan, lalu salin Flex Token.',
      'Tempel Flex Token dan Query ID di kolom di bawah.',
    ],
    stepsEn: [
      'Sign in to IBKR Client Portal -> Performance & Reports -> Flex Queries.',
      'Create a new Activity Flex Query with Trades enabled (XML format) and note the Query ID.',
      'Open Flex Web Service Configuration, enable the service, and copy the Flex Token.',
      'Paste your Flex Token and Query ID below.',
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
