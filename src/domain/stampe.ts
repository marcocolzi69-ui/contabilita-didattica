import { trovaConto } from './conti';
import type { Cents, Registrazione, Registro, Riga } from './types';

export interface Quadratura {
  dare: Cents;
  avere: Cents;
  differenza: Cents;
  quadra: boolean;
}

export function quadratura(righe: Riga[]): Quadratura {
  const dare = righe.reduce((s, r) => s + r.dare, 0);
  const avere = righe.reduce((s, r) => s + r.avere, 0);
  return { dare, avere, differenza: dare - avere, quadra: dare === avere && dare > 0 };
}

export function ordina(registrazioni: Registrazione[]): Registrazione[] {
  return [...registrazioni].sort((a, b) => a.data.localeCompare(b.data) || a.numero - b.numero);
}

export interface RigaGiornale {
  numero: number;
  data: string;
  causale: string;
  descrizione: string;
  conto: number;
  nomeConto: string;
  dare: Cents;
  avere: Cents;
  progressivoDare: Cents;
  progressivoAvere: Cents;
}

/** Journal book: every line in date order with running totals. */
export function libroGiornale(registrazioni: Registrazione[]): RigaGiornale[] {
  let pd = 0;
  let pa = 0;
  const out: RigaGiornale[] = [];
  for (const r of ordina(registrazioni)) {
    for (const riga of r.righe) {
      if (riga.conto == null || (riga.dare === 0 && riga.avere === 0)) continue;
      pd += riga.dare;
      pa += riga.avere;
      out.push({
        numero: r.numero,
        data: r.data,
        causale: r.causale,
        descrizione: riga.descrizione ? `${r.descrizione} – ${riga.descrizione}` : r.descrizione,
        conto: riga.conto,
        nomeConto: trovaConto(riga.conto)?.nome ?? '?',
        dare: riga.dare,
        avere: riga.avere,
        progressivoDare: pd,
        progressivoAvere: pa,
      });
    }
  }
  return out;
}

export interface MovimentoMastrino {
  numero: number;
  data: string;
  descrizione: string;
  dare: Cents;
  avere: Cents;
  saldo: Cents; // positive = dare
}

/** Ledger of one account with progressive balance (positive means debit). */
export function mastrino(registrazioni: Registrazione[], conto: number): MovimentoMastrino[] {
  let saldo = 0;
  const out: MovimentoMastrino[] = [];
  for (const r of ordina(registrazioni)) {
    for (const riga of r.righe) {
      if (riga.conto !== conto) continue;
      saldo += riga.dare - riga.avere;
      out.push({ numero: r.numero, data: r.data, descrizione: r.descrizione, dare: riga.dare, avere: riga.avere, saldo });
    }
  }
  return out;
}

export interface RigaBilancio {
  conto: number;
  nome: string;
  natura: string;
  totaleDare: Cents;
  totaleAvere: Cents;
  saldoDare: Cents;
  saldoAvere: Cents;
}

/** Trial balance: totals and balances of every account that moved. */
export function bilancioDiVerifica(registrazioni: Registrazione[], finoAl?: string): RigaBilancio[] {
  const tot = new Map<number, { d: number; a: number }>();
  for (const r of registrazioni) {
    if (finoAl && r.data > finoAl) continue;
    for (const riga of r.righe) {
      if (riga.conto == null) continue;
      const t = tot.get(riga.conto) ?? { d: 0, a: 0 };
      t.d += riga.dare;
      t.a += riga.avere;
      tot.set(riga.conto, t);
    }
  }
  return [...tot.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([codice, t]) => {
      const c = trovaConto(codice);
      const s = t.d - t.a;
      return {
        conto: codice,
        nome: c?.nome ?? '?',
        natura: c?.natura ?? '',
        totaleDare: t.d,
        totaleAvere: t.a,
        saldoDare: s > 0 ? s : 0,
        saldoAvere: s < 0 ? -s : 0,
      };
    });
}

export interface RigaRegistroIva {
  protocollo: number;
  dataRegistrazione: string;
  numeroDocumento: string;
  dataDocumento: string;
  controparte: string;
  imponibile: Cents;
  aliquota: number;
  imposta: Cents;
  totale: Cents;
}

export function registroIva(registrazioni: Registrazione[], registro: Registro): RigaRegistroIva[] {
  let protocollo = 0;
  return ordina(registrazioni)
    .filter((r) => r.iva?.registro === registro)
    .map((r) => {
      const iva = r.iva!;
      protocollo += 1;
      return {
        protocollo,
        dataRegistrazione: r.data,
        numeroDocumento: iva.numeroDocumento,
        dataDocumento: iva.dataDocumento,
        controparte: iva.controparte,
        imponibile: iva.imponibile,
        aliquota: iva.aliquota,
        imposta: iva.imposta,
        totale: iva.imponibile + iva.imposta,
      };
    });
}

export function riepilogoAliquote(righe: RigaRegistroIva[]): { aliquota: number; imponibile: Cents; imposta: Cents }[] {
  const m = new Map<number, { imponibile: number; imposta: number }>();
  for (const r of righe) {
    const t = m.get(r.aliquota) ?? { imponibile: 0, imposta: 0 };
    t.imponibile += r.imponibile;
    t.imposta += r.imposta;
    m.set(r.aliquota, t);
  }
  return [...m.entries()].sort((a, b) => b[0] - a[0]).map(([aliquota, t]) => ({ aliquota, ...t }));
}

export interface RigaLiquidazione {
  mese: number; // 1-12
  ivaVendite: Cents;
  ivaAcquisti: Cents;
  creditoPrecedente: Cents;
  saldo: Cents; // positive = da versare, negative = credito
}

/** Monthly VAT settlement; a credit carries over to the next month. */
export function liquidazioneIva(registrazioni: Registrazione[], anno: number): RigaLiquidazione[] {
  const out: RigaLiquidazione[] = [];
  let credito = 0;
  for (let mese = 1; mese <= 12; mese++) {
    const prefisso = `${anno}-${String(mese).padStart(2, '0')}`;
    const delMese = registrazioni.filter((r) => r.data.startsWith(prefisso) && r.iva);
    const ivaVendite = delMese.filter((r) => r.iva!.registro !== 'acquisti').reduce((s, r) => s + r.iva!.imposta, 0);
    const ivaAcquisti = delMese.filter((r) => r.iva!.registro === 'acquisti').reduce((s, r) => s + r.iva!.imposta, 0);
    const saldo = ivaVendite - ivaAcquisti - credito;
    out.push({ mese, ivaVendite, ivaAcquisti, creditoPrecedente: credito, saldo });
    credito = saldo < 0 ? -saldo : 0;
  }
  return out;
}

export interface RigaCorrispettivi {
  data: string;
  lordo: Cents;
  aliquota: number;
  imponibile: Cents;
  imposta: Cents;
}

/** Retail takings register: one line per day and rate, as the law requires. */
export function registroCorrispettivi(registrazioni: Registrazione[]): RigaCorrispettivi[] {
  const m = new Map<string, RigaCorrispettivi>();
  for (const r of ordina(registrazioni)) {
    if (r.iva?.registro !== 'corrispettivi') continue;
    const parti = r.iva.dettaglio ?? [{ aliquota: r.iva.aliquota, imponibile: r.iva.imponibile, imposta: r.iva.imposta }];
    for (const d of parti) {
      const k = `${r.data}|${d.aliquota}`;
      const t = m.get(k) ?? { data: r.data, lordo: 0, aliquota: d.aliquota, imponibile: 0, imposta: 0 };
      t.imponibile += d.imponibile;
      t.imposta += d.imposta;
      t.lordo = t.imponibile + t.imposta;
      m.set(k, t);
    }
  }
  return [...m.values()].sort((a, b) => a.data.localeCompare(b.data) || b.aliquota - a.aliquota);
}
