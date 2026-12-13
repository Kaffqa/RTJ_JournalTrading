import React, { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, FileText, Globe, SunMoon } from 'lucide-react';
import { useAppState } from '@/core/state/AppStateContext';
import { useTranslation } from '@/shared/i18n/useTranslation';
import './landing.css';

export type LegalDocKind = 'privacy' | 'terms' | 'refund';

interface LegalSection {
  heading: [string, string];
  paragraphs: [string, string][];
  bullets?: [string, string][];
}

const LEGAL_CONTENT: Record<
  LegalDocKind,
  {
    title: [string, string];
    subtitle: [string, string];
    updated: string;
    sections: LegalSection[];
  }
> = {
  privacy: {
    title: ['Kebijakan Privasi', 'Privacy Policy'],
    subtitle: [
      'Bagaimana Road To Journal (RTJ) mengumpulkan, melindungi, dan mengelola data akun serta jurnal trading Anda.',
      'How Road To Journal (RTJ) collects, protects, and manages your account and trading journal data.',
    ],
    updated: '2026-12-11',
    sections: [
      {
        heading: ['1. Data yang Kami Kumpulkan', '1. Information We Collect'],
        paragraphs: [
          [
            'Saat Anda mendaftar atau masuk ke Road To Journal (RTJ), kami menyimpan data identitas dasar yang diperlukan untuk mengoperasikan akun Anda.',
            'When you sign up or sign in to Road To Journal (RTJ), we store basic identity details needed to operate your account.',
          ],
        ],
        bullets: [
          [
            'Informasi akun: nama, username, alamat email, dan foto profil (jika masuk melalui Google OAuth).',
            'Account information: name, username, email address, and profile avatar (when signing in via Google OAuth).',
          ],
          [
            'Data workspace trading: daftar akun trading, catatan eksekusi trade, strategi, evaluasi psikologi, catatan riset, serta gambar screenshot yang Anda unggah.',
            'Trading workspace data: trading accounts, trade execution logs, strategies, psychology check-ins, research notes, and uploaded chart screenshots.',
          ],
          [
            'Riwayat langganan & transaksi: nomor invoice, paket aktif, status pembayaran Midtrans, dan riwayat percakapan bantuan dengan tim admin.',
            'Billing & support records: invoice numbers, active plan, Midtrans payment status, and support chat threads with our admin team.',
          ],
        ],
      },
      {
        heading: ['2. Penggunaan Google OAuth & Kredensial Broker', '2. Google OAuth & Broker Credentials'],
        paragraphs: [
          [
            'Login melalui Google hanya meminta akses profil dasar (nama, email, dan avatar) untuk autentikasi akun Anda. Kami tidak pernah membaca isi Gmail, Google Drive, atau data Google pribadi Anda lainnya.',
            'Google Sign-In only requests basic profile details (name, email, and avatar) for account authentication. We never read your Gmail messages, Google Drive, or other private Google data.',
          ],
          [
            'Untuk integrasi broker otomatis: RTJ tidak pernah meminta atau menyimpan password akun MetaTrader (MT4/MT5) maupun cTrader Anda (sinkronisasi menggunakan Sync Token webhook). Untuk Direct API (Binance, Bybit, Kraken, Bitunix, Interactive Brokers), kami hanya menerima kunci READ-ONLY yang dienkripsi menggunakan AES-256-GCM di server.',
            'For automated broker sync: RTJ never requests or stores your MetaTrader (MT4/MT5) or cTrader passwords (sync uses one-way webhook Sync Tokens). For Direct API (Binance, Bybit, Kraken, Bitunix, Interactive Brokers), we only accept READ-ONLY keys encrypted with AES-256-GCM on the server.',
          ],
        ],
      },
      {
        heading: ['3. Penyimpanan, Isolasi & Pemrosesan Pembayaran', '3. Storage, Isolation & Payment Processing'],
        paragraphs: [
          [
            'Seluruh data workspace disimpan di infrastruktur cloud Convex dengan isolasi ketat per akun pengguna. Pembayaran diproses langsung oleh Midtrans; RTJ tidak menyimpan nomor kartu kredit, PIN, atau kredensial perbankan Anda.',
            'All workspace records are stored on Convex cloud infrastructure with strict per-user isolation. Payments are processed directly by Midtrans; RTJ never stores your credit card numbers, PINs, or banking credentials.',
          ],
        ],
      },
      {
        heading: ['4. Hak Kepemilikan, Ekspor & Penghapusan Data', '4. Data Ownership, Export & Deletion Rights'],
        paragraphs: [
          [
            'Seluruh catatan trading adalah milik Anda sepenuhnya. Anda dapat mengekspor backup JSON atau CSV kapan saja melalui menu Pengaturan -> Data. Anda juga dapat menghapus akun secara permanen langsung melalui Pengaturan -> Data -> Hapus Akun Permanen, atau menghubungi kami melalui email resmi / Live Chat Admin.',
            'Your trading logs belong strictly to you. You may export a full JSON or CSV backup anytime under Settings -> Data. You can also permanently delete your account directly under Settings -> Data -> Delete Account Permanently, or contact us via our official email / in-app Admin Live Chat.',
          ],
        ],
      },
      {
        heading: ['5. Kontak Privasi Resmi', '5. Official Privacy Contact'],
        paragraphs: [
          [
            'Pengelola: Road To Journal (RTJ) · Email: support.roadtojournal@gmail.com · Dukungan langsung: Live Chat Admin di dalam dashboard aplikasi.',
            'Operator: Road To Journal (RTJ) · Email: support.roadtojournal@gmail.com · Direct support: In-app Admin Live Chat.',
          ],
        ],
      },
    ],
  },
  terms: {
    title: ['Syarat & Ketentuan', 'Terms of Service'],
    subtitle: [
      'Ketentuan penggunaan layanan perangkat lunak Road To Journal (RTJ) beserta pernyataan risiko trading.',
      'Terms governing the use of Road To Journal (RTJ) software services and trading risk disclosure.',
    ],
    updated: '2026-12-11',
    sections: [
      {
        heading: ['1. Ruang Lingkup Layanan', '1. Scope of Service'],
        paragraphs: [
          [
            'Road To Journal (RTJ) adalah perangkat lunak pencatatan jurnal, analitik performa, dan pemantauan disiplin risiko trading berbasis cloud (SaaS).',
            'Road To Journal (RTJ) is cloud-based trading journal, performance analytics, and risk discipline software (SaaS).',
          ],
          [
            'RTJ bukan pialang (broker), bukan manajer investasi, bukan penyedia sinyal, dan tidak memberikan nasihat keuangan atau rekomendasi beli/jual instrumen apa pun.',
            'RTJ is not a broker, not an investment advisor, not a signal provider, and does not provide financial advice or buy/sell recommendations for any financial instrument.',
          ],
        ],
      },
      {
        heading: ['2. Pernyataan Risiko Trading', '2. Trading Risk Disclaimer'],
        paragraphs: [
          [
            'Perdagangan Forex, Indeks, Komoditas, Saham, dan Aset Kripto mengandung risiko kerugian finansial yang tinggi. Segala keputusan transaksi, pengelolaan risiko, dan hasil trading sepenuhnya menjadi tanggung jawab masing-masing pengguna.',
            'Trading Forex, Indices, Commodities, Equities, and Crypto assets carries substantial risk of financial loss. All execution decisions, risk management, and trading outcomes remain solely the responsibility of each user.',
          ],
        ],
      },
      {
        heading: ['3. Akun, Paket & Langganan', '3. Accounts, Plans & Subscriptions'],
        paragraphs: [
          [
            'Paket Free tersedia gratis selamanya dengan kuota dasar. Paket berbayar (Plus, Pro, dan Pro Lifetime) membuka kapasitas tambahan dan fitur otomasi sesuai rincian di halaman harga.',
            'The Free plan is available free forever with core features. Paid plans (Plus, Pro, and Pro Lifetime) unlock additional capacity and automation features as listed on the pricing section.',
          ],
          [
            'Jika masa aktif paket berbayar berakhir, data jurnal dan riwayat trade Anda tidak pernah dihapus — fitur premium hanya dikunci sementara hingga Anda memperpanjang langganan. Seluruh pembayaran QRIS, Virtual Account, dan GoPay bersifat prabayar per periode tanpa auto-debit; jika Anda memperpanjang lebih awal pada paket yang sama, sisa hari aktif otomatis ditambahkan ke periode berikutnya.',
            'If a paid subscription expires, your journal data and trade history are never deleted — premium features simply soft-lock until you renew. All QRIS, Virtual Account, and GoPay transactions are prepaid per period without auto-debit; renewing early on the same plan automatically stacks your remaining active days.',
          ],
        ],
      },
      {
        heading: ['4. Penggunaan yang Wajar & Larangan Penyalahgunaan', '4. Fair Use & Prohibited Conduct'],
        paragraphs: [
          [
            'Pengguna dilarang menyalahgunakan endpoint webhook, melakukan spam, mencoba mengakses data akun lain, atau memanipulasi sistem pembayaran. RTJ berhak menangguhkan akun yang melanggar ketentuan keamanan.',
            'Users may not abuse webhook endpoints, spam, attempt unauthorized access to other accounts, or tamper with payment flows. RTJ reserves the right to suspend accounts violating security policies.',
          ],
        ],
      },
      {
        heading: ['5. Pengembalian Dana & Kontak', '5. Refunds & Contact'],
        paragraphs: [
          [
            'Ketentuan pengembalian dana diatur secara rinci pada halaman Kebijakan Refund (/refund). Untuk pertanyaan terkait layanan atau bantuan akun, hubungi Road To Journal (RTJ) melalui support.roadtojournal@gmail.com atau Live Chat Admin di dalam aplikasi.',
            'Refund rules are detailed on our Refund Policy page (/refund). For service inquiries or account support, contact Road To Journal (RTJ) via support.roadtojournal@gmail.com or in-app Admin Live Chat.',
          ],
        ],
      },
    ],
  },
  refund: {
    title: ['Kebijakan Pengembalian Dana', 'Refund Policy'],
    subtitle: [
      'Ketentuan pembatalan langganan dan jaminan pengembalian dana untuk transaksi Midtrans di Road To Journal (RTJ).',
      'Subscription cancellation rules and refund guarantee for Midtrans transactions on Road To Journal (RTJ).',
    ],
    updated: '2026-12-11',
    sections: [
      {
        heading: ['1. Aktivasi Instan & Sifat Layanan Digital', '1. Instant Activation & Digital SaaS Nature'],
        paragraphs: [
          [
            'Seluruh paket berbayar Road To Journal (Plus, Pro, dan Pro Lifetime) merupakan layanan perangkat lunak digital yang aktif secara otomatis segera setelah pembayaran terverifikasi oleh Midtrans.',
            'All paid Road To Journal plans (Plus, Pro, and Pro Lifetime) are digital SaaS services activated automatically upon Midtrans payment confirmation.',
          ],
          [
            'Karena seluruh fitur premium langsung terbuka dan dapat digunakan seketika, pembelian paket yang sudah aktif dan digunakan bersifat final dan tidak dapat dikembalikan dananya (non-refundable).',
            'Because premium features unlock immediately for use, activated paid subscriptions are generally final and non-refundable.',
          ],
        ],
      },
      {
        heading: ['2. Jaminan Pengembalian Dana 100% (SLA 7 Hari Kerja)', '2. 100% Refund Guarantee (7 Business Days SLA)'],
        paragraphs: [
          [
            'Kami memberikan jaminan pengembalian dana 100% untuk kondisi kesalahan teknis berikut:',
            'We provide a 100% refund guarantee under the following technical billing conditions:',
          ],
        ],
        bullets: [
          [
            'Terjadi pemotongan ganda (double charge) untuk tagihan atau periode yang sama.',
            'Duplicate charge (double billing) for the same invoice or billing period.',
          ],
          [
            'Terjadi kesalahan nominal pemotongan yang tidak sesuai dengan total tagihan pada invoice resmi.',
            'Incorrect charge amount that does not match the official invoice total.',
          ],
          [
            'Pembayaran berstatus berhasil di bank/e-wallet/Midtrans namun paket gagal aktif karena gangguan sistem dan tidak dapat kami selesaikan dalam 2x24 jam.',
            'Payment succeeded at your bank/e-wallet/Midtrans, yet the plan failed to activate due to a system issue that we cannot resolve within 48 hours.',
          ],
        ],
      },
      {
        heading: ['3. Pembatalan Langganan', '3. Subscription Cancellation'],
        paragraphs: [
          [
            'RTJ tidak menerapkan pemotongan saldo otomatis paksa tanpa persetujuan Anda. Anda bebas memilih untuk tidak memperpanjang paket pada periode berikutnya tanpa penalti apa pun, dan seluruh riwayat jurnal Anda tetap tersimpan aman.',
            'RTJ does not force unauthorized auto-debits. You may choose not to renew for the next period without penalty, and all your journal history remains safely preserved.',
          ],
        ],
      },
      {
        heading: ['4. Cara Mengajukan Klaim Pengembalian Dana', '4. How to Submit a Refund Claim'],
        paragraphs: [
          [
            'Kirimkan nomor invoice (format RTJ-XXXXXXXX-XXXXX), alamat email akun terdaftar, serta bukti transfer/pembayaran ke support.roadtojournal@gmail.com atau melalui fitur Live Chat Admin di dalam dashboard dalam maksimal 7 hari kalender sejak tanggal transaksi.',
            'Send your invoice number (format RTJ-XXXXXXXX-XXXXX), registered account email, and payment receipt to support.roadtojournal@gmail.com or via the in-app Admin Live Chat within 7 calendar days of the transaction.',
          ],
          [
            'Pengelola: Road To Journal (RTJ) · Estimasi pemrosesan pengembalian dana yang disetujui adalah maksimal 7 hari kerja ke rekening atau metode pembayaran asal.',
            'Operator: Road To Journal (RTJ) · Approved refunds are processed within up to 7 business days back to the original account or payment channel.',
          ],
        ],
      },
    ],
  },
};

export const LegalPage: React.FC<{ doc: LegalDocKind }> = ({ doc }) => {
  const { state, setTheme, updatePreferences } = useAppState();
  const { L } = useTranslation();
  const navigate = useNavigate();
  const content = LEGAL_CONTENT[doc];

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [doc]);

  const toggleLang = () => updatePreferences({ lang: state.lang === 'id' ? 'en' : 'id' });
  const toggleTheme = () => setTheme(state.theme === 'dark' ? 'light' : 'dark');

  return (
    <div className="rtj-lp-root" style={{ minHeight: '100vh', paddingBottom: 64 }}>
      <div className="rtj-lp-backdrop" aria-hidden="true" />

      <div className="rtj-lp-container" style={{ maxWidth: 880, paddingTop: 28 }}>
        <div
          className="rtj-lp-nav-bar"
          style={{ marginBottom: 24, padding: '10px 14px', borderRadius: 999 }}
        >
          <button
            type="button"
            className="rtj-lp-btn-glass"
            style={{ padding: '7px 14px', fontSize: 13 }}
            onClick={() => navigate('/')}
          >
            <ArrowLeft size={14} /> {L('Beranda', 'Home')}
          </button>

          <Link to="/" className="rtj-lp-brand" style={{ textDecoration: 'none' }}>
            <span className="rtj-lp-brand-logo">
              <img src="/icons/RTJ.jpeg" alt="RTJ" />
            </span>
            <span>ROAD TO JOURNAL</span>
          </Link>

          <div className="row" style={{ gap: 6 }}>
            <button
              type="button"
              className="rtj-lp-icon-pill"
              onClick={toggleLang}
              aria-label={L('Ganti Bahasa', 'Switch Language')}
            >
              <Globe size={13} />
              <span>{state.lang.toUpperCase()}</span>
            </button>
            <button
              type="button"
              className="rtj-lp-icon-pill"
              onClick={toggleTheme}
              aria-label={L('Ganti Tema', 'Toggle Theme')}
            >
              <SunMoon size={14} />
            </button>
          </div>
        </div>

        <div className="card" style={{ padding: '28px 26px' }}>
          <div className="row sp" style={{ gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
            <div className="row" style={{ gap: 8 }}>
              <FileText size={16} />
              <span className="lab">ROAD TO JOURNAL · LEGAL</span>
            </div>
            <span className="sm" style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>
              {L('Terakhir diperbarui:', 'Last updated:')} {content.updated}
            </span>
          </div>

          <div className="seg" style={{ marginBottom: 20 }}>
            <button
              type="button"
              className={doc === 'privacy' ? 'on' : ''}
              onClick={() => navigate('/privacy')}
            >
              {L('Kebijakan Privasi', 'Privacy Policy')}
            </button>
            <button
              type="button"
              className={doc === 'terms' ? 'on' : ''}
              onClick={() => navigate('/terms')}
            >
              {L('Syarat & Ketentuan', 'Terms of Service')}
            </button>
            <button
              type="button"
              className={doc === 'refund' ? 'on' : ''}
              onClick={() => navigate('/refund')}
            >
              {L('Kebijakan Refund', 'Refund Policy')}
            </button>
          </div>

          <h1 style={{ margin: '0 0 8px', fontSize: 26, letterSpacing: '-0.02em' }}>
            {L(content.title[0], content.title[1])}
          </h1>
          <p className="sm" style={{ margin: '0 0 24px', fontSize: 14, lineHeight: 1.6 }}>
            {L(content.subtitle[0], content.subtitle[1])}
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {content.sections.map((sec) => (
              <section
                key={sec.heading[0]}
                style={{
                  paddingTop: 16,
                  borderTop: '1px solid var(--bd-1)',
                }}
              >
                <h2 style={{ margin: '0 0 10px', fontSize: 16 }}>
                  {L(sec.heading[0], sec.heading[1])}
                </h2>
                {sec.paragraphs.map((p, idx) => (
                  <p
                    key={idx}
                    className="sm"
                    style={{
                      margin: idx === 0 ? '0 0 8px' : '8px 0 0',
                      fontSize: 13.5,
                      lineHeight: 1.7,
                      color: 'var(--tx)',
                      opacity: 0.88,
                    }}
                  >
                    {L(p[0], p[1])}
                  </p>
                ))}
                {sec.bullets && (
                  <ul
                    style={{
                      margin: '10px 0 0',
                      paddingLeft: 20,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                      fontSize: 13.5,
                      lineHeight: 1.65,
                      color: 'var(--tx)',
                      opacity: 0.88,
                    }}
                  >
                    {sec.bullets.map((b, idx) => (
                      <li key={idx}>{L(b[0], b[1])}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
