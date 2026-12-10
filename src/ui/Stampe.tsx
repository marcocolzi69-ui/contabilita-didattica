import { Fragment, useState } from 'react';
import { PIANO_DEI_CONTI, trovaConto } from '../domain/conti';
import { CAUSALI } from '../domain/causali';
import { data as fData, euro, MESI } from '../domain/formato';
import {
  bilancioDiVerifica, libroGiornale, liquidazioneIva, mastrino, registroCorrispettivi, registroIva, riepilogoAliquote,
} from '../domain/stampe';
import { registroCespiti, riepilogoCespiti, type Bene } from '../domain/cespiti';
import type { Registrazione, Registro, SchedaCespite } from '../domain/types';
import { SchedaBene } from './PrimaNota';
import { CampoConto } from './campi';

function Intestazione({ titolo, sotto }: { titolo: string; sotto?: string }) {
  return (
    <div className="intestazione-stampa">
      <h1>{titolo}</h1>
      {sotto && <p className="aiuto">{sotto}</p>}
      <button className="tasto secondario non-stampare" onClick={() => window.print()}>Stampa / PDF</button>
    </div>
  );
}

export function LibroGiornale({ regs }: { regs: Registrazione[] }) {
  const righe = libroGiornale(regs);
  let ultimo = -1;
  return (
    <section>
      <Intestazione titolo="Libro giornale" sotto="Scritture in ordine di data, con totali progressivi." />
      <table className="griglia stampa">
        <thead>
          <tr>
            <th>N.</th><th>Data</th><th>Cau</th><th>Conto</th><th>Descrizione</th>
            <th className="num">Dare</th><th className="num">Avere</th>
            <th className="num">Progr. dare</th><th className="num">Progr. avere</th>
          </tr>
        </thead>
        <tbody>
          {righe.map((g, i) => {
            const nuova = g.numero !== ultimo;
            ultimo = g.numero;
            return (
              <tr key={i} className={nuova ? 'inizio' : ''}>
                <td>{nuova ? g.numero : ''}</td>
                <td>{nuova ? fData(g.data) : ''}</td>
                <td>{nuova ? g.causale : ''}</td>
                <td>{g.conto} {g.nomeConto}</td>
                <td>{g.descrizione}</td>
                <td className="num">{euro(g.dare)}</td>
                <td className="num">{euro(g.avere)}</td>
                <td className="num tenue">{euro(g.progressivoDare, true)}</td>
                <td className="num tenue">{euro(g.progressivoAvere, true)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

export function Mastrini({ regs }: { regs: Registrazione[] }) {
  const usati = [...new Set(regs.flatMap((r) => r.righe.map((x) => x.conto)).filter((c): c is number => c != null))].sort((a, b) => a - b);
  const [conto, setConto] = useState<number | null>(usati[0] ?? null);
  const mov = conto != null ? mastrino(regs, conto) : [];
  const td = mov.reduce((s, m) => s + m.dare, 0);
  const ta = mov.reduce((s, m) => s + m.avere, 0);
  const c = trovaConto(conto);
  return (
    <section>
      <Intestazione titolo="Mastrini" sotto="Movimenti di un conto con il saldo progressivo." />
      <div className="filtri non-stampare">
        <label>Conto <CampoConto value={conto} onChange={setConto} /></label>
        <span className="aiuto">Conti movimentati: {usati.map((u) => (
          <button key={u} className={`chip ${u === conto ? 'attivo' : ''}`} onClick={() => setConto(u)}>{u}</button>
        ))}</span>
      </div>
      {c && (
        <>
          <h2>{c.codice} · {c.nome} <small>({c.natura})</small></h2>
          <table className="griglia stampa">
            <thead>
              <tr><th>N.</th><th>Data</th><th>Descrizione</th><th className="num">Dare</th><th className="num">Avere</th><th className="num">Saldo</th></tr>
            </thead>
            <tbody>
              {mov.length === 0 && <tr><td colSpan={6} className="vuoto">Nessun movimento su questo conto.</td></tr>}
              {mov.map((m, i) => (
                <tr key={i}>
                  <td>{m.numero}</td><td>{fData(m.data)}</td><td>{m.descrizione}</td>
                  <td className="num">{euro(m.dare)}</td><td className="num">{euro(m.avere)}</td>
                  <td className="num">{euro(Math.abs(m.saldo), true)} {m.saldo > 0 ? 'D' : m.saldo < 0 ? 'A' : ''}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3}><b>Totali</b></td>
                <td className="num"><b>{euro(td, true)}</b></td>
                <td className="num"><b>{euro(ta, true)}</b></td>
                <td className="num"><b>{euro(Math.abs(td - ta), true)} {td > ta ? 'D' : td < ta ? 'A' : ''}</b></td>
              </tr>
            </tfoot>
          </table>
        </>
      )}
    </section>
  );
}

export function BilancioVerifica({ regs }: { regs: Registrazione[] }) {
  const [finoAl, setFinoAl] = useState('');
  const righe = bilancioDiVerifica(regs, finoAl || undefined);
  const tot = righe.reduce(
    (s, r) => ({ td: s.td + r.totaleDare, ta: s.ta + r.totaleAvere, sd: s.sd + r.saldoDare, sa: s.sa + r.saldoAvere }),
    { td: 0, ta: 0, sd: 0, sa: 0 },
  );
  return (
    <section>
      <Intestazione titolo="Bilancio di verifica" sotto="Totali e saldi di tutti i conti movimentati." />
      <div className="filtri non-stampare">
        <label>Fino al <input type="date" value={finoAl} onChange={(e) => setFinoAl(e.target.value)} /></label>
      </div>
      <table className="griglia stampa">
        <thead>
          <tr>
            <th>Conto</th><th>Denominazione</th><th>Nat.</th>
            <th className="num">Totale dare</th><th className="num">Totale avere</th>
            <th className="num">Saldo dare</th><th className="num">Saldo avere</th>
          </tr>
        </thead>
        <tbody>
          {righe.map((r) => (
            <tr key={r.conto}>
              <td>{r.conto}</td><td>{r.nome}</td><td>{r.natura}</td>
              <td className="num">{euro(r.totaleDare)}</td><td className="num">{euro(r.totaleAvere)}</td>
              <td className="num">{euro(r.saldoDare)}</td><td className="num">{euro(r.saldoAvere)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={3}><b>Totali</b> {tot.sd === tot.sa ? <span className="ok">quadra</span> : <span className="ko">non quadra</span>}</td>
            <td className="num"><b>{euro(tot.td, true)}</b></td><td className="num"><b>{euro(tot.ta, true)}</b></td>
            <td className="num"><b>{euro(tot.sd, true)}</b></td><td className="num"><b>{euro(tot.sa, true)}</b></td>
          </tr>
        </tfoot>
      </table>
    </section>
  );
}

export function RegistroIva({ regs, registro }: { regs: Registrazione[]; registro: Registro }) {
  const righe = registroIva(regs, registro);
  const riep = riepilogoAliquote(righe);
  return (
    <section>
      <Intestazione titolo={`Registro IVA ${registro}`} sotto="Documenti in ordine di protocollo, con riepilogo per aliquota." />
      <table className="griglia stampa">
        <thead>
          <tr>
            <th>Prot.</th><th>Data reg.</th><th>N. doc</th><th>Data doc.</th>
            <th>{registro === 'acquisti' ? 'Fornitore' : 'Cliente'}</th>
            <th className="num">Imponibile</th><th className="num">Alq.</th><th className="num">Imposta</th><th className="num">Totale</th>
          </tr>
        </thead>
        <tbody>
          {righe.length === 0 && <tr><td colSpan={9} className="vuoto">Nessun documento registrato.</td></tr>}
          {righe.map((r) => (
            <tr key={r.protocollo}>
              <td>{r.protocollo}</td><td>{fData(r.dataRegistrazione)}</td><td>{r.numeroDocumento}</td><td>{fData(r.dataDocumento)}</td>
              <td>{r.controparte}</td>
              <td className="num">{euro(r.imponibile, true)}</td><td className="num">{r.aliquota}%</td>
              <td className="num">{euro(r.imposta, true)}</td><td className="num">{euro(r.totale, true)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {riep.length > 0 && (
        <>
          <h2>Riepilogo per aliquota</h2>
          <table className="griglia stampa stretta">
            <thead><tr><th className="num">Aliquota</th><th className="num">Imponibile</th><th className="num">Imposta</th></tr></thead>
            <tbody>
              {riep.map((r) => (
                <tr key={r.aliquota}><td className="num">{r.aliquota}%</td><td className="num">{euro(r.imponibile, true)}</td><td className="num">{euro(r.imposta, true)}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}

export function Liquidazione({ regs }: { regs: Registrazione[] }) {
  const anni = [...new Set(regs.map((r) => Number(r.data.slice(0, 4))))].sort();
  const [anno, setAnno] = useState(anni[anni.length - 1] ?? new Date().getFullYear());
  const righe = liquidazioneIva(regs, anno);
  return (
    <section>
      <Intestazione titolo="Liquidazione IVA mensile" sotto="Legge i registri: IVA su vendite e corrispettivi meno IVA acquisti, con il credito che passa al mese dopo." />
      <div className="filtri non-stampare">
        <label>Anno <input type="number" value={anno} onChange={(e) => setAnno(Number(e.target.value))} /></label>
      </div>
      <table className="griglia stampa">
        <thead>
          <tr><th>Mese</th><th className="num">IVA vendite e corrispettivi</th><th className="num">IVA acquisti</th><th className="num">Credito precedente</th><th className="num">Da versare</th><th className="num">A credito</th></tr>
        </thead>
        <tbody>
          {righe.map((r) => (
            <tr key={r.mese}>
              <td>{MESI[r.mese - 1]}</td>
              <td className="num">{euro(r.ivaVendite)}</td><td className="num">{euro(r.ivaAcquisti)}</td>
              <td className="num">{euro(r.creditoPrecedente)}</td>
              <td className="num">{r.saldo > 0 ? euro(r.saldo) : ''}</td>
              <td className="num">{r.saldo < 0 ? euro(-r.saldo) : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** Editing asset cards from the register; without it the register is read-only. */
export interface ModificaSchede {
  onSalva: (s: SchedaCespite) => void;
  /** Whether this asset belongs to the entries the user may change. */
  puo: (b: Bene) => boolean;
  fondiIniziali: boolean;
}

/**
 * Register of depreciable assets. With `teorica` off (an exercise not yet
 * handed in) it shows only what the student recorded, without the quotas
 * computed by the app.
 */
export function RegistroCespiti({ regs, teorica, modifica }: { regs: Registrazione[]; teorica: boolean; modifica?: ModificaSchede }) {
  const [bozza, setBozza] = useState<SchedaCespite | null>(null);
  const anni = [...new Set(regs.map((r) => Number(r.data.slice(0, 4))))].sort();
  const [anno, setAnno] = useState(anni[anni.length - 1] ?? new Date().getFullYear());
  const righe = registroCespiti(regs, anno);
  const riep = riepilogoCespiti(regs, anno);
  const somma = (f: (x: (typeof righe)[number]) => number) => righe.reduce((s, x) => s + f(x), 0);
  const colonne = teorica ? 14 : 10;
  return (
    <section>
      <Intestazione
        titolo="Registro dei beni ammortizzabili"
        sotto={teorica
          ? 'Beni registrati con la scheda del bene, quote calcolate a quote costanti e confronto con la contabilità.'
          : 'Beni registrati con la scheda del bene e situazione dei conti. Le quote calcolate dall\'app compaiono dopo la consegna.'}
      />
      <div className="filtri non-stampare">
        <label>Anno <input type="number" value={anno} onChange={(e) => setAnno(Number(e.target.value))} /></label>
      </div>
      <div className="scorrevole">
      <table className="griglia stampa registro-cespiti">
        <thead>
          <tr>
            <th>Bene</th><th>Conto</th><th>Acquisto</th><th>In funzione dal</th>
            <th className="num">Costo storico</th><th className="num">Aumenti (+) / riduzioni (−) dell'anno</th><th className="num">Aliq.</th>
            <th className="num">Ammortamenti a inizio anno</th>
            {teorica && <><th className="num">Quota dell'anno</th><th className="num">Ammortamenti a fine anno</th><th className="num">Valore residuo</th></>}
            <th>Vendita</th><th className="num">Prezzo</th>
            {teorica && <th className="num">Plus (+) / minus (−)</th>}
          </tr>
        </thead>
        <tbody>
          {righe.length === 0 && <tr><td colSpan={colonne} className="vuoto">
            {riep.length > 0
              ? 'Nessun bene nel registro: ci sono movimenti sui conti delle immobilizzazioni o dei fondi, ma manca la scheda del bene. Il bene entra nel registro con la registrazione dell\'acquisto o con la situazione iniziale dell\'esercizio.'
              : 'Nessun bene. Registra l\'acquisto su un conto di immobilizzazione e compila la scheda del bene.'}
          </td></tr>}
          {righe.map((x) => {
            const s = x.bene.scheda;
            const aperta = bozza?.id === s.id;
            return (
              <Fragment key={s.id}>
              <tr>
                <td>
                  {s.descrizione}{s.integrale ? ' (fino a 516,46 €)' : ''}
                  {modifica?.puo(x.bene) && !aperta && (
                    <div className="non-stampare"><button className="piccolo" onClick={() => setBozza(s)}>Modifica scheda</button></div>
                  )}
                </td>
                <td>{x.bene.conto} {trovaConto(x.bene.conto)?.nome}</td>
                <td>{fData(x.bene.dataAcquisto)}</td>
                <td>{fData(s.entrataInFunzione)}{s.primoAnno === 'meta' ? ' (½ aliq. 1° anno)' : s.primoAnno === 'giorni' ? ' (a giorni)' : ''}</td>
                <td className="num">{euro(x.bene.costo, true)}</td>
                <td className="num">{x.variazioniAnno ? `${x.variazioniAnno > 0 ? '+' : '−'} ${euro(Math.abs(x.variazioniAnno), true)}` : ''}</td>
                <td className="num">{String(s.aliquota).replace('.', ',')}%</td>
                <td className="num">{euro(x.fondoInizio)}</td>
                {teorica && <><td className="num">{euro(x.quota)}</td><td className="num">{euro(x.fondoFine)}</td><td className="num">{euro(x.residuo, true)}</td></>}
                <td>{x.bene.vendita ? fData(x.bene.vendita.data) : ''}</td>
                <td className="num">{x.bene.vendita ? euro(x.bene.vendita.prezzo, true) : ''}</td>
                {teorica && <td className="num">{x.plusMinus != null ? `${x.plusMinus >= 0 ? '+' : '−'} ${euro(Math.abs(x.plusMinus), true)}` : ''}</td>}
              </tr>
              {aperta && modifica && bozza && (
                <tr className="riga-scheda non-stampare">
                  <td colSpan={colonne}>
                    <div className="scheda-bene">
                      <SchedaBene conto={x.bene.conto} scheda={bozza} fondiIniziali={modifica.fondiIniziali} onChange={setBozza} />
                      <div className="tasti">
                        <button className="tasto" onClick={() => { modifica.onSalva(bozza); setBozza(null); }}>Salva la scheda</button>
                        <button className="tasto secondario" onClick={() => setBozza(null)}>Annulla</button>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
              </Fragment>
            );
          })}
        </tbody>
        {teorica && righe.length > 0 && (
          <tfoot>
            <tr>
              <td colSpan={4}><b>Totali</b></td>
              <td className="num"><b>{euro(somma((x) => x.bene.costo), true)}</b></td>
              <td className="num"><b>{euro(somma((x) => x.variazioniAnno))}</b></td><td />
              <td className="num"><b>{euro(somma((x) => x.fondoInizio), true)}</b></td>
              <td className="num"><b>{euro(somma((x) => x.quota), true)}</b></td>
              <td className="num"><b>{euro(somma((x) => x.fondoFine), true)}</b></td>
              <td className="num"><b>{euro(somma((x) => x.residuo), true)}</b></td>
              <td colSpan={3} />
            </tr>
          </tfoot>
        )}
      </table>
      </div>

      {riep.length > 0 && (
        <>
          <h2>Situazione dei conti al 31/12/{anno}</h2>
          <table className="griglia stampa">
            <thead>
              <tr>
                <th>Conto</th><th className="num">Saldo del conto</th><th className="num">Fondo ammortamento</th>
                <th className="num">Valore residuo</th><th className="num">Quote registrate nell'anno</th>
                {teorica && <><th className="num">Quote calcolate</th><th className="num">Differenza</th></>}
              </tr>
            </thead>
            <tbody>
              {riep.map((c) => {
                const diff = c.quoteRegistrate - c.quoteTeoriche;
                return (
                  <tr key={c.conto}>
                    <td>{c.conto} {c.nome}</td>
                    <td className="num">{euro(c.saldo, true)}</td>
                    <td className="num">{c.inConto ? <span className="tenue">in conto</span> : euro(c.fondo, true)}</td>
                    <td className="num">{euro(c.saldo - c.fondo, true)}</td>
                    <td className="num">{euro(c.quoteRegistrate, true)}</td>
                    {teorica && <><td className="num">{euro(c.quoteTeoriche, true)}</td><td className={`num ${diff ? 'ko' : 'ok'}`}>{diff ? euro(diff, true) : 'nessuna'}</td></>}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="aiuto">Saldo del conto e fondo vengono dalle registrazioni. Per gli immateriali l'ammortamento è in conto: il saldo del conto è già il valore netto. Le quote registrate sono i movimenti dell'anno sul conto di ammortamento.</p>
        </>
      )}
    </section>
  );
}

export function PianoConti() {
  const [q, setQ] = useState('');
  const t = q.trim().toLowerCase();
  const conti = PIANO_DEI_CONTI.filter((c) => !t || c.nome.toLowerCase().includes(t) || String(c.codice) === t);
  return (
    <section>
      <Intestazione titolo="Anagrafica piano dei conti" sotto="Piano dei conti del corso. La natura decide il quadrante: FIN finanziario, ECO economico, RET rettifica, NEU chiusura." />
      <div className="filtri non-stampare"><label>Cerca <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="es. banca" /></label></div>
      <table className="griglia stampa">
        <thead><tr><th>Codice</th><th>Denominazione</th><th>Natura</th></tr></thead>
        <tbody>
          {conti.map((c) => <tr key={c.codice}><td>{c.codice}</td><td>{c.nome}</td><td>{c.natura}</td></tr>)}
        </tbody>
      </table>
    </section>
  );
}

export function Causali() {
  return (
    <section>
      <Intestazione titolo="Causali contabili" sotto="Ogni causale propone i conti della scrittura; lo studente li completa." />
      <table className="griglia stampa">
        <thead><tr><th>Codice</th><th>Descrizione</th><th>Registro IVA</th><th>Conti proposti</th></tr></thead>
        <tbody>
          {CAUSALI.map((c) => (
            <tr key={c.codice}>
              <td>{c.codice}</td><td>{c.descrizione}</td><td>{c.registro ?? ''}</td>
              <td>{c.righe.map((r, i) => (
                <div key={i}>{r.sezione === 'D' ? 'Dare' : 'Avere'}: {r.conto != null ? `${r.conto} ${trovaConto(r.conto)?.nome}` : `(${r.ruolo || 'a scelta'})`}</div>
              ))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function RegistroCorrispettivi({ regs }: { regs: Registrazione[] }) {
  const righe = registroCorrispettivi(regs);
  const riep = new Map<number, { lordo: number; imponibile: number; imposta: number }>();
  for (const r of righe) {
    const t = riep.get(r.aliquota) ?? { lordo: 0, imponibile: 0, imposta: 0 };
    t.lordo += r.lordo; t.imponibile += r.imponibile; t.imposta += r.imposta;
    riep.set(r.aliquota, t);
  }
  return (
    <section>
      <Intestazione titolo="Registro dei corrispettivi" sotto="Incassi giornalieri al dettaglio, per aliquota, con lo scorporo dell'IVA." />
      <table className="griglia stampa">
        <thead>
          <tr><th>Data</th><th className="num">Corrispettivi lordi</th><th className="num">Alq.</th><th className="num">Imponibile</th><th className="num">Imposta</th></tr>
        </thead>
        <tbody>
          {righe.length === 0 && <tr><td colSpan={5} className="vuoto">Nessun corrispettivo registrato. Usa la causale CO in prima nota.</td></tr>}
          {righe.map((r, i) => (
            <tr key={i}>
              <td>{fData(r.data)}</td><td className="num">{euro(r.lordo, true)}</td><td className="num">{r.aliquota}%</td>
              <td className="num">{euro(r.imponibile, true)}</td><td className="num">{euro(r.imposta, true)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {riep.size > 0 && (
        <>
          <h2>Riepilogo per aliquota</h2>
          <table className="griglia stampa stretta">
            <thead><tr><th className="num">Aliquota</th><th className="num">Lordo</th><th className="num">Imponibile</th><th className="num">Imposta</th></tr></thead>
            <tbody>
              {[...riep.entries()].sort((a, b) => b[0] - a[0]).map(([a, t]) => (
                <tr key={a}><td className="num">{a}%</td><td className="num">{euro(t.lordo, true)}</td><td className="num">{euro(t.imponibile, true)}</td><td className="num">{euro(t.imposta, true)}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
