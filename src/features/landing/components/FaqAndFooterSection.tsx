import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, MessageCircle, SunMoon } from 'lucide-react';
import { Modal } from '@/shared/ui/Modal';
import { useSpecularPointer } from '../hooks/useLandingMotion';
import {
  FAQ_SECTION,
  FOOTER_CONTENT,
  SECTION_VISIBILITY,
  SUPPORT_CARD,
  type BiText,
} from '../landingContent';

export type LegalModalType = 'privacy' | 'terms' | 'disclaimer' | 'refund' | 'contact' | null;

interface FaqAndFooterSectionProps {
  lang: 'id' | 'en';
  theme: 'dark' | 'light';
  isSignedIn: boolean;
  L: (idText: string, enText: string) => string;
  onPrimaryCta: () => void;
  onToggleLang: () => void;
  onToggleTheme: () => void;
}

export const FaqAndFooterSection: React.FC<FaqAndFooterSectionProps> = ({
  lang,
  theme,
  isSignedIn,
  L,
  onPrimaryCta,
  onToggleLang,
  onToggleTheme,
}) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [legalModal, setLegalModal] = useState<LegalModalType>(null);
  const { onPointerMove, onPointerLeave } = useSpecularPointer();

  const t = (pair: BiText) => L(pair[0], pair[1]);

  return (
    <>
      {(SECTION_VISIBILITY.support || SECTION_VISIBILITY.faq) && (
        <section className="rtj-lp-section" id="faq">
          <div className="rtj-lp-container">
            {SECTION_VISIBILITY.support && (
              <div
                className="rtj-glass-card rtj-lp-support-card"
                data-reveal=""
                onPointerMove={onPointerMove}
                onPointerLeave={onPointerLeave}
              >
                <div style={{ maxWidth: 600 }}>
                  <div className="rtj-lp-sec-pill" style={{ marginBottom: 10 }}>
                    {t(SUPPORT_CARD.tag)}
                  </div>
                  <h3 style={{ margin: '0 0 6px', fontSize: 'clamp(20px, 2.4vw, 26px)' }}>
                    {t(SUPPORT_CARD.title)}
                  </h3>
                  <p className="sm" style={{ margin: 0, fontSize: 14 }}>
                    {t(SUPPORT_CARD.desc)}
                  </p>
                </div>

                <div className="row" style={{ gap: 10 }}>
                  <button type="button" className="rtj-lp-btn-primary" onClick={onPrimaryCta}>
                    {isSignedIn ? L('Buka Dashboard', 'Open Dashboard') : L('Mulai Gratis Sekarang', 'Start Free Now')}{' '}
                    <ArrowRight size={14} />
                  </button>
                  <button
                    type="button"
                    className="rtj-lp-btn-glass"
                    onClick={() => setLegalModal('contact')}
                  >
                    <MessageCircle size={15} /> {L('Hubungi Support', 'Contact Support')}
                  </button>
                </div>
              </div>
            )}

            {SECTION_VISIBILITY.faq && (
              <div className="rtj-lp-faq-grid">
                <div className="rtj-lp-faq-side" data-reveal="">
                  <div className="rtj-lp-sec-pill">{t(FAQ_SECTION.tag)}</div>
                  <h2 className="rtj-lp-sec-title" style={{ marginBottom: 10 }}>
                    {t(FAQ_SECTION.title)}
                  </h2>
                  <p className="rtj-lp-sec-sub" style={{ marginBottom: 18 }}>
                    {t(FAQ_SECTION.subtitle)}
                  </p>
                  <button
                    type="button"
                    className="rtj-lp-btn-glass"
                    onClick={() => setLegalModal('contact')}
                  >
                    <MessageCircle size={14} /> {L('Butuh Bantuan Lain?', 'Need More Help?')}
                  </button>
                </div>

                <div>
                  {FAQ_SECTION.items.map((item, idx) => {
                    const isOpen = openFaq === idx;
                    return (
                      <div
                        key={idx}
                        className="rtj-glass-card rtj-lp-faq-item"
                        data-reveal=""
                        style={{ '--stagger': idx } as React.CSSProperties}
                      >
                        <button
                          type="button"
                          className="rtj-lp-faq-btn"
                          aria-expanded={isOpen}
                          onClick={() => setOpenFaq(isOpen ? null : idx)}
                        >
                          <span>{t(item.q)}</span>
                          <span style={{ fontSize: 18, color: 'var(--mu)' }}>
                            {isOpen ? '−' : '+'}
                          </span>
                        </button>
                        {isOpen && <div className="rtj-lp-faq-body">{t(item.a)}</div>}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {SECTION_VISIBILITY.footer && (
        <footer className="rtj-lp-footer">
          <div className="rtj-lp-container">
            <div className="rtj-lp-footer-grid">
              <div>
                <div className="row" style={{ gap: 10, marginBottom: 12 }}>
                  <span className="rtj-lp-brand-logo">
                    <img src="/icons/RTJ.jpeg" alt="RTJ" />
                  </span>
                  <b style={{ fontSize: 15.5 }}>ROAD TO JOURNAL</b>
                </div>
                <p className="sm" style={{ maxWidth: 360, margin: 0, lineHeight: 1.6 }}>
                  {t(FOOTER_CONTENT.tagline)}
                </p>
              </div>

              <div>
                <h4>{L('PRODUK', 'PRODUCT')}</h4>
                <ul>
                  <li><a href="#features">{L('Fitur Lengkap', 'All Features')}</a></li>
                  <li><a href="#guardrails">{L('Kendali Risiko', 'Risk Guard')}</a></li>
                  <li><a href="#workflow">{L('Alur Kerja', 'Workflow')}</a></li>
                  <li><a href="#pricing">{L('Paket Harga', 'Pricing')}</a></li>
                </ul>
              </div>

              <div>
                <h4>{L('DUKUNGAN', 'SUPPORT')}</h4>
                <ul>
                  <li><a href="#faq">FAQ</a></li>
                  <li>
                    <a
                      href="#contact"
                      onClick={(e) => {
                        e.preventDefault();
                        setLegalModal('contact');
                      }}
                    >
                      {L('Hubungi Support', 'Contact Support')}
                    </a>
                  </li>
                </ul>
              </div>

              <div>
                <h4>{L('LEGAL & PRIVASI', 'LEGAL & PRIVACY')}</h4>
                <ul>
                  <li>
                    <Link to="/privacy">
                      {L('Kebijakan Privasi', 'Privacy Policy')}
                    </Link>
                  </li>
                  <li>
                    <Link to="/terms">
                      {L('Syarat & Ketentuan', 'Terms of Service')}
                    </Link>
                  </li>
                  <li>
                    <a href="#disclaimer" onClick={(e) => { e.preventDefault(); setLegalModal('disclaimer'); }}>
                      {L('Pernyataan Risiko', 'Risk Disclaimer')}
                    </a>
                  </li>
                  <li>
                    <Link to="/refund">
                      {L('Kebijakan Refund', 'Refund Policy')}
                    </Link>
                  </li>
                </ul>
              </div>
            </div>

            <p className="sm" style={{ fontSize: 12, margin: '0 0 18px', lineHeight: 1.55 }}>
              {t(FOOTER_CONTENT.riskNote)}
            </p>

            <div className="rtj-lp-footer-bottom">
              <span>{FOOTER_CONTENT.copyright}</span>
              <div className="row" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="rtj-lp-icon-pill"
                  onClick={onToggleLang}
                >
                  {lang === 'id' ? 'Bahasa: ID' : 'Language: EN'}
                </button>
                <button
                  type="button"
                  className="rtj-lp-icon-pill"
                  onClick={onToggleTheme}
                >
                  <SunMoon size={14} /> {theme === 'dark' ? L('Gelap', 'Dark') : L('Terang', 'Light')}
                </button>
              </div>
            </div>
          </div>
        </footer>
      )}

      <Modal open={legalModal !== null} onClose={() => setLegalModal(null)} size="wide">
        <div className="row sp" style={{ marginBottom: 14 }}>
          <b style={{ fontSize: 18 }}>
            {legalModal === 'privacy' && L('Kebijakan Privasi (Privacy Policy)', 'Privacy Policy')}
            {legalModal === 'terms' && L('Syarat dan Ketentuan (Terms of Service)', 'Terms of Service')}
            {legalModal === 'disclaimer' && L('Pernyataan Risiko (Risk Disclaimer)', 'Risk Disclaimer')}
            {legalModal === 'refund' && L('Kebijakan Pengembalian Dana (Refund Policy)', 'Refund Policy')}
            {legalModal === 'contact' && L('Hubungi Support Road to Journal', 'Contact Road to Journal Support')}
          </b>
          <button type="button" className="ib" onClick={() => setLegalModal(null)}>
            ✕
          </button>
        </div>
        <div className="sm" style={{ lineHeight: 1.7 }}>
          {legalModal === 'privacy' && (
            <>
              <p>
                <b>{L('1. Komitmen Privasi Trader', '1. Trader Privacy Commitment')}</b>
                <br />
                {L(
                  'Road to Journal menghormati kerahasiaan strategi trading Anda.',
                  'Road to Journal respects the confidentiality of your trading edge and strategies.'
                )}
              </p>
              <p>
                <b>{L('2. Isolasi Data', '2. Data Isolation')}</b>
                <br />
                {L(
                  'Seluruh catatan analisis, screenshot chart, konfluensi, dan refleksi psikologi bersifat pribadi, tersimpan terisolasi per akun di database cloud Convex dengan opsi ekspor penuh JSON/CSV kapan saja.',
                  'All analysis notes, chart screenshots, confluences, and psychology logs remain private and isolated per account in Convex Cloud with full JSON/CSV export anytime.'
                )}
              </p>
            </>
          )}
          {legalModal === 'terms' && (
            <>
              <p>
                <b>{L('1. Layanan Road to Journal', '1. Road to Journal Service')}</b>
                <br />
                {L(
                  'Road to Journal menyediakan perangkat lunak pencatatan, dokumentasi, dan evaluasi analitik trading.',
                  'Road to Journal provides trading documentation, risk tracking, and performance analytics software.'
                )}
              </p>
              <p>
                <b>{L('2. Paket Langganan', '2. Subscription Plans')}</b>
                <br />
                {L(
                  'Setiap pengguna baru langsung mendapatkan paket Free gratis selamanya (1 akun trading) dan dapat melakukan upgrade ke paket Plus atau Pro kapan saja.',
                  'Every new user starts on the Free forever plan (1 trading account) and can upgrade to Plus or Pro anytime.'
                )}
              </p>
            </>
          )}
          {legalModal === 'disclaimer' && (
            <p>
              <b>{L('Peringatan Risiko Tinggi:', 'High Risk Warning:')}</b>{' '}
              {L(
                'Perdagangan Forex, CFD, komoditas, indeks, dan kripto mengandung risiko tinggi. Road to Journal adalah alat pencatatan dan analitik, BUKAN penyedia sinyal atau penasehat keuangan.',
                'Trading Forex, CFD, commodities, indices, and crypto carries substantial risk. Road to Journal is an analytics & journaling tool, NOT a signal provider or financial advisor.'
              )}
            </p>
          )}
          {legalModal === 'refund' && (
            <p>
              {L(
                'Seluruh transaksi produk digital langganan Road to Journal bersifat final (non-refundable), kecuali terjadi kendala teknis sistem atau pembayaran ganda yang terverifikasi. Untuk pelaporan kendala transaksi, silakan hubungi support.roadtojournal@gmail.com.',
                'All digital subscription transactions on Road to Journal are final (non-refundable), except in verified cases of technical errors or duplicate charges. Please contact support.roadtojournal@gmail.com for assistance.'
              )}
            </p>
          )}
          {legalModal === 'contact' && (
            <p>
              {L(
                'Untuk pertanyaan teknis, kendala pembayaran, atau masukan fitur, hubungi tim dukungan resmi Road to Journal melalui email support.roadtojournal@gmail.com.',
                'For technical support, billing inquiries, or feature feedback, contact Road to Journal support at support.roadtojournal@gmail.com.'
              )}
            </p>
          )}
        </div>
        <div style={{ marginTop: 18, textAlign: 'right' }}>
          <button type="button" className="btn y" onClick={() => setLegalModal(null)}>
            {L('Saya Mengerti', 'Got It')}
          </button>
        </div>
      </Modal>
    </>
  );
};
