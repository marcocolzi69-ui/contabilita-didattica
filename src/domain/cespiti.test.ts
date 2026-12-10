import { describe, expect, it } from 'vitest';
import { aggiornaScheda, beniDa, CATEGORIE, nuovaScheda, quotaAnno, registroCespiti, riepilogoCespiti } from './cespiti';
import { trovaConto } from './conti';
import type { Registrazione, Riga, SchedaCespite } from './types';

const scheda = (campi: Partial<SchedaCespite>): SchedaCespite => ({ ...nuovaScheda('c1', 1, 'Impianto', '2027-07-01'), aliquota: 10, ...campi });

const reg = (id: string, data: string, righe: Riga[]): Registrazione => ({ id, numero: 1, data, causale: 'GEN', descrizione: id, righe });

const acquisto = (s: SchedaCespite, costo: number, data: string, conto = 1, fondo = 0): Registrazione =>
  reg('acq-' + s.id, data, [
    { conto, dare: costo, avere: 0, cespite: s },
    ...(fondo ? [{ conto: CATEGORIE[conto].fondo!, dare: 0, avere: fondo }] : []),
    { conto: 67, dare: 0, avere: costo - fondo },
  ]);

describe('categorie dei cespiti', () => {
  it('points every asset account to existing accounts', () => {
    for (const [conto, c] of Object.entries(CATEGORIE)) {
      expect(trovaConto(Number(conto))).toBeDefined();
      if (c.fondo != null) expect(trovaConto(c.fondo)?.natura).toBe('RET');
      if (c.ammortamento != null) expect(trovaConto(c.ammortamento)?.natura).toBe('ECO');
    }
  });

  it('intangibles are written down directly, without a fund (Giornata 7)', () => {
    for (const conto of [6, 7, 8, 9, 10]) {
      expect(CATEGORIE[conto].inConto).toBe(true);
      expect(CATEGORIE[conto].fondo).toBeNull();
    }
    expect(CATEGORIE[1].fondo).toBe(13);
  });

  it('proposes the rate of the category and twelfths in the first year', () => {
    expect(nuovaScheda('x', 9, 'Avviamento', '2027-01-01')).toMatchObject({ aliquota: 5.56, primoAnno: 'mesi' });
    expect(nuovaScheda('x', 10, 'Migliorie', '2027-01-01').aliquota).toBe(0);
  });
});

describe('quote di ammortamento', () => {
  it('full year: 50.000 × 10% = 5.000 (G7-40)', () => {
    const [b] = beniDa([acquisto(scheda({ entrataInFunzione: '2026-01-10' }), 5000000, '2026-01-10')]);
    expect(quotaAnno(b, 2026, 0)).toBe(500000);
    expect(quotaAnno(b, 2027, 500000)).toBe(500000);
  });

  it('first year in twelfths from the month of entry (G7-41)', () => {
    const [luglio] = beniDa([acquisto(scheda({}), 5000000, '2027-07-01')]);
    expect(quotaAnno(luglio, 2027, 0)).toBe(250000);
    const [dicembre] = beniDa([acquisto(scheda({ entrataInFunzione: '2027-12-01' }), 5000000, '2027-12-01')]);
    expect(quotaAnno(dicembre, 2027, 0)).toBe(41667);
    expect(quotaAnno(dicembre, 2026, 0)).toBe(0);
  });

  it('first year at half rate, or by actual days', () => {
    const [meta] = beniDa([acquisto(scheda({ entrataInFunzione: '2027-12-01', primoAnno: 'meta' }), 5000000, '2027-12-01')]);
    expect(quotaAnno(meta, 2027, 0)).toBe(250000);
    const [giorni] = beniDa([acquisto(scheda({ entrataInFunzione: '2027-04-01', primoAnno: 'giorni', aliquota: 20 }), 1000000, '2027-04-01')]);
    // 10.000 × 20% × 275/365
    expect(quotaAnno(giorni, 2027, 0)).toBe(150685);
  });

  it('assets up to 516,46 € are depreciated in full in the first year', () => {
    const [b] = beniDa([acquisto(scheda({ integrale: true }), 40000, '2027-03-15', 3)]);
    expect(quotaAnno(b, 2027, 0)).toBe(40000);
  });

  it('never goes beyond the residual value; land is not depreciated', () => {
    const [b] = beniDa([acquisto(scheda({ entrataInFunzione: '2020-01-01' }), 1000000, '2027-01-01', 1, 950000)]);
    expect(quotaAnno(b, 2027, 950000)).toBe(50000);
    const [terreno] = beniDa([acquisto(nuovaScheda('t', 181, 'Terreno', '2027-01-01'), 1000000, '2027-01-01', 181)]);
    expect(quotaAnno(terreno, 2027, 0)).toBe(0);
  });

  it('an increase depreciates from its date (extraordinary maintenance, G5 example 12)', () => {
    const furgone = scheda({ id: 'f', entrataInFunzione: '2026-01-01', aliquota: 20 });
    const motore = reg('m', '2027-09-12', [{ conto: 5, dare: 300000, avere: 0, variazione: { cespiteId: 'f' } }, { conto: 67, dare: 0, avere: 300000 }]);
    const [x] = registroCespiti([acquisto(furgone, 3000000, '2026-01-01', 5), motore], 2027);
    // 30.000 × 20% + 3.000 × 20% × 4/12 (settembre-dicembre)
    expect(x.quota).toBe(620000);
    expect(x.variazioniAnno).toBe(300000);
    expect(registroCespiti([acquisto(furgone, 3000000, '2026-01-01', 5)], 2027)[0].quota).toBe(600000);
  });

  it('a grant deducted from cost in the year of entry reduces the base from the start (G5 example 10)', () => {
    const impianto = scheda({ id: 'i', entrataInFunzione: '2027-03-01' });
    const contributo = reg('c', '2027-06-30', [{ conto: 38, dare: 2000000, avere: 0 }, { conto: 1, dare: 0, avere: 2000000, variazione: { cespiteId: 'i' } }]);
    const [x] = registroCespiti([acquisto(impianto, 8000000, '2027-03-01'), contributo], 2027);
    // (80.000 − 20.000) × 10% × 10/12
    expect(x.quota).toBe(500000);
    expect(x.residuo).toBe(5500000);
  });
});

describe('modifica della scheda dal registro', () => {
  it('replaces the card in the entry that holds it and recomputes the quota', () => {
    const s = scheda({ id: 'k', entrataInFunzione: '2027-07-01' });
    const regs = [acquisto(s, 5000000, '2027-07-01')];
    const nuove = aggiornaScheda(regs, { ...s, entrataInFunzione: '2027-12-01' });
    expect(nuove[0].righe[0].cespite?.entrataInFunzione).toBe('2027-12-01');
    expect(regs[0].righe[0].cespite?.entrataInFunzione).toBe('2027-07-01');
    expect(registroCespiti(nuove, 2027)[0].quota).toBe(41667);
  });
});

describe('registro dei beni ammortizzabili', () => {
  const iniziale = scheda({ id: 'c2', entrataInFunzione: '2024-03-01', fondoIniziale: 600000, aliquota: 20 });

  it('starts from the fund of the opening entries and carries it over', () => {
    const regs = [acquisto(iniziale, 1000000, '2027-01-01', 1, 600000)];
    expect(registroCespiti(regs, 2027)[0]).toMatchObject({ fondoInizio: 600000, quota: 200000, fondoFine: 800000, residuo: 200000 });
    expect(registroCespiti(regs, 2028)[0]).toMatchObject({ fondoInizio: 800000, quota: 200000, residuo: 0 });
    expect(registroCespiti(regs, 2029)[0]).toMatchObject({ quota: 0, residuo: 0 });
  });

  it('intangible in the opening entries: the line is the net value', () => {
    const brevetto = nuovaScheda('b', 6, 'Brevetto', '2025-01-01');
    brevetto.aliquota = 20;
    brevetto.fondoIniziale = 1800000;
    const [x] = registroCespiti([acquisto(brevetto, 1200000, '2027-01-01', 6)], 2027);
    expect(x.bene.costo).toBe(3000000);
    expect(x).toMatchObject({ fondoInizio: 1800000, quota: 600000, residuo: 600000 });
  });

  it('sale: quota up to the month of sale, then gain or loss', () => {
    const vendita = reg('v', '2027-06-30', [
      { conto: 27, dare: 427000, avere: 0 },
      { conto: 13, dare: 700000, avere: 0 },
      { conto: 1, dare: 0, avere: 1000000, dismissione: { cespiteId: 'c2', prezzo: 350000 } },
      { conto: 72, dare: 0, avere: 77000 },
      { conto: 146, dare: 0, avere: 50000 },
    ]);
    const regs = [acquisto(iniziale, 1000000, '2027-01-01', 1, 600000), vendita];
    const [x] = registroCespiti(regs, 2027);
    // 2.000 × 6/12
    expect(x.quota).toBe(100000);
    expect(x.residuo).toBe(300000);
    expect(x.plusMinus).toBe(50000);
    expect(registroCespiti(regs, 2028)).toHaveLength(0);
  });

  it('compares the entries with the computed quotas, with and without fund', () => {
    const am = reg('a', '2027-12-31', [{ conto: 102, dare: 250000, avere: 0 }, { conto: 13, dare: 0, avere: 250000 }]);
    const sw = nuovaScheda('s', 8, 'Gestionale', '2027-01-15');
    const amSw = reg('as', '2027-12-31', [{ conto: 109, dare: 200000, avere: 0 }, { conto: 8, dare: 0, avere: 200000 }]);
    const regs = [acquisto(scheda({}), 5000000, '2027-07-01'), am, acquisto(sw, 400000, '2027-01-15', 8), amSw];
    const [imp, soft] = riepilogoCespiti(regs, 2027);
    expect(imp).toMatchObject({ conto: 1, saldo: 5000000, fondo: 250000, quoteRegistrate: 250000, quoteTeoriche: 250000 });
    expect(soft).toMatchObject({ conto: 8, inConto: true, saldo: 200000, fondo: 0, quoteRegistrate: 200000, quoteTeoriche: 200000 });
  });

  it('shows the asset account when only the depreciation entry exists', () => {
    const am = reg('a', '2026-12-31', [{ conto: 106, dare: 50000, avere: 0 }, { conto: 17, dare: 0, avere: 50000 }]);
    const riep = riepilogoCespiti([am], 2026);
    expect(riep).toHaveLength(1);
    expect(riep[0]).toMatchObject({ conto: 5, saldo: 0, fondo: 50000, quoteRegistrate: 50000, quoteTeoriche: 0 });
  });
});
