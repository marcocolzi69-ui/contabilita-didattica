import { describe, expect, it } from 'vitest';
import { PIANO_DEI_CONTI, quadrante, trovaConto } from './conti';
import { corrispettiviDaLordi, impostaDa, righeDaCausale, scorporo, trovaCausale } from './causali';
import { esempio } from './esempio';
import { euro, parseEuro } from './formato';
import {
  bilancioDiVerifica, libroGiornale, liquidazioneIva, mastrino, quadratura, registroCorrispettivi, registroIva, riepilogoAliquote,
} from './stampe';

describe('piano dei conti', () => {
  it('loads the course chart with natures', () => {
    expect(PIANO_DEI_CONTI).toHaveLength(207);
    expect(trovaConto(44)?.nome).toBe('Banca X c/c');
    expect(trovaConto(60)?.natura).toBe('RET');
    expect(trovaConto(87)).toBeUndefined();
  });

  it('maps nature and section to the course grid', () => {
    expect(quadrante('FIN', 'D')).toBe('VFA');
    expect(quadrante('FIN', 'A')).toBe('VFP');
    expect(quadrante('ECO', 'D')).toBe('VEN');
    expect(quadrante('ECO', 'A')).toBe('VEP');
    expect(quadrante('RET', 'A')).toBe('RETTIFICA');
    expect(quadrante('NEU', 'D')).toBe('NEUTRO');
  });
});

describe('formato', () => {
  it('formats and parses Italian amounts', () => {
    expect(euro(123456)).toBe('1.234,56');
    expect(parseEuro('1.234,56')).toBe(123456);
    expect(parseEuro('1234,5')).toBe(123450);
    expect(parseEuro('1234.56')).toBe(123456);
    expect(parseEuro('1.000')).toBe(100000);
    expect(parseEuro('')).toBe(0);
  });
});

describe('causali', () => {
  it('builds a balanced purchase invoice', () => {
    const imposta = impostaDa(100000, 22);
    const righe = righeDaCausale(trovaCausale('FA')!, { imponibile: 100000, imposta });
    expect(righe.map((r) => [r.conto, r.dare, r.avere])).toEqual([
      [null, 100000, 0],
      [40, 22000, 0],
      [67, 0, 122000],
    ]);
    expect(quadratura(righe).quadra).toBe(true);
  });
});

describe('stampe', () => {
  const regs = esempio();

  it('every sample entry balances', () => {
    for (const r of regs) expect(quadratura(r.righe).quadra).toBe(true);
  });

  it('journal has running totals', () => {
    const g = libroGiornale(regs);
    const last = g[g.length - 1];
    expect(last.progressivoDare).toBe(last.progressivoAvere);
    expect(last.progressivoDare).toBe(122000 + 305000 + 61000 + 122000 + 305000);
  });

  it('ledger gives the bank balance', () => {
    const m = mastrino(regs, 44);
    expect(m[m.length - 1].saldo).toBe(305000 - 122000);
    expect(mastrino(regs, 45)[0].saldo).toBe(61000);
  });

  it('trial balance balances', () => {
    const b = bilancioDiVerifica(regs);
    const sd = b.reduce((s, r) => s + r.saldoDare, 0);
    const sa = b.reduce((s, r) => s + r.saldoAvere, 0);
    expect(sd).toBe(sa);
    expect(b.find((r) => r.conto === 27)?.saldoDare).toBe(0);
  });

  it('VAT registers and settlement', () => {
    const acq = registroIva(regs, 'acquisti');
    expect(acq).toHaveLength(1);
    expect(riepilogoAliquote(acq)).toEqual([{ aliquota: 22, imponibile: 100000, imposta: 22000 }]);
    const liq = liquidazioneIva(regs, 2027);
    expect(liq[0].saldo).toBe(55000 + 11000 - 22000);
  });

  it('retail takings register and VAT extraction', () => {
    expect(scorporo(61000, 22)).toEqual({ imponibile: 50000, imposta: 11000 });
    const s = scorporo(10000, 22); // 100,00 lordo
    expect(s.imponibile + s.imposta).toBe(10000);
    expect(s).toEqual({ imponibile: 8197, imposta: 1803 });
    const c = registroCorrispettivi(regs);
    expect(c).toEqual([{ data: '2027-01-25', lordo: 61000, aliquota: 22, imponibile: 50000, imposta: 11000 }]);
  });

  it('retail takings with several rates on the same day', () => {
    const c = corrispettiviDaLordi([{ lordo: 12200, aliquota: 22 }, { lordo: 11000, aliquota: 10 }]);
    expect(c.imponibile).toBe(10000 + 10000);
    expect(c.imposta).toBe(2200 + 1000);
    const reg = registroCorrispettivi([{
      id: 'x', numero: 1, data: '2027-03-01', causale: 'CO', descrizione: '',
      iva: { registro: 'corrispettivi', numeroDocumento: '', dataDocumento: '2027-03-01', controparte: '', aliquota: 22, ...c },
      righe: [],
    }]);
    expect(reg.map((r) => [r.aliquota, r.lordo])).toEqual([[22, 12200], [10, 11000]]);
  });

  it('VAT credit carries over to the next month', () => {
    const liq = liquidazioneIva(regs.filter((r) => r.iva?.registro === 'acquisti'), 2027);
    expect(liq[0].saldo).toBe(-22000);
    expect(liq[1].creditoPrecedente).toBe(22000);
  });
});
