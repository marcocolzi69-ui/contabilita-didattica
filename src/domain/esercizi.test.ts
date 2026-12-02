import { describe, expect, it } from 'vitest';
import { correggi, correggiCaso, correggiPrimaNota, puntiTesto, type Blocco, type RispostaCaso } from './esercizi';

const caso = (data: string, ...righe: [number | null, string, number, number][]): RispostaCaso => ({
  data,
  righe: righe.map(([conto, natura, dare, avere]) => ({ conto, natura: natura as never, dare, avere })),
});

const SOL = caso('2026-12-31', [116, 'VEN', 145000, 0], [80, 'VFP', 0, 145000]);

describe('correggiCaso', () => {
  it('accepts lines in any order', () => {
    const e = correggiCaso(caso('2026-12-31', [80, 'VFP', 0, 145000], [116, 'VEN', 145000, 0]), SOL);
    expect(e.stato).toBe('giusto');
    expect(e.punti).toBe(1);
  });
  it('gives half a point for an adjacent account', () => {
    const e = correggiCaso(caso('2026-12-31', [115, 'VEN', 145000, 0], [80, 'VFP', 0, 145000]), SOL);
    expect(e.stato).toBe('quasi');
    expect(e.punti).toBe(0.5);
    expect(e.righe?.[0].conto).toBe('adiacente');
  });
  it('fails on wrong nature, amount, side, date or extra lines', () => {
    expect(correggiCaso(caso('2026-12-31', [116, 'VFA', 145000, 0], [80, 'VFP', 0, 145000]), SOL).stato).toBe('errato');
    expect(correggiCaso(caso('2026-12-31', [116, 'VEN', 140000, 0], [80, 'VFP', 0, 140000]), SOL).stato).toBe('errato');
    expect(correggiCaso(caso('2026-12-31', [116, 'VEN', 0, 145000], [80, 'VFP', 145000, 0]), SOL).stato).toBe('errato');
    expect(correggiCaso(caso('2026-12-30', [116, 'VEN', 145000, 0], [80, 'VFP', 0, 145000]), SOL).stato).toBe('errato');
    const extra = correggiCaso(caso('2026-12-31', [116, 'VEN', 145000, 0], [80, 'VFP', 0, 145000], [42, 'VFA', 100, 0]), SOL);
    expect(extra.stato).toBe('errato');
    expect(extra.righe).toHaveLength(3);
  });
  it('reports a missing line', () => {
    const e = correggiCaso(caso('2026-12-31', [116, 'VEN', 145000, 0]), SOL);
    expect(e.stato).toBe('errato');
    expect(e.righe?.[1].studente).toBeUndefined();
  });
  it('ignores the date when the solution has none', () => {
    expect(correggiCaso(caso('', [116, 'VEN', 145000, 0], [80, 'VFP', 0, 145000]), { ...SOL, data: '' }).stato).toBe('giusto');
  });
  it('marks an empty answer', () => {
    expect(correggiCaso(caso('', [null, '', 0, 0]), SOL).stato).toBe('vuoto');
  });
});

describe('correggi', () => {
  const blocchi: Blocco[] = [
    { id: 't', tipo: 'testo', testo: 'Istruzioni' },
    { id: 'q', tipo: 'scelta', domanda: '?', opzioni: ['a', 'b'] },
    { id: 'c', tipo: 'caso', titolo: 'Ratei', testo: '', righe: 2 },
  ];
  it('scores questions and cases, skipping text', () => {
    const e = correggi(blocchi, { q: 1, c: SOL }, { q: 1, c: caso('2026-12-31', [115, 'VEN', 145000, 0], [80, 'VFP', 0, 145000]) });
    expect(e.massimo).toBe(2);
    expect(e.punti).toBe(1.5);
    expect(puntiTesto(e)).toBe('1,5 su 2');
    expect(e.blocchi.q.stato).toBe('giusto');
  });
});

describe('correggiPrimaNota', () => {
  const reg = (id: string, op: string, data: string, ...righe: [number, string, number, number][]) => ({
    id, numero: 1, data, causale: 'GEN', descrizione: '', operazione: op,
    righe: righe.map(([conto, natura, dare, avere]) => ({ conto, natura: natura as never, dare, avere })),
  });
  const ops = [{ id: 'o1', testo: 'Acquisto' }, { id: 'o2', testo: 'Stipendi' }];
  const sol = [
    reg('s1', 'o1', '2027-01-03', [82, 'VEN', 100000, 0], [67, 'VFP', 0, 100000]),
    reg('s2', 'o2', '2027-01-31', [98, 'VEN', 200000, 0], [75, 'VFP', 0, 200000]),
    reg('s3', 'o2', '2027-01-31', [75, 'VFA', 50000, 0], [74, 'VFP', 0, 50000]),
  ];
  it('scores one point per operation, pairing several entries', () => {
    const studente = [
      reg('a', 'o1', '2027-01-03', [67, 'VFP', 0, 100000], [82, 'VEN', 100000, 0]),
      reg('b', 'o2', '2027-01-31', [75, 'VFA', 50000, 0], [74, 'VFP', 0, 50000]),
      reg('c', 'o2', '2027-01-31', [98, 'VEN', 200000, 0], [75, 'VFP', 0, 200000]),
    ];
    const e = correggiPrimaNota(ops, studente, sol);
    expect(e.massimo).toBe(2);
    expect(e.punti).toBe(2);
  });
  it('fails an operation with a missing entry and marks unrecorded ones', () => {
    const studente = [reg('b', 'o2', '2027-01-31', [98, 'VEN', 200000, 0], [75, 'VFP', 0, 200000])];
    const e = correggiPrimaNota(ops, studente, sol);
    expect(e.operazioni?.o1.stato).toBe('vuoto');
    expect(e.operazioni?.o2.stato).toBe('errato');
    expect(e.punti).toBe(0);
  });
  it('counts inside correggi', () => {
    const blocchi: Blocco[] = [{ id: 'p', tipo: 'primanota', testo: '', operazioni: ops, iniziali: [] }];
    const e = correggi(blocchi, { p: { registrazioni: sol } }, { p: { registrazioni: sol } });
    expect(puntiTesto(e)).toBe('2 su 2');
  });
});
