import { useEffect, useState } from 'react';
import type { Registrazione } from '../domain/types';

const KEY = 'contabilita-didattica:registrazioni:v1';

function load(): Registrazione[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Registrazione[]) : [];
  } catch {
    return [];
  }
}

/**
 * Prototype persistence in the browser. It will be replaced by per-user
 * storage on the server once accounts exist.
 */
export function useRegistrazioni() {
  const [regs, setRegs] = useState<Registrazione[]>(load);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(regs));
    } catch {
      /* storage unavailable: keep working in memory */
    }
  }, [regs]);
  return [regs, setRegs] as const;
}

export function nuovoId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}
