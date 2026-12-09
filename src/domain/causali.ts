import type { Causale, DatiIva, Riga } from './types';

/**
 * Accounting templates. Choosing one pre-fills the journal lines, which the
 * student then completes; teachers can switch them off per exercise.
 * Account codes refer to the course chart of accounts.
 */
export const CAUSALI: Causale[] = [
  {
    codice: 'FA',
    descrizione: 'Fattura di acquisto',
    registro: 'acquisti',
    righe: [
      { ruolo: 'Costo', conto: null, sezione: 'D', importo: 'imponibile' },
      { ruolo: 'IVA a credito', conto: 40, sezione: 'D', importo: 'imposta' },
      { ruolo: 'Fornitore', conto: 67, sezione: 'A', importo: 'totale' },
    ],
  },
  {
    codice: 'FV',
    descrizione: 'Fattura di vendita',
    registro: 'vendite',
    righe: [
      { ruolo: 'Cliente', conto: 27, sezione: 'D', importo: 'totale' },
      { ruolo: 'Ricavo', conto: null, sezione: 'A', importo: 'imponibile' },
      { ruolo: 'IVA a debito', conto: 72, sezione: 'A', importo: 'imposta' },
    ],
  },
  {
    codice: 'CO',
    descrizione: 'Corrispettivi giornalieri',
    registro: 'corrispettivi',
    righe: [
      { ruolo: 'Incasso', conto: 45, sezione: 'D', importo: 'totale' },
      { ruolo: 'Ricavo', conto: 132, sezione: 'A', importo: 'imponibile' },
      { ruolo: 'IVA a debito', conto: 72, sezione: 'A', importo: 'imposta' },
    ],
  },
  {
    codice: 'PF',
    descrizione: 'Pagamento fornitore',
    righe: [
      { ruolo: 'Fornitore', conto: 67, sezione: 'D', importo: 'libero' },
      { ruolo: 'Banca', conto: 44, sezione: 'A', importo: 'libero' },
    ],
  },
  {
    codice: 'IC',
    descrizione: 'Incasso da cliente',
    righe: [
      { ruolo: 'Banca', conto: 44, sezione: 'D', importo: 'libero' },
      { ruolo: 'Cliente', conto: 27, sezione: 'A', importo: 'libero' },
    ],
  },
  {
    codice: 'RE1',
    descrizione: 'Retribuzioni: rilevazione del costo',
    righe: [
      { ruolo: 'Costo lordo', conto: 98, sezione: 'D', importo: 'libero' },
      { ruolo: 'Netto da pagare', conto: 75, sezione: 'A', importo: 'libero' },
      { ruolo: 'Ritenute IRPEF', conto: 73, sezione: 'A', importo: 'libero' },
      { ruolo: 'Contributi a carico dipendente', conto: 74, sezione: 'A', importo: 'libero' },
    ],
  },
  {
    codice: 'RE2',
    descrizione: 'Retribuzioni: oneri sociali a carico azienda',
    righe: [
      { ruolo: 'Oneri sociali', conto: 99, sezione: 'D', importo: 'libero' },
      { ruolo: 'Istituti previdenziali', conto: 74, sezione: 'A', importo: 'libero' },
    ],
  },
  {
    codice: 'RE3',
    descrizione: 'Retribuzioni: pagamento netti',
    righe: [
      { ruolo: 'Personale', conto: 75, sezione: 'D', importo: 'libero' },
      { ruolo: 'Banca', conto: 44, sezione: 'A', importo: 'libero' },
    ],
  },
  {
    codice: 'VC',
    descrizione: 'Vendita cespite',
    registro: 'vendite',
    righe: [
      { ruolo: 'Cliente', conto: 27, sezione: 'D', importo: 'totale' },
      { ruolo: 'Fondo ammortamento', conto: null, sezione: 'D', importo: 'libero' },
      { ruolo: 'Bene venduto', conto: null, sezione: 'A', importo: 'libero' },
      { ruolo: 'IVA a debito', conto: 72, sezione: 'A', importo: 'imposta' },
      { ruolo: 'Plusvalenza (avere) o minusvalenza (dare)', conto: null, sezione: 'A', importo: 'libero' },
    ],
  },
  {
    codice: 'AM',
    descrizione: 'Ammortamento',
    righe: [
      { ruolo: 'Quota di ammortamento', conto: null, sezione: 'D', importo: 'libero' },
      { ruolo: 'Fondo ammortamento', conto: null, sezione: 'A', importo: 'libero' },
    ],
  },
  {
    codice: 'GEN',
    descrizione: 'Scrittura generica (scelgo io i conti)',
    righe: [
      { ruolo: '', conto: null, sezione: 'D', importo: 'libero' },
      { ruolo: '', conto: null, sezione: 'A', importo: 'libero' },
    ],
  },
];

export function trovaCausale(codice: string): Causale | undefined {
  return CAUSALI.find((c) => c.codice === codice);
}

export function impostaDa(imponibile: number, aliquota: number): number {
  return Math.round((imponibile * aliquota) / 100);
}

/**
 * Split a VAT-inclusive retail takings amount into taxable base and VAT
 * (scorporo). The base is rounded and the VAT is the remainder, so the two
 * always add up to the gross amount.
 */
export function scorporo(lordo: number, aliquota: number): { imponibile: number; imposta: number } {
  const imponibile = Math.round((lordo * 100) / (100 + aliquota));
  return { imponibile, imposta: lordo - imponibile };
}

/** Gross takings per rate -> per-rate breakdown plus totals. */
export function corrispettiviDaLordi(lordi: { lordo: number; aliquota: number }[]) {
  const dettaglio = lordi.map((l) => ({ aliquota: l.aliquota, ...scorporo(l.lordo, l.aliquota) }));
  return {
    dettaglio,
    imponibile: dettaglio.reduce((s, d) => s + d.imponibile, 0),
    imposta: dettaglio.reduce((s, d) => s + d.imposta, 0),
  };
}

/** Build journal lines from a template and, for IVA documents, its amounts. */
export function righeDaCausale(causale: Causale, iva?: Pick<DatiIva, 'imponibile' | 'imposta'>): Riga[] {
  return causale.righe.map((m) => {
    let importo = 0;
    if (iva) {
      if (m.importo === 'imponibile') importo = iva.imponibile;
      else if (m.importo === 'imposta') importo = iva.imposta;
      else if (m.importo === 'totale') importo = iva.imponibile + iva.imposta;
    }
    return {
      conto: m.conto,
      dare: m.sezione === 'D' ? importo : 0,
      avere: m.sezione === 'A' ? importo : 0,
      descrizione: m.ruolo,
    };
  });
}
