import type { Cents, Quadrante } from './types';

/**
 * An exercise is a free sequence of blocks, in the order the teacher wants:
 * plain text, multiple-choice questions and journal cases. The blocks never
 * hold the solution: that is stored apart, so students cannot read it
 * before handing in.
 */
export type Blocco =
  | { id: string; tipo: 'testo'; testo: string }
  | { id: string; tipo: 'scelta'; domanda: string; opzioni: string[] }
  | { id: string; tipo: 'caso'; titolo: string; testo: string; righe: number };

export type TipoBlocco = Blocco['tipo'];

export interface RigaCaso {
  conto: number | null;
  natura: Quadrante | '';
  dare: Cents;
  avere: Cents;
}

export interface RispostaCaso {
  data: string; // ISO yyyy-mm-dd, empty when not given
  righe: RigaCaso[];
}

/** Multiple choice: index of the chosen option. Case: the journal lines. */
export type Risposta = number | RispostaCaso;
export type Risposte = Record<string, Risposta>;

export interface FileEsercizio {
  formato: 'contabilita-didattica/esercizio@1';
  titolo: string;
  blocchi: Blocco[];
  soluzione: Risposte;
}

export const NATURE: { valore: Quadrante; nome: string }[] = [
  { valore: 'VFA', nome: 'VFA' },
  { valore: 'VFP', nome: 'VFP' },
  { valore: 'VEN', nome: 'VEN' },
  { valore: 'VEP', nome: 'VEP' },
  { valore: 'RETTIFICA', nome: 'Rettifica' },
  { valore: 'NEUTRO', nome: 'Fuori griglia' },
];

export const GIUDIZI = ['insufficiente', 'sufficiente', 'buono', 'ottimo'] as const;
export type Giudizio = (typeof GIUDIZI)[number];

export const rigaVuota = (): RigaCaso => ({ conto: null, natura: '', dare: 0, avere: 0 });

export function casoVuoto(righe: number): RispostaCaso {
  return { data: '', righe: Array.from({ length: Math.max(1, righe) }, rigaVuota) };
}

export const isCaso = (r: Risposta | undefined): r is RispostaCaso => typeof r === 'object' && r !== null;

const rigaUsata = (r: RigaCaso) => r.conto != null || r.dare !== 0 || r.avere !== 0 || r.natura !== '';

// ---------------------------------------------------------------- correction

export type EsitoConto = 'ok' | 'adiacente' | 'errato';
export type StatoEsito = 'giusto' | 'quasi' | 'errato' | 'vuoto';

export interface EsitoRiga {
  studente?: RigaCaso;
  soluzione?: RigaCaso;
  conto: EsitoConto;
  natura: boolean;
  sezione: boolean;
  importo: boolean;
}

export interface EsitoBlocco {
  stato: StatoEsito;
  punti: number;
  /** Cases only. */
  data?: boolean;
  righe?: EsitoRiga[];
}

export interface Esito {
  blocchi: Record<string, EsitoBlocco>;
  punti: number;
  massimo: number;
}

const sezione = (r: RigaCaso) => (r.dare !== 0 ? 'D' : r.avere !== 0 ? 'A' : '');
const importo = (r: RigaCaso) => r.dare || r.avere;

/** Adjacent account: the next or previous code in the chart of accounts. */
export function confrontaConto(studente: number | null, giusto: number | null): EsitoConto {
  if (studente == null || giusto == null) return studente === giusto ? 'ok' : 'errato';
  if (studente === giusto) return 'ok';
  return Math.abs(studente - giusto) === 1 ? 'adiacente' : 'errato';
}

function confrontaRiga(s: RigaCaso | undefined, g: RigaCaso | undefined): EsitoRiga {
  if (!s || !g) return { studente: s, soluzione: g, conto: 'errato', natura: false, sezione: false, importo: false };
  return {
    studente: s,
    soluzione: g,
    conto: confrontaConto(s.conto, g.conto),
    natura: s.natura === g.natura,
    sezione: sezione(s) === sezione(g),
    importo: importo(s) === importo(g),
  };
}

function affinita(s: RigaCaso, g: RigaCaso): number {
  const c = confrontaConto(s.conto, g.conto);
  return (c === 'ok' ? 4 : c === 'adiacente' ? 2 : 0) + (sezione(s) === sezione(g) ? 3 : 0) + (importo(s) === importo(g) ? 2 : 0) + (s.natura === g.natura ? 1 : 0);
}

/**
 * Lines may be written in any order: each solution line is paired with the
 * student line that resembles it most, then compared field by field.
 */
export function correggiCaso(risposta: RispostaCaso | undefined, soluzione: RispostaCaso): EsitoBlocco {
  const studente = (risposta?.righe ?? []).filter(rigaUsata);
  if (studente.length === 0) return { stato: 'vuoto', punti: 0, data: false, righe: soluzione.righe.filter(rigaUsata).map((g) => confrontaRiga(undefined, g)) };
  const giuste = soluzione.righe.filter(rigaUsata);
  const libere = new Set(studente.map((_, i) => i));
  const righe: EsitoRiga[] = [];
  for (const g of giuste) {
    let migliore = -1;
    let punteggio = 2; // below this the lines have nothing in common
    for (const i of libere) {
      const a = affinita(studente[i], g);
      if (a > punteggio) {
        migliore = i;
        punteggio = a;
      }
    }
    if (migliore >= 0) libere.delete(migliore);
    righe.push(confrontaRiga(migliore >= 0 ? studente[migliore] : undefined, g));
  }
  for (const i of libere) righe.push(confrontaRiga(studente[i], undefined));

  const data = !soluzione.data || risposta?.data === soluzione.data;
  const esatte = righe.every((r) => r.studente && r.soluzione && r.natura && r.sezione && r.importo && r.conto !== 'errato');
  if (!esatte || !data) return { stato: 'errato', punti: 0, data, righe };
  const adiacenti = righe.some((r) => r.conto === 'adiacente');
  return { stato: adiacenti ? 'quasi' : 'giusto', punti: adiacenti ? 0.5 : 1, data, righe };
}

export function correggi(blocchi: Blocco[], soluzione: Risposte, risposte: Risposte): Esito {
  const esiti: Record<string, EsitoBlocco> = {};
  let punti = 0;
  let massimo = 0;
  for (const b of blocchi) {
    if (b.tipo === 'testo') continue;
    const giusta = soluzione[b.id];
    const data = risposte[b.id];
    if (b.tipo === 'scelta') {
      if (typeof giusta !== 'number') continue; // no solution given: not graded
      const e: EsitoBlocco = typeof data !== 'number' ? { stato: 'vuoto', punti: 0 } : data === giusta ? { stato: 'giusto', punti: 1 } : { stato: 'errato', punti: 0 };
      esiti[b.id] = e;
    } else {
      if (!isCaso(giusta) || !giusta.righe.some(rigaUsata)) continue;
      esiti[b.id] = correggiCaso(isCaso(data) ? data : undefined, giusta);
    }
    punti += esiti[b.id].punti;
    massimo += 1;
  }
  return { blocchi: esiti, punti, massimo };
}

export function puntiTesto(e: Pick<Esito, 'punti' | 'massimo'>): string {
  const p = Number.isInteger(e.punti) ? String(e.punti) : e.punti.toFixed(1).replace('.', ',');
  return `${p} su ${e.massimo}`;
}

export function nuovoIdBlocco(): string {
  return 'b' + Math.random().toString(36).slice(2, 9);
}

export function leggiFileEsercizio(testo: string): FileEsercizio {
  const f = JSON.parse(testo) as Partial<FileEsercizio>;
  if (f.formato !== 'contabilita-didattica/esercizio@1' || !Array.isArray(f.blocchi)) {
    throw new Error('Il file non è un esercizio di Contabilità didattica.');
  }
  return { formato: f.formato, titolo: f.titolo ?? 'Esercizio importato', blocchi: f.blocchi, soluzione: f.soluzione ?? {} };
}
