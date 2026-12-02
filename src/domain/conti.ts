import data from './pianoDeiConti.json';
import type { Conto, Natura, Quadrante } from './types';

export const PIANO_DEI_CONTI: Conto[] = (data as { codice: number; nome: string; natura: string }[]).map(
  (c) => ({ codice: c.codice, nome: c.nome, natura: c.natura as Natura }),
);

const byCode = new Map(PIANO_DEI_CONTI.map((c) => [c.codice, c]));

export function trovaConto(codice: number | null | undefined): Conto | undefined {
  return codice == null ? undefined : byCode.get(codice);
}

/**
 * Quadrant lit by an amount on an account, following the course grid:
 * financial accounts give VFA in dare and VFP in avere, economic accounts
 * give VEN in dare and VEP in avere; contra-asset and closing accounts sit
 * outside the grid.
 */
export function quadrante(natura: Natura, sezione: 'D' | 'A'): Quadrante {
  switch (natura) {
    case 'FIN':
      return sezione === 'D' ? 'VFA' : 'VFP';
    case 'ECO':
      return sezione === 'D' ? 'VEN' : 'VEP';
    case 'RET':
      return 'RETTIFICA';
    case 'NEU':
      return 'NEUTRO';
  }
}
