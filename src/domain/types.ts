/** Amounts are integer euro cents to avoid floating point errors. */
export type Cents = number;

/** Account nature as used in the course: financial, economic, contra-asset, closing. */
export type Natura = 'FIN' | 'ECO' | 'RET' | 'NEU';

/** Quadrant of the course grid lit by a journal line. */
export type Quadrante = 'VFA' | 'VFP' | 'VEN' | 'VEP' | 'RETTIFICA' | 'NEUTRO';

export interface Conto {
  codice: number;
  nome: string;
  natura: Natura;
}

export type Registro = 'acquisti' | 'vendite' | 'corrispettivi';

export interface DatiIva {
  registro: Registro;
  numeroDocumento: string;
  dataDocumento: string; // ISO yyyy-mm-dd
  controparte: string;
  imponibile: Cents;
  aliquota: number; // percent, e.g. 22
  imposta: Cents;
  /** Retail takings only: one line per VAT rate collected that day. */
  dettaglio?: DettaglioAliquota[];
}

export interface DettaglioAliquota {
  aliquota: number;
  imponibile: Cents;
  imposta: Cents;
}

export interface Riga {
  conto: number | null;
  dare: Cents;
  avere: Cents;
  descrizione?: string;
  /** Exercises only: the nature the student states for the line. */
  natura?: Quadrante;
  /** Fixed asset bought: on a line in dare of an asset account. */
  cespite?: SchedaCespite;
  /** Fixed asset sold or scrapped: on a line in avere of an asset account. */
  dismissione?: Dismissione;
  /**
   * Change in the cost of an asset already recorded: in dare an increase
   * (ancillary costs, extraordinary maintenance), in avere a reduction
   * (grant deducted from cost, write-down).
   */
  variazione?: { cespiteId: string };
}

/**
 * Card of a fixed asset, filled in when it is recorded. It feeds the asset
 * register and is never graded. The cost is the amount of the line.
 */
export interface SchedaCespite {
  id: string;
  descrizione: string;
  /** Date the asset is ready for use: depreciation starts here (OIC 16). */
  entrataInFunzione: string; // ISO yyyy-mm-dd
  aliquota: number; // percent, e.g. 12.5
  /** First-year rule: twelfths from the month of entry, actual days, or half the rate. */
  primoAnno: 'mesi' | 'giorni' | 'meta';
  /** Unit cost up to 516,46 €: fully depreciated in the first year. */
  integrale: boolean;
  /**
   * Opening entries only: depreciation already done before that year. For
   * assets with a fund it is the fund; for intangibles written down directly
   * ("in conto") the line already shows the net value, so the original cost
   * is the line plus this amount.
   */
  fondoIniziale: Cents;
}

export interface Dismissione {
  cespiteId: string;
  /** Sale price net of VAT; 0 when scrapped. */
  prezzo: Cents;
}

export interface Registrazione {
  id: string;
  numero: number;
  data: string; // ISO yyyy-mm-dd
  causale: string;
  descrizione: string;
  iva?: DatiIva;
  righe: Riga[];
  /** Exercises only: the operation of the text this entry records. */
  operazione?: string;
}

export type Sezione = 'D' | 'A';

/** Which amount of an IVA document a template line takes. */
export type Importo = 'imponibile' | 'imposta' | 'totale' | 'libero';

export interface RigaModello {
  ruolo: string;
  conto: number | null;
  sezione: Sezione;
  importo: Importo;
}

export interface Causale {
  codice: string;
  descrizione: string;
  registro?: Registro;
  righe: RigaModello[];
}
