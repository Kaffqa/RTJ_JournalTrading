import { useCallback } from 'react';
import { useAppState } from '@/core/state/AppStateContext';

export const MON_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
export const MON_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
export const WD_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Total'];
export const WD_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Total'];

export function useTranslation() {
  const { state } = useAppState();
  const lang = state.lang;

  const L = useCallback(
    (idText: string, enText: string): string => (lang === 'en' ? enText : idText),
    [lang]
  );

  const months = lang === 'en' ? MON_EN : MON_ID;
  const weekdays = lang === 'en' ? WD_EN : WD_ID;

  return { lang, L, months, weekdays };
}
