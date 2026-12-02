import type { Cents } from './types';

/** 123456 -> "1.234,56"; zero renders empty unless asked. */
export function euro(c: Cents, mostraZero = false): string {
  if (c === 0 && !mostraZero) return '';
  const neg = c < 0;
  const abs = Math.abs(Math.round(c));
  const interi = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const dec = String(abs % 100).padStart(2, '0');
  return `${neg ? '-' : ''}${interi},${dec}`;
}

/** Parse Italian input like "1.234,56", "1234,5" or "1234.56" into cents. */
export function parseEuro(s: string): Cents {
  const t = s.trim().replace(/\s|€/g, '');
  if (!t) return 0;
  let norm: string;
  if (t.includes(',')) norm = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) norm = t.replace(/\./g, '');
  else norm = t;
  const n = Number(norm);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

/** "2026-03-15" -> "15/03/2026" */
export function data(iso: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export const MESI = [
  'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
  'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre',
];
