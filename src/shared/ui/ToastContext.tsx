import React, { createContext, useCallback, useContext, useState } from 'react';

interface ToastItem {
  id: number;
  message: string;
  isError: boolean;
}

interface ToastContextValue {
  toast: (message: string, kind?: 'ok' | 'err') => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<ToastItem[]>([]);

  const toast = useCallback((message: string, kind?: 'ok' | 'err') => {
    const id = Date.now() + Math.random();
    const isError =
      kind === 'err' ||
      /^(Isi |Gagal|Nama akun|Balance|File |Format|Minimal|Gambar|Penyimpanan)/.test(message);

    setItems((prev) => [...prev.slice(-2), { id, message, isError }]);
    window.setTimeout(() => {
      setItems((prev) => prev.filter((x) => x.id !== id));
    }, message.length > 80 ? 4500 : 2400);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="toast" aria-live="polite">
        {items.map((item) => (
          <div key={item.id} className={`tt ${item.isError ? 'er' : ''}`}>
            <span>{item.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
