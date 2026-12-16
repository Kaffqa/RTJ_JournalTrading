import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  size?: 'default' | 'auth' | 'wide' | 'broker' | 'cert' | 'share';
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  size = 'default',
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const sizeClass =
    size === 'auth'
      ? 'auth-mb'
      : size === 'wide'
        ? 'w'
        : size === 'broker'
          ? 'bw'
          : size === 'cert'
            ? 'cwm'
            : size === 'share'
              ? 'shr'
              : '';

  const node = (
    <div
      className="modal"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`mb ${sizeClass}`}>
        {title && (
          <div className="mh">
            <h3 style={{ margin: 0, fontSize: 16 }}>{title}</h3>
            <button
              type="button"
              className="ib"
              aria-label="Close modal"
              onClick={onClose}
            >
              <X size={16} />
            </button>
          </div>
        )}
        <div className="mb-body">{children}</div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return node;
  return createPortal(node, document.body);
};
