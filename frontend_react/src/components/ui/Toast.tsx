import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

type ToastKind = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  message: string;
  kind: ToastKind;
}

interface ToastContextType {
  push: (message: string, kind?: ToastKind) => void;
}

const ToastContext = createContext<ToastContextType | null>(null);

let nextId = 1;

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<ToastItem[]>([]);

  const push = useCallback((message: string, kind: ToastKind = 'info') => {
    const id = nextId++;
    setItems((prev) => [...prev, { id, message, kind }]);
    setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 3500);
  }, []);

  return (
    <ToastContext.Provider value={{ push }}>
      {children}
      <div className="fixed top-4 right-4 z-[60] flex flex-col gap-2 pointer-events-none">
        {items.map((t) => (
          <ToastItemView key={t.id} item={t} />
        ))}
      </div>
    </ToastContext.Provider>
  );
};

const toneMap: Record<ToastKind, { bg: string; icon: string }> = {
  success: {
    bg: 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200',
    icon: 'fa-circle-check text-emerald-500',
  },
  error: {
    bg: 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200',
    icon: 'fa-circle-exclamation text-red-500',
  },
  info: {
    bg: 'bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-200',
    icon: 'fa-circle-info text-blue-500',
  },
};

const ToastItemView: React.FC<{ item: ToastItem }> = ({ item }) => {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    requestAnimationFrame(() => setMounted(true));
  }, []);
  const t = toneMap[item.kind];
  return (
    <div
      className={`pointer-events-auto min-w-[280px] max-w-md px-4 py-3 rounded-xl border shadow-lg backdrop-blur-md flex items-start gap-3 text-sm font-semibold transition-all duration-200 ${
        t.bg
      } ${mounted ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-4'}`}
    >
      <i className={`fa-solid ${t.icon} text-base mt-0.5`}></i>
      <span className="min-w-0 break-words">{item.message}</span>
    </div>
  );
};

export function useToast(): ToastContextType {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
