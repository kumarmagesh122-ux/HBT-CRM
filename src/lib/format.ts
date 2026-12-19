import { useEffect, useState } from 'react';
import { Language } from '../types/hbt';

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function currentTimeHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function dayNameFromDate(dateStr: string, lang: Language = 'en'): string {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { weekday: 'long' });
}

export function buildWhatsAppUrl(phone: string | undefined, message: string): string {
  const cleanPhone = (phone || '').replace(/[^\d]/g, '');
  const withCountry = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
  const encoded = encodeURIComponent(message);
  return withCountry ? `https://wa.me/${withCountry}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function nextSequentialCode(prefix: string, existingCodes: string[]): string {
  let maxNum = 0;
  for (const code of existingCodes) {
    const parts = code.split('-');
    const last = Number(parts[parts.length - 1]);
    if (Number.isFinite(last) && last > maxNum) {
      maxNum = last;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(4, '0')}`;
}

/**
 * Auto-saves form draft state to localStorage with timestamp feedback.
 */
export function useAutoSaveDraft<T>(draftKey: string, initialValue: T) {
  const storageKey = `hbt_one_draft_${draftKey}`;
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        return JSON.parse(saved) as T;
      }
    } catch {
      // ignore invalid JSON
    }
    return initialValue;
  });
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(value));
        setLastSavedAt(currentTimeHHMM());
      } catch {
        // ignore storage quota errors
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [storageKey, value]);

  const clearDraft = () => {
    try {
      localStorage.removeItem(storageKey);
      setLastSavedAt(null);
    } catch {
      // ignore
    }
  };

  return { value, setValue, lastSavedAt, clearDraft };
}
