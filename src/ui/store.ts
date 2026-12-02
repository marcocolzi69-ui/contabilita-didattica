import { useEffect, useRef, useState } from 'react';
import type { Registrazione } from '../domain/types';
import { supabase } from '../lib/supabase';

const KEY = 'contabilita-didattica:registrazioni:v1';

function load(): Registrazione[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Registrazione[]) : [];
  } catch {
    return [];
  }
}

export type StatoSalvataggio = 'locale' | 'caricamento' | 'salvato' | 'salvataggio' | 'errore';

type Setter = (f: (r: Registrazione[]) => Registrazione[]) => void;

/**
 * Journal entries of the current work. Without an account they live in this
 * browser; with an account they are the student's free-practice work on the
 * server, saved automatically a moment after each change.
 */
export function useRegistrazioni(utenteId: string | null): [Registrazione[], Setter, StatoSalvataggio] {
  const [regs, setRegsState] = useState<Registrazione[]>(() => (utenteId ? [] : load()));
  const [stato, setStato] = useState<StatoSalvataggio>(utenteId ? 'caricamento' : 'locale');
  const lavoroId = useRef<string | null>(null);
  const caricato = useRef(!utenteId);
  const sporco = useRef(false);

  useEffect(() => {
    if (!utenteId) return;
    let vivo = true;
    (async () => {
      const { data, error } = await supabase
        .from('lavori')
        .select('id,registrazioni')
        .eq('studente_id', utenteId)
        .is('assegnazione_id', null)
        .order('aggiornato_il', { ascending: false })
        .limit(1);
      if (!vivo) return;
      if (error) {
        setStato('errore');
        return;
      }
      const riga = data?.[0];
      lavoroId.current = riga?.id ?? null;
      setRegsState((riga?.registrazioni as Registrazione[] | undefined) ?? []);
      caricato.current = true;
      setStato('salvato');
    })();
    return () => {
      vivo = false;
    };
  }, [utenteId]);

  useEffect(() => {
    if (!utenteId) {
      try {
        localStorage.setItem(KEY, JSON.stringify(regs));
      } catch {
        /* storage unavailable: keep working in memory */
      }
      return;
    }
    if (!caricato.current || !sporco.current) return;
    setStato('salvataggio');
    const t = setTimeout(async () => {
      sporco.current = false;
      const res = lavoroId.current
        ? await supabase.from('lavori').update({ registrazioni: regs }).eq('id', lavoroId.current).select('id').single()
        : await supabase.from('lavori').insert({ studente_id: utenteId, registrazioni: regs }).select('id').single();
      if (res.error) {
        setStato('errore');
        return;
      }
      lavoroId.current = res.data.id;
      setStato(sporco.current ? 'salvataggio' : 'salvato');
    }, 800);
    return () => clearTimeout(t);
  }, [regs, utenteId]);

  const setRegs: Setter = (f) => {
    sporco.current = true;
    setRegsState(f);
  };
  return [regs, setRegs, stato];
}

export function nuovoId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}
