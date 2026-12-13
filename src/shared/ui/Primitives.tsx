import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, HelpCircle, Info } from 'lucide-react';

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ title, subtitle, actions }) => (
  <div className="tw-page-head">
    <div style={{ minWidth: 0 }}>
      <h2 className="tw-page-title">{title}</h2>
      {subtitle && <p className="tw-page-sub">{subtitle}</p>}
    </div>
    {actions && <div className="row" style={{ gap: 8 }}>{actions}</div>}
  </div>
);

export const GlassPanel: React.FC<{
  tier?: 1 | 2 | 3;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({ tier = 1, className = '', style, children }) => (
  <div className={`card glass-t${tier} ${className}`.trim()} style={style}>
    {children}
  </div>
);

export const StatusBadge: React.FC<{
  tone?: 'neutral' | 'gn' | 'rd' | 'yl' | 'ac';
  children: React.ReactNode;
  className?: string;
}> = ({ tone = 'neutral', children, className = '' }) => {
  const toneClass =
    tone === 'gn'
      ? 'w'
      : tone === 'rd'
        ? 'l'
        : tone === 'yl'
          ? 'yl'
          : tone === 'ac'
            ? 'ac'
            : 'neu';
  return <span className={`pill ${toneClass} ${className}`.trim()}>{children}</span>;
};

export const RiskAlertBanner: React.FC<{
  tone: 'gn' | 'rd' | 'yl';
  message: string;
}> = ({ tone, message }) => {
  const Icon = tone === 'gn' ? CheckCircle2 : tone === 'yl' ? Info : AlertTriangle;
  return (
    <div className={`alr ${tone} row`} style={{ gap: 8 }}>
      <Icon size={15} strokeWidth={1.75} style={{ flex: 'none' }} />
      <span>{message}</span>
    </div>
  );
};

export const InfoTip: React.FC<{
  text: string;
  label?: string;
}> = ({ text, label = 'Info' }) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <span
      ref={wrapRef}
      className={`info-tip-wrap ${open ? 'open' : ''}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        className="info-tip-btn"
        aria-label={label}
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        <HelpCircle size={13} strokeWidth={1.85} />
      </button>
      {open && (
        <span className="info-tip-pop" role="tooltip">
          {text}
        </span>
      )}
    </span>
  );
};
