import React, { useState } from 'react';
import {
  BUILTIN_SYMBOL_SVG,
  CF,
  inferSymbolLogo,
  searchSymbols,
  symbolBase,
  symFlagUrl,
} from './symbolDatabase';

function LogoImg({ src, onLoaded }: { src: string; onLoaded?: () => void }) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      onLoad={onLoaded}
      onError={() => setHidden(true)}
    />
  );
}

export const SymbolBadge: React.FC<{ symbol: string }> = ({ symbol }) => {
  const b = symbolBase(symbol);
  const sp = inferSymbolLogo(symbol);
  const builtin = BUILTIN_SYMBOL_SVG[b];
  const [ok, setOk] = useState(false);

  if (builtin) {
    return (
      <span className="slw">
        <span className="sl ok">
          <LogoImg src={builtin} />
        </span>
      </span>
    );
  }

  if (sp.t === 'fx') {
    return (
      <span className="slw">
        <span className="slp">
          <span className="sl ok">
            <LogoImg src={symFlagUrl(CF[sp.a])} />
          </span>
          <span className="sl ok">
            <LogoImg src={symFlagUrl(CF[sp.b])} />
          </span>
        </span>
      </span>
    );
  }

  if (sp.t === 'f') {
    return (
      <span className="slw">
        <span className="sl ok">
          <LogoImg src={symFlagUrl(sp.cc)} />
        </span>
      </span>
    );
  }

  return (
    <span className="slw">
      <span
        className={`sl ${ok ? 'ok' : ''}`}
        style={{
          background: `linear-gradient(145deg, ${sp.c[0]}, ${sp.c[1]})`,
          color: sp.k || '#fff',
        }}
      >
        {sp.l}
        {sp.t === 'i' && <LogoImg src={sp.u} onLoaded={() => setOk(true)} />}
      </span>
    </span>
  );
};

export const SymbolPicker: React.FC<{
  value: string;
  onChange: (val: string) => void;
  label?: string;
  notFoundText?: string;
  quickPairs?: string[];
  hasError?: boolean;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}> = ({
  value,
  onChange,
  label = 'Trading Pair / Symbol',
  notFoundText = 'Tidak ada di daftar. Simbol yang kamu ketik tetap dipakai.',
  quickPairs = ['XAUUSD', 'EURUSD', 'GBPUSD', 'NAS100', 'BTCUSDT'],
  hasError = false,
  inputRef,
}) => {
  const [open, setOpen] = useState(false);
  const results = searchSymbols(value);

  return (
    <div className="f sf">
      <label>{label}</label>
      <div className="sfw">
        <span className="sfi">{value.trim() ? <SymbolBadge symbol={value} /> : null}</span>
        <input
          ref={inputRef}
          className={hasError ? 'inp-err' : ''}
          value={value}
          autoComplete="off"
          autoCapitalize="characters"
          placeholder="XAUUSD, EURUSD, BTCUSDT, AAPL…"
          onChange={(e) => {
            onChange(e.target.value.toUpperCase());
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 160)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' || e.key === 'Tab') {
              setOpen(false);
            } else if (e.key === 'Enter' && open && results.length > 0) {
              e.preventDefault();
              onChange(results[0].s);
              setOpen(false);
            }
          }}
        />
        {value.trim() && (
          <button
            type="button"
            className="sf-clr"
            aria-label="Clear symbol"
            onMouseDown={(e) => {
              e.preventDefault();
              onChange('');
              inputRef?.current?.focus();
            }}
          >
            ✕
          </button>
        )}
        {open && (
          <div className="sfl">
            {results.length > 0 ? (
              results.map((e) => (
                <div
                  key={e.s}
                  className="sfo"
                  onMouseDown={() => {
                    onChange(e.s);
                    setOpen(false);
                  }}
                >
                  <SymbolBadge symbol={e.s} />
                  <span className="sfn">
                    <b>{e.s}</b>
                    <small>{e.n}</small>
                  </span>
                  <span className="sfc">{e.c}</span>
                </div>
              ))
            ) : (
              <div className="sm" style={{ padding: 10 }}>
                {notFoundText}
              </div>
            )}
          </div>
        )}
      </div>
      {quickPairs.length > 0 && (
        <div className="tags" style={{ marginTop: 6 }}>
          {quickPairs.map((pair) => (
            <button
              key={pair}
              type="button"
              className={`tag ${value.toUpperCase() === pair ? 'on' : 'sug'}`}
              onClick={() => {
                onChange(pair);
                setOpen(false);
              }}
            >
              {pair}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
