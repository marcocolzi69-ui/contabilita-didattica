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
