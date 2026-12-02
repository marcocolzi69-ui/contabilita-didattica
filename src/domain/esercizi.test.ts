import { describe, expect, it } from 'vitest';
import { correggi, correggiCaso, puntiTesto, type Blocco, type RispostaCaso } from './esercizi';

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
