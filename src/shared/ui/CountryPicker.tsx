import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export const COUNTRY_CODES =
  'AD AE AF AG AI AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FR GA GB GD GE GH GM GN GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VN VU WS YE ZA ZM ZW'.split(
    ' '
  );

export const flagUrl = (code: string, h: 20 | 40 = 20) =>
  `https://flagcdn.com/h${h}/${code.toLowerCase()}.png`;

export function getCountryName(code: string, lang: 'id' | 'en'): string {
  try {
    return new Intl.DisplayNames([lang], { type: 'region' }).of(code) || code;
  } catch {
    return code;
  }
}

export const FlagImg: React.FC<{ code: string }> = ({ code }) => {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <img
      className="fl"
      src={flagUrl(code, 20)}
      srcSet={`${flagUrl(code, 40)} 2x`}
      alt={code}
      loading="lazy"
      onError={() => setHidden(true)}
    />
  );
};

export const CountryPicker: React.FC<{
  value: string;
  lang: 'id' | 'en';
  onChange: (code: string) => void;
}> = ({ value, lang, onChange }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return COUNTRY_CODES.map((c) => [c, getCountryName(c, lang)] as [string, string])
      .filter(([c, name]) => !q || name.toLowerCase().includes(q) || c.toLowerCase() === q)
      .sort((a, b) => a[1].localeCompare(b[1], lang));
  }, [query, lang]);

  return (
    <div className="cs" ref={wrapRef}>
      <button
        type="button"
        className="csb"
        onClick={() => {
          setOpen((v) => !v);
          setQuery('');
        }}
      >
        <FlagImg code={value} />
        <span>{getCountryName(value, lang)}</span>
        <ChevronDown size={15} className={`gsel-chev ${open ? 'rot' : ''}`} />
      </button>
      {open && (
        <div className="csl">
          <input
            className="csq"
            autoFocus
            placeholder={lang === 'en' ? 'Search country…' : 'Cari negara…'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
          />
          <div id="cdl">
            {filtered.length > 0 ? (
              filtered.map(([c, name]) => (
                <button
                  key={c}
                  type="button"
                  className={`cso ${c === value ? 'on' : ''}`}
                  onClick={() => {
                    onChange(c);
                    setOpen(false);
                  }}
                >
                  <FlagImg code={c} />
                  <span style={{ flex: 1 }}>{name}</span>
                  {c === value && <Check size={14} className="gn" style={{ flexShrink: 0 }} />}
                </button>
              ))
            ) : (
              <div className="sm" style={{ padding: 8 }}>
                {lang === 'en' ? 'No country found' : 'Negara tidak ditemukan'}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
