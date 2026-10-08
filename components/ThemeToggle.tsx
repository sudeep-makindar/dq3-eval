'use client';

import { useSyncExternalStore } from 'react';

const read = () => (typeof document === 'undefined' ? 'light' : document.documentElement.getAttribute('data-theme') || 'light');
const listeners = new Set<() => void>();

/** Dark ⇄ light, remembered per browser (default light). */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const theme = useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    read,
    () => 'light',
  );
  const flip = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('dq3-theme', next); } catch { /* private mode: still switches for this page */ }
    listeners.forEach((l) => l());
  };
  return (
    <button onClick={flip} className={`nb-btn bg-paper py-1 text-sm ${className}`} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>
      {theme === 'dark' ? '☀ Light' : '☾ Dark'}
    </button>
  );
}
