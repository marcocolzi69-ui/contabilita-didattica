import { trovaConto } from './conti';
import { ordina } from './stampe';
import type { Cents, Registrazione, SchedaCespite } from './types';

/**
 * Asset accounts of the course chart with their depreciation accounts and the
 * rate the asset card proposes.
 *
 * Course rule (Giornata 7): intangibles are written down directly, "in conto"
 * (no fund: the chart has funds 18-20 but using them is an error); tangibles
 * use the fund. Tangible rates are typical values of the D.M. 31/12/1988
 * table, which change with the business sector: the teacher can always type
 * another rate. A null rate means "no proposal".
 */
export interface Categoria {
  /** Fund account; null for intangibles written down directly or land. */
  fondo: number | null;
  ammortamento: number | null;
  inConto: boolean;
  aliquota: number | null;
  nota: string;
}

export const CATEGORIE: Record<number, Categoria> = {
  1: { fondo: 13, ammortamento: 102, inConto: false, aliquota: 10, nota: 'Macchinari operatori e impianti: 10% in molti settori; il coefficiente dipende dal settore (D.M. 31/12/1988).' },
  2: { fondo: 14, ammortamento: 103, inConto: false, aliquota: 20, nota: 'Attrezzatura varia e minuta: 20% in molti settori (D.M. 31/12/1988).' },
  3: { fondo: 15, ammortamento: 104, inConto: false, aliquota: 20, nota: "Macchine d'ufficio elettromeccaniche ed elettroniche, computer: 20%. Mobili e macchine ordinarie d'ufficio: 12%." },
  4: { fondo: 16, ammortamento: 105, inConto: false, aliquota: 15, nota: 'Arredamento: 15% in molti settori (D.M. 31/12/1988).' },
  5: { fondo: 17, ammortamento: 106, inConto: false, aliquota: 25, nota: 'Autovetture e motoveicoli: 25%. Autoveicoli da trasporto: 20%.' },
  6: { fondo: null, ammortamento: 107, inConto: true, aliquota: 50, nota: 'Brevetti: fino al 50% annuo (art. 103, c. 1, TUIR). Ammortamento in conto, senza fondo.' },
  7: { fondo: null, ammortamento: 108, inConto: true, aliquota: 20, nota: 'Costi di impianto e ampliamento: entro cinque anni (art. 2426, n. 5, c.c.). Ammortamento in conto, senza fondo.' },
  8: { fondo: null, ammortamento: 109, inConto: true, aliquota: 50, nota: 'Software (diritti di utilizzazione): fino al 50% annuo (art. 103, c. 1, TUIR). Ammortamento in conto, senza fondo.' },
  9: { fondo: null, ammortamento: 207, inConto: true, aliquota: 5.56, nota: 'Avviamento: 1/18 annuo ai fini fiscali (art. 103, c. 3, TUIR); in bilancio sulla vita utile, al massimo 10 anni se non stimabile. Ammortamento in conto, senza fondo.' },
  10: { fondo: null, ammortamento: 208, inConto: true, aliquota: null, nota: 'Migliorie su beni di terzi: in base alla durata del contratto. Ammortamento in conto, senza fondo.' },
  11: { fondo: 21, ammortamento: 110, inConto: false, aliquota: null, nota: "Diritto d'uso: in base alla durata del contratto." },
  181: { fondo: null, ammortamento: null, inConto: false, aliquota: 0, nota: 'Terreni: non si ammortizzano.' },
  182: { fondo: 12, ammortamento: 101, inConto: false, aliquota: 3, nota: 'Fabbricati: 3% in molti settori (D.M. 31/12/1988). Il terreno sottostante va scorporato e non si ammortizza.' },
};

export const isContoCespite = (conto: number | null | undefined): conto is number => conto != null && conto in CATEGORIE;

export function nuovaScheda(id: string, conto: number, descrizione: string, data: string): SchedaCespite {
  return {
    id,
    descrizione,
    entrataInFunzione: data,
    aliquota: CATEGORIE[conto]?.aliquota ?? 0,
    primoAnno: 'mesi',
    integrale: false,
    fondoIniziale: 0,
  };
}

/** Replace an asset card wherever it is stored (edited from the register). */
export function aggiornaScheda(registrazioni: Registrazione[], scheda: SchedaCespite): Registrazione[] {
  return registrazioni.map((r) =>
    r.righe.some((x) => x.cespite?.id === scheda.id)
      ? { ...r, righe: r.righe.map((x) => (x.cespite?.id === scheda.id ? { ...x, cespite: scheda } : x)) }
      : r,
  );
}

/** An asset as found in the entries: its card, cost, changes and possible sale. */
export interface Bene {
  scheda: SchedaCespite;
  conto: number;
  /** Original cost. */
  costo: Cents;
  dataAcquisto: string;
  /** Entry that records the purchase (or the opening entry). */
  registrazioneId: string;
  /** Increases (+) and reductions (−) of the cost. */
  variazioni: { data: string; importo: Cents }[];
  vendita?: { data: string; prezzo: Cents };
}

export function beniDa(registrazioni: Registrazione[]): Bene[] {
  const beni: Bene[] = [];
  const ordinate = ordina(registrazioni);
  for (const r of ordinate) {
    for (const riga of r.righe) {
      if (riga.cespite && isContoCespite(riga.conto) && riga.dare > 0) {
        const giaFatto = CATEGORIE[riga.conto].inConto ? riga.cespite.fondoIniziale : 0;
        beni.push({ scheda: riga.cespite, conto: riga.conto, costo: riga.dare + giaFatto, dataAcquisto: r.data, registrazioneId: r.id, variazioni: [] });
      }
    }
  }
  const trova = (id: string) => beni.find((b) => b.scheda.id === id);
  for (const r of ordinate) {
    for (const riga of r.righe) {
      const v = riga.variazione && trova(riga.variazione.cespiteId);
      if (v) v.variazioni.push({ data: r.data, importo: riga.dare - riga.avere });
      const d = riga.dismissione && trova(riga.dismissione.cespiteId);
      if (d) d.vendita = { data: r.data, prezzo: riga.dismissione!.prezzo };
    }
  }
  return beni;
}

const anno = (iso: string) => Number(iso.slice(0, 4));
const mese = (iso: string) => Number(iso.slice(5, 7));
const giorniAnno = (y: number) => ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365);
/** Days from one date to another, both included. */
const giorni = (da: string, a: string) => Math.round((Date.parse(a) - Date.parse(da)) / 86400000) + 1;

/**
 * Share of the yearly quota due in year y for a cost component that starts
 * depreciating on `inizio`. In its first year the card's rule applies:
 * twelfths from the month of entry (the course method), actual days, or half
 * the rate. In the year of sale the quota runs up to the sale (twelfths up to
 * the month of sale, or days).
 */
function frazione(y: number, inizio: string, vendita: string | undefined, regola: SchedaCespite['primoAnno']): number {
  if (anno(inizio) > y) return 0;
  const primo = anno(inizio) === y;
  const vendutoOra = !!vendita && anno(vendita) === y;
  const da = primo ? inizio : `${y}-01-01`;
  const a = vendutoOra ? vendita! : `${y}-12-31`;
  if (a < da) return 0;
  if (primo && regola === 'meta' && !vendutoOra) return 0.5;
  if (!primo && !vendutoOra) return 1;
  if (regola === 'giorni') return giorni(da, a) / giorniAnno(y);
  return (mese(a) - mese(da) + 1) / 12;
}

/** Cost to depreciate at the end of year y: original cost plus changes so far. */
export function base(bene: Bene, y: number): Cents {
  return bene.costo + bene.variazioni.filter((v) => anno(v.data) <= y).reduce((s, v) => s + v.importo, 0);
}

/**
 * Straight-line quota of one year, never more than the residual value.
 * An increase depreciates from its own date, with the first-year rule; a
 * reduction made in the year of entry (e.g. a grant deducted from cost) counts
 * from the start, a later one (a write-down) from the following year.
 */
export function quotaAnno(bene: Bene, y: number, fondoInizio: Cents): Cents {
  const s = bene.scheda;
  if (s.aliquota <= 0 || !s.entrataInFunzione) return 0;
  if (anno(s.entrataInFunzione) > y) return 0;
  if (bene.vendita && anno(bene.vendita.data) < y) return 0;
  const residuo = base(bene, y) - fondoInizio;
  if (residuo <= 0) return 0;
  if (s.integrale) return residuo;
  const a = s.aliquota / 100;
  const v = bene.vendita?.data;
  let q = bene.costo * a * frazione(y, s.entrataInFunzione, v, s.primoAnno);
  for (const x of bene.variazioni) {
    if (x.importo > 0) {
      const inizio = x.data > s.entrataInFunzione ? x.data : s.entrataInFunzione;
      q += x.importo * a * frazione(y, inizio, v, s.primoAnno);
    } else {
      const inizio = anno(x.data) <= anno(s.entrataInFunzione) ? s.entrataInFunzione : `${anno(x.data) + 1}-01-01`;
      q += x.importo * a * frazione(y, inizio, v, s.primoAnno);
    }
  }
  return Math.max(0, Math.min(Math.round(q), residuo));
}

export interface RigaRegistroCespiti {
  bene: Bene;
  /** Increases minus reductions recorded in the year. */
  variazioniAnno: Cents;
  /** Depreciation done up to the end of the previous year (fund, or direct write-downs). */
  fondoInizio: Cents;
  quota: Cents;
  fondoFine: Cents;
  residuo: Cents;
  /** Sale in this year: price minus residual value (positive = gain). */
  plusMinus?: Cents;
}

/** Register of depreciable assets for one year, with the computed quotas. */
export function registroCespiti(registrazioni: Registrazione[], y: number): RigaRegistroCespiti[] {
  return beniDa(registrazioni)
    .filter((b) => anno(b.dataAcquisto) <= y && !(b.vendita && anno(b.vendita.data) < y))
    .map((bene) => {
      let fondo = bene.scheda.fondoIniziale;
      for (let k = anno(bene.dataAcquisto); k < y; k++) fondo += quotaAnno(bene, k, fondo);
      const quota = quotaAnno(bene, y, fondo);
      const fondoFine = fondo + quota;
      const residuo = base(bene, y) - fondoFine;
      const venduto = bene.vendita && anno(bene.vendita.data) === y;
      return {
        bene,
        variazioniAnno: bene.variazioni.filter((v) => anno(v.data) === y).reduce((s, v) => s + v.importo, 0),
        fondoInizio: fondo,
        quota,
        fondoFine,
        residuo,
        plusMinus: venduto ? bene.vendita!.prezzo - residuo : undefined,
      };
    });
}

export interface RiepilogoCategoria {
  conto: number;
  nome: string;
  inConto: boolean;
  /** From the entries up to 31/12: balance of the asset account and of its fund. */
  saldo: Cents;
  fondo: Cents;
  quoteRegistrate: Cents;
  /** From the register. */
  quoteTeoriche: Cents;
}

/** Per asset account: what the entries show next to what the register computes. */
export function riepilogoCespiti(registrazioni: Registrazione[], y: number): RiepilogoCategoria[] {
  const fine = `${y}-12-31`;
  const inizio = `${y}-01-01`;
  const registro = registroCespiti(registrazioni, y);
  const saldo = (conto: number | null, soloAnno: boolean) => {
    if (conto == null) return 0;
    let s = 0;
    for (const r of registrazioni) {
      if (r.data > fine || (soloAnno && r.data < inizio)) continue;
      for (const riga of r.righe) if (riga.conto === conto) s += riga.dare - riga.avere;
    }
    return s;
  };
  const usati = new Set<number>(registro.map((x) => x.bene.conto));
  // An asset account also shows when only its fund or its depreciation cost moved
  // (e.g. a depreciation entry for an asset nobody registered).
  const daCollegato = new Map<number, number>();
  for (const [k, c] of Object.entries(CATEGORIE)) {
    if (c.fondo != null) daCollegato.set(c.fondo, Number(k));
    if (c.ammortamento != null) daCollegato.set(c.ammortamento, Number(k));
  }
  for (const r of registrazioni) for (const riga of r.righe) {
    if (isContoCespite(riga.conto)) usati.add(riga.conto);
    const legato = riga.conto == null ? undefined : daCollegato.get(riga.conto);
    if (legato != null) usati.add(legato);
  }
  return [...usati].sort((a, b) => a - b).map((conto) => {
    const cat = CATEGORIE[conto];
    return {
      conto,
      nome: trovaConto(conto)?.nome ?? '?',
      inConto: cat.inConto,
      saldo: saldo(conto, false),
      fondo: cat.fondo == null ? 0 : -saldo(cat.fondo, false),
      quoteRegistrate: saldo(cat.ammortamento, true),
      quoteTeoriche: registro.filter((x) => x.bene.conto === conto).reduce((s, x) => s + x.quota, 0),
    };
  });
}
