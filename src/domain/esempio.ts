import type { Registrazione } from './types';

/** Small sample case used by "Carica esempio" and by the tests. */
export function esempio(): Registrazione[] {
  return [
    {
      id: 'e1', numero: 1, data: '2027-01-10', causale: 'FA', descrizione: 'Acquisto merci da Alfa Srl',
      iva: { registro: 'acquisti', numeroDocumento: '15', dataDocumento: '2027-01-08', controparte: 'Alfa Srl', imponibile: 100000, aliquota: 22, imposta: 22000 },
      righe: [
        { conto: 82, dare: 100000, avere: 0 },
        { conto: 40, dare: 22000, avere: 0 },
        { conto: 67, dare: 0, avere: 122000 },
      ],
    },
    {
      id: 'e2', numero: 2, data: '2027-01-20', causale: 'FV', descrizione: 'Vendita merci a Beta Spa',
      iva: { registro: 'vendite', numeroDocumento: '1', dataDocumento: '2027-01-20', controparte: 'Beta Spa', imponibile: 250000, aliquota: 22, imposta: 55000 },
      righe: [
        { conto: 27, dare: 305000, avere: 0 },
        { conto: 132, dare: 0, avere: 250000 },
        { conto: 72, dare: 0, avere: 55000 },
      ],
    },
    {
      id: 'e5', numero: 5, data: '2027-01-25', causale: 'CO', descrizione: 'Corrispettivi del giorno',
      iva: { registro: 'corrispettivi', numeroDocumento: '', dataDocumento: '2027-01-25', controparte: '', imponibile: 50000, aliquota: 22, imposta: 11000 },
      righe: [
        { conto: 45, dare: 61000, avere: 0 },
        { conto: 132, dare: 0, avere: 50000 },
        { conto: 72, dare: 0, avere: 11000 },
      ],
    },
    {
      id: 'e3', numero: 3, data: '2027-01-31', causale: 'PF', descrizione: 'Bonifico ad Alfa Srl',
      righe: [
        { conto: 67, dare: 122000, avere: 0 },
        { conto: 44, dare: 0, avere: 122000 },
      ],
    },
    {
      id: 'e4', numero: 4, data: '2027-02-15', causale: 'IC', descrizione: 'Incasso da Beta Spa',
      righe: [
        { conto: 44, dare: 305000, avere: 0 },
        { conto: 27, dare: 0, avere: 305000 },
      ],
    },
  ];
}
