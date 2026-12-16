import React, { useState } from 'react';
import { Globe, Menu, Moon, Sun, X } from 'lucide-react';
import type { AuthUser } from '@/core/state/AuthSessionContext';
import { useScrolledHeader } from '../hooks/useLandingMotion';
import { LANDING_NAV, type BiText } from '../landingContent';

interface LandingNavbarProps {
  lang: 'id' | 'en';
  theme: 'dark' | 'light';
  user: AuthUser | null;
  L: (idText: string, enText: string) => string;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onOpenDashboard: () => void;
}

export const LandingNavbar: React.FC<LandingNavbarProps> = ({
  lang,
  theme,
  user,
  L,
  onToggleLang,
  onToggleTheme,
  onOpenAuth,
  onOpenDashboard,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const scrolled = useScrolledHeader(24);

  const t = (pair: BiText) => L(pair[0], pair[1]);

  return (
    <header className={`rtj-lp-header ${scrolled ? 'is-scrolled' : ''}`}>
      <div className="rtj-lp-container">
        <div className="rtj-lp-nav-bar">
          <a
            href="#top"
            className="rtj-lp-brand"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <span className="rtj-lp-brand-logo">
              <img src="/icons/RTJ.jpeg" alt="RTJ" />
            </span>
            <span className="rtj-lp-brand-full">{LANDING_NAV.brandName}</span>
            <span className="rtj-lp-brand-short" aria-hidden="true">RTJ</span>
          </a>

          <nav className="rtj-lp-nav-pill" aria-label="Landing Navigation">
            {LANDING_NAV.links.map((item) => (
              <a key={item.href} href={item.href}>
                {t(item.label)}
              </a>
            ))}
          </nav>

          <div className="rtj-lp-nav-actions">
            <button
              type="button"
              className="rtj-lp-icon-pill rtj-lp-nav-hide-mobile"
              onClick={onToggleLang}
              aria-label={L('Ganti Bahasa', 'Switch Language')}
              title={L('Ganti Bahasa ID/EN', 'Switch ID/EN')}
            >
              <Globe size={14} />
              <span>{lang.toUpperCase()}</span>
            </button>

            <button
              type="button"
              className="rtj-lp-icon-pill rtj-lp-nav-hide-mobile"
              onClick={onToggleTheme}
              aria-label={L('Ganti Tema Terang/Gelap', 'Toggle Light/Dark Theme')}
              title={theme === 'dark' ? L('Mode Terang', 'Light Mode') : L('Mode Gelap', 'Dark Mode')}
            >
              {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
            </button>

            {user ? (
              <button
                type="button"
                className="rtj-lp-btn-primary"
                style={{ padding: '8px 16px', fontSize: 13 }}
                onClick={onOpenDashboard}
              >
                {user.requireEmailVerification && !user.emailVerified && user.role !== 'SUPER_ADMIN'
                  ? L('Verifikasi Email →', 'Verify Email →')
                  : `${user.name.split(/\s+/)[0]} · Dashboard →`}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="rtj-lp-btn-glass rtj-lp-auth-text-hide"
                  style={{ padding: '8px 15px', fontSize: 13 }}
                  onClick={() => onOpenAuth('login')}
                >
                  {L('Masuk', 'Sign In')}
                </button>
                <button
                  type="button"
                  className="rtj-lp-btn-primary rtj-lp-nav-cta"
                  onClick={() => onOpenAuth('register')}
                >
                  <span className="rtj-lp-cta-full">{L('Mulai Gratis', 'Start Free')}</span>
                  <span className="rtj-lp-cta-short" aria-hidden="true">{L('Mulai', 'Start')}</span>
                </button>
              </>
            )}

            <button
              type="button"
              className="rtj-lp-icon-pill rtj-lp-mobile-menu-btn"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label={L('Menu Navigasi', 'Navigation Menu')}
            >
              {mobileOpen ? <X size={16} /> : <Menu size={16} />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="rtj-lp-mobile-drawer">
            {LANDING_NAV.links.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
              >
                {t(item.label)}
              </a>
            ))}
            <div className="row" style={{ gap: 8, marginTop: 6 }}>
              <button
                type="button"
                className="rtj-lp-icon-pill"
                onClick={onToggleLang}
              >
                <Globe size={14} />
                <span>{lang === 'id' ? 'Bahasa: ID' : 'Language: EN'}</span>
              </button>
              <button
                type="button"
                className="rtj-lp-icon-pill"
                onClick={onToggleTheme}
              >
                {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
                <span>{theme === 'dark' ? L('Mode Terang', 'Light Mode') : L('Mode Gelap', 'Dark Mode')}</span>
              </button>
            </div>
            {!user && (
              <button
                type="button"
                className="rtj-lp-btn-glass"
                style={{ marginTop: 6 }}
                onClick={() => {
                  setMobileOpen(false);
                  onOpenAuth('login');
                }}
              >
                {L('Masuk ke Akun', 'Sign In')}
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
