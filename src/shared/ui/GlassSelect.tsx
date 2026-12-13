import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface GlassSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface GlassSelectProps {
  value: string;
  options: (GlassSelectOption | string)[];
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  menuClassName?: string;
  style?: React.CSSProperties;
  id?: string;
  'aria-label'?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  align?: 'left' | 'right';
}

export const GlassSelect: React.FC<GlassSelectProps> = ({
  value,
  options,
  onChange,
  placeholder = 'Select…',
  className = '',
  menuClassName = '',
  style,
  id,
  'aria-label': ariaLabel,
  searchable = false,
  searchPlaceholder = 'Cari…',
  align = 'left',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(-1);
  const [pos, setPos] = useState<{
    left: number;
    width: number;
    top?: number;
    bottom?: number;
    maxH: number;
  } | null>(null);

  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const normalizedOptions = useMemo<GlassSelectOption[]>(
    () =>
      options.map((o) =>
        typeof o === 'string' ? { value: o, label: o } : o
      ),
    [options]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return normalizedOptions;
    return normalizedOptions.filter(
      (o) => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q)
    );
  }, [normalizedOptions, query]);

  const selected = normalizedOptions.find((o) => o.value === value);

  const updatePos = useCallback(() => {
    if (!btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(vw - 16, Math.max(rect.width, 180));
    let left = align === 'right' ? rect.right - width : rect.left;
    left = Math.max(8, Math.min(left, vw - width - 8));

    const spaceBelow = vh - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 210 && spaceAbove > spaceBelow;

    if (openUp) {
      setPos({
        left,
        width,
        bottom: vh - rect.top + 6,
        maxH: Math.min(280, Math.max(140, spaceAbove - 8)),
      });
    } else {
      setPos({
        left,
        width,
        top: rect.bottom + 6,
        maxH: Math.min(280, Math.max(140, spaceBelow - 8)),
      });
    }
  }, [align]);

  useEffect(() => {
    if (!open) return;
    updatePos();
    if (searchable) {
      window.setTimeout(() => searchRef.current?.focus(), 20);
    }

    const onDocDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    const onScrollOrResize = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      setOpen(false);
    };

    document.addEventListener('mousedown', onDocDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [open, updatePos, searchable]);

  const pick = (opt: GlassSelectOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
    setQuery('');
    btnRef.current?.focus();
  };

  const handleBtnKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        const curIdx = filtered.findIndex((o) => o.value === value);
        setActiveIdx(curIdx >= 0 ? curIdx : 0);
      } else {
        setActiveIdx((prev) => {
          const next =
            e.key === 'ArrowDown'
              ? (prev + 1) % Math.max(1, filtered.length)
              : (prev - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length);
          return next;
        });
      }
    } else if (e.key === 'Enter' && open && activeIdx >= 0 && filtered[activeIdx]) {
      e.preventDefault();
      pick(filtered[activeIdx]);
    }
  };

  return (
    <>
      <button
        ref={btnRef}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        className={`gsel-btn ${open ? 'open' : ''} ${className}`.trim()}
        style={style}
        onClick={() => {
          setOpen((v) => {
            const next = !v;
            if (next) {
              setQuery('');
              setActiveIdx(normalizedOptions.findIndex((o) => o.value === value));
            }
            return next;
          });
        }}
        onKeyDown={handleBtnKeyDown}
      >
        <span className={`gsel-val ${!selected ? 'ph' : ''}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown size={15} className={`gsel-chev ${open ? 'rot' : ''}`} />
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            className={`gsel-menu ${menuClassName}`.trim()}
            style={{
              left: pos.left,
              width: pos.width,
              ...(pos.top !== undefined ? { top: pos.top } : {}),
              ...(pos.bottom !== undefined ? { bottom: pos.bottom } : {}),
            }}
          >
            {searchable && (
              <input
                ref={searchRef}
                className="gsel-search"
                placeholder={searchPlaceholder}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIdx(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActiveIdx((prev) => (prev + 1) % Math.max(1, filtered.length));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActiveIdx((prev) => (prev - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length));
                  } else if (e.key === 'Enter' && activeIdx >= 0 && filtered[activeIdx]) {
                    e.preventDefault();
                    pick(filtered[activeIdx]);
                  }
                }}
              />
            )}
            <div className="gsel-list" style={{ maxHeight: pos.maxH }}>
              {filtered.length > 0 ? (
                filtered.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isActive = idx === activeIdx;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      className={`gsel-opt ${isSelected ? 'on' : ''} ${isActive ? 'act' : ''}`.trim()}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => pick(opt)}
                    >
                      <span className="gsel-opt-lbl">{opt.label}</span>
                      {isSelected && <Check size={14} className="gn" style={{ flexShrink: 0 }} />}
                    </button>
                  );
                })
              ) : (
                <div className="sm" style={{ padding: '10px 12px', textAlign: 'center' }}>
                  —
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
