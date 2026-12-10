import { Fragment, useEffect, useRef, useState } from 'react';
import { quadrante, trovaConto } from '../domain/conti';
import { CAUSALI, corrispettiviDaLordi, impostaDa, righeDaCausale, trovaCausale } from '../domain/causali';
import { beniDa, CATEGORIE, isContoCespite, nuovaScheda, type Bene } from '../domain/cespiti';
import { data as fData, euro } from '../domain/formato';
import { quadratura } from '../domain/stampe';
import type { DatiIva, Registrazione, Riga, SchedaCespite } from '../domain/types';
import { CampoConto, CampoImporto, CampoPercentuale } from './campi';
import { NATURE } from '../domain/esercizi';
import { nuovoId } from './store';

type Props = {
  regs: Registrazione[];
  setRegs: (f: (r: Registrazione[]) => Registrazione[]) => void;
};

export function PrimaNota({ regs, setRegs }: Props) {
  const [inModifica, setInModifica] = useState<Registrazione | null>(null);

  const nuova = () => {
    const numero = regs.reduce((m, r) => Math.max(m, r.numero), 0) + 1;
    const ultimaData = regs.length ? regs[regs.length - 1].data : new Date().toISOString().slice(0, 10);
    setInModifica({ id: nuovoId(), numero, data: ultimaData, causale: '', descrizione: '', righe: [] });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F3' && !inModifica) {
        e.preventDefault();
        nuova();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (inModifica) {
    return (
      <Maschera
        iniziale={inModifica}
        beni={beniDa(regs)}
        fondiIniziali
        onAnnulla={() => setInModifica(null)}
        onConferma={(r) => {
          setRegs((prev) => (prev.some((p) => p.id === r.id) ? prev.map((p) => (p.id === r.id ? r : p)) : [...prev, r]));
          setInModifica(null);
        }}
        onElimina={
          regs.some((p) => p.id === inModifica.id)
            ? () => {
                setRegs((prev) => prev.filter((p) => p.id !== inModifica.id));
                setInModifica(null);
              }
            : undefined
        }
      />
    );
  }

  const ordinate = [...regs].sort((a, b) => a.data.localeCompare(b.data) || a.numero - b.numero);
  return (
    <section>
      <h1>Gestione prima nota</h1>
      <p className="aiuto">Scegli una registrazione per modificarla, oppure premi F3 per inserirne una nuova.</p>
      <table className="griglia">
        <thead>
          <tr>
            <th>N.</th>
            <th>Data reg.</th>
            <th>Cau</th>
            <th>Descrizione</th>
            <th>N. doc</th>
            <th>Data doc.</th>
            <th>Controparte</th>
            <th className="num">Totale dare</th>
            <th>Stato</th>
          </tr>
        </thead>
        <tbody>
          {ordinate.length === 0 && (
            <tr>
              <td colSpan={9} className="vuoto">Nessuna registrazione. Premi F3 Inserimento.</td>
            </tr>
          )}
          {ordinate.map((r) => {
            const q = quadratura(r.righe);
            return (
              <tr key={r.id} className="cliccabile" onClick={() => setInModifica(r)}>
                <td>{r.numero}</td>
                <td>{fData(r.data)}</td>
                <td>{r.causale}</td>
                <td>{r.descrizione}</td>
                <td>{r.iva?.numeroDocumento}</td>
                <td>{r.iva ? fData(r.iva.dataDocumento) : ''}</td>
                <td>{r.iva?.controparte}</td>
                <td className="num">{euro(q.dare)}</td>
                <td>{q.quadra ? <span className="ok">quadra</span> : <span className="ko">non quadra</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="tasti">
        <button className="tasto" onClick={nuova}>F3 Inserimento</button>
      </div>
    </section>
  );
}

/**
 * How the nature of each line is handled: shown from the chart of accounts
 * (free practice), chosen by the student (exercises), or chosen by the
 * teacher with a suggestion from the account (solutions).
 */
export type ModoNatura = 'auto' | 'studente' | 'docente';

export function Maschera(props: {
  iniziale: Registrazione;
  onConferma: (r: Registrazione) => void;
  onAnnulla: () => void;
  onElimina?: () => void;
  natura?: ModoNatura;
  /** Shown above the form, e.g. the text of the operation to record. */
  intestazione?: React.ReactNode;
  /** Assets already recorded, to pick the one sold. */
  beni?: Bene[];
  /** Asset cards ask for the fund already accumulated (opening entries). */
  fondiIniziali?: boolean;
}) {
  const modo = props.natura ?? 'auto';
  const [r, setR] = useState<Registrazione>(props.iniziale);
  // F10 may fire while a field is still being edited: read the latest state.
  const ultimo = useRef(r);
  ultimo.current = r;
  const causale = trovaCausale(r.causale);
  const q = quadratura(r.righe);

  const scegliCausale = (codice: string) => {
    const c = trovaCausale(codice);
    if (!c) {
      setR({ ...r, causale: '', iva: undefined, righe: [] });
      return;
    }
    const iva = c.registro
      ? r.iva && r.iva.registro === c.registro
        ? r.iva
        : { registro: c.registro, numeroDocumento: '', dataDocumento: r.data, controparte: '', imponibile: 0, aliquota: 22, imposta: 0 }
      : undefined;
    setR({ ...r, causale: codice, descrizione: r.descrizione || c.descrizione, iva, righe: righeDaCausale(c, iva) });
  };

  const aggiornaIva = (campi: Partial<NonNullable<Registrazione['iva']>>) => {
    if (!r.iva || !causale) return;
    const iva = { ...r.iva, ...campi };
    if (iva.registro !== 'corrispettivi' && ('imponibile' in campi || 'aliquota' in campi)) {
      iva.imposta = impostaDa(iva.imponibile, iva.aliquota);
    }
    // Keep the accounts the student chose, refresh only the amounts.
    const proposte = righeDaCausale(causale, iva);
    const righe = r.righe.map((riga, i) => {
      const m = causale.righe[i];
      if (!m || m.importo === 'libero') return riga;
      return { ...riga, dare: proposte[i].dare, avere: proposte[i].avere };
    });
    setR({ ...r, iva, righe });
  };

  const setRiga = (i: number, campi: Partial<Riga>) =>
    setR({
      ...r,
      righe: r.righe.map((riga, j) => {
        if (j !== i) return riga;
        const n = { ...riga, ...campi };
        const c = trovaConto(n.conto);
        if (modo === 'docente' && !n.natura && c && (n.dare || n.avere)) n.natura = quadrante(c.natura, n.dare ? 'D' : 'A');
        return n;
      }),
    });

  const conferma = () => {
    const cur = ultimo.current;
    const righe = cur.righe.filter((x) => x.conto != null || x.dare || x.avere).map((x) => {
      const c = trovaConto(x.conto);
      const y = modo === 'docente' && !x.natura && c && (x.dare || x.avere) ? { ...x, natura: quadrante(c.natura, x.dare ? 'D' : 'A') } : x;
      return sistemaCespite(y, cur);
    });
    props.onConferma({ ...cur, righe });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F10') {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur();
        setTimeout(conferma, 0);
      } else if (e.key === 'F9') {
        e.preventDefault();
        props.onAnnulla();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <section>
      <h1>Prima nota · registrazione n. {r.numero}</h1>
      {props.intestazione}

      <fieldset className="testata">
        <label>
          Data reg.
          <input type="date" value={r.data} onChange={(e) => setR({ ...r, data: e.target.value })} />
        </label>
        <label>
          Causale
          <select value={r.causale} onChange={(e) => scegliCausale(e.target.value)}>
            <option value="">– scegli –</option>
            {CAUSALI.map((c) => (
              <option key={c.codice} value={c.codice}>
                {c.codice} · {c.descrizione}
              </option>
            ))}
          </select>
        </label>
        <label className="largo">
          Descrizione
          <input value={r.descrizione} onChange={(e) => setR({ ...r, descrizione: e.target.value })} />
        </label>
      </fieldset>

      {r.iva && (
        <fieldset className="testata iva">
          <legend>{r.iva.registro === 'corrispettivi' ? 'Corrispettivi del giorno' : `Documento IVA · registro ${r.iva.registro}`}</legend>
          {r.iva.registro === 'corrispettivi' ? (
            <Corrispettivi
              iva={r.iva}
              onChange={(lordi) => aggiornaIva(corrispettiviDaLordi(lordi))}
            />
          ) : (<>
          <label>
            N. doc.
            <input value={r.iva.numeroDocumento} onChange={(e) => aggiornaIva({ numeroDocumento: e.target.value })} />
          </label>
          <label>
            Data doc.
            <input type="date" value={r.iva.dataDocumento} onChange={(e) => aggiornaIva({ dataDocumento: e.target.value })} />
          </label>
          <label className="largo">
            {r.iva.registro === 'acquisti' ? 'Fornitore' : 'Cliente'}
            <input value={r.iva.controparte} onChange={(e) => aggiornaIva({ controparte: e.target.value })} />
          </label>
          <label>
            Imponibile
            <CampoImporto value={r.iva.imponibile} onChange={(c) => aggiornaIva({ imponibile: c })} />
          </label>
          <label>
            Alq. %
            <select value={r.iva.aliquota} onChange={(e) => aggiornaIva({ aliquota: Number(e.target.value) })}>
              {[22, 10, 5, 4, 0].map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </label>
          <label>
            Imposta
            <CampoImporto value={r.iva.imposta} onChange={(c) => aggiornaIva({ imposta: c })} />
          </label>
          <div className="totale">Totale documento <b>{euro(r.iva.imponibile + r.iva.imposta, true)}</b></div>
          </>)}
        </fieldset>
      )}

      <table className="griglia righe">
        <thead>
          <tr>
            <th></th>
            <th>Conto</th>
            <th className="num">Dare</th>
            <th className="num">Avere</th>
            {modo === 'auto' ? (<><th>Natura</th><th>Quadrante</th></>) : <th>Natura</th>}
            <th></th>
          </tr>
        </thead>
        <tbody>
          {r.righe.map((riga, i) => {
            const conto = trovaConto(riga.conto);
            const sez = riga.dare ? 'D' : riga.avere ? 'A' : null;
            const colonne = modo === 'auto' ? 7 : 6;
            return (
              <Fragment key={i}>
              <tr>
                <td className="ruolo">{riga.descrizione}</td>
                <td><CampoConto value={riga.conto} onChange={(c) => setRiga(i, { conto: c })} label={`Conto riga ${i + 1}`} /></td>
                <td><CampoImporto value={riga.dare} onChange={(c) => setRiga(i, { dare: c, avere: c ? 0 : riga.avere })} label={`Dare riga ${i + 1}`} /></td>
                <td><CampoImporto value={riga.avere} onChange={(c) => setRiga(i, { avere: c, dare: c ? 0 : riga.dare })} label={`Avere riga ${i + 1}`} /></td>
                {modo === 'auto' ? (<>
                  <td>{conto?.natura}</td>
                  <td>{conto && sez ? <span className={`quad q-${quadrante(conto.natura, sez)}`}>{quadrante(conto.natura, sez)}</span> : ''}</td>
                </>) : (
                  <td>
                    <select value={riga.natura ?? ''} aria-label={`Natura riga ${i + 1}`} onChange={(e) => setRiga(i, { natura: (e.target.value || undefined) as Riga['natura'] })}>
                      <option value="">—</option>
                      {NATURE.map((n) => <option key={n.valore} value={n.valore}>{n.nome}</option>)}
                    </select>
                  </td>
                )}
                <td>
                  <button className="piccolo" title="Togli riga" onClick={() => setR({ ...r, righe: r.righe.filter((_, j) => j !== i) })}>×</button>
                </td>
              </tr>
              {isContoCespite(riga.conto) && (riga.dare > 0 || riga.avere > 0) && (
                <tr className="riga-scheda">
                  <td colSpan={colonne}>
                    <MovimentoBene
                      riga={riga}
                      beni={(props.beni ?? []).filter((b) => b.conto === riga.conto && b.registrazioneId !== r.id)}
                      schedaVuota={nuovaScheda('', riga.conto!, trovaConto(riga.conto)?.nome ?? '', r.data)}
                      fondiIniziali={!!props.fondiIniziali}
                      prezzoProposto={r.iva?.registro === 'vendite' ? r.iva.imponibile : 0}
                      onChange={(campi) => setRiga(i, campi)}
                    />
                  </td>
                </tr>
              )}
              </Fragment>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={2}>
              <button className="piccolo" onClick={() => setR({ ...r, righe: [...r.righe, { conto: null, dare: 0, avere: 0 }] })}>+ riga</button>
            </td>
            <td className="num"><b>{euro(q.dare, true)}</b></td>
            <td className="num"><b>{euro(q.avere, true)}</b></td>
            <td colSpan={modo === 'auto' ? 3 : 2}>
              <span className={`semaforo ${q.quadra ? 'verde' : 'rosso'}`} />
              {q.quadra ? 'Quadra' : q.dare === 0 && q.avere === 0 ? 'Inserisci gli importi' : `Differenza ${euro(Math.abs(q.differenza), true)} in ${q.differenza > 0 ? 'avere' : 'dare'}`}
            </td>
          </tr>
        </tfoot>
      </table>

      <div className="tasti">
        <button className="tasto" onClick={conferma}>F10 Conferma</button>
        <button className="tasto secondario" onClick={props.onAnnulla}>F9 Abbandona</button>
        {props.onElimina && (
          <button className="tasto pericolo" onClick={props.onElimina}>Elimina registrazione</button>
        )}
      </div>
    </section>
  );
}

/**
 * On confirm: a line in dare on an asset account is either a new asset (it
 * always gets its card, with the proposed values if the student did not open
 * it) or an increase of an asset already recorded. A line in avere may record
 * a sale or a reduction of cost; otherwise it is another movement (e.g. a
 * direct write-down). Links left on lines that no longer need them are dropped.
 */
function sistemaCespite(x: Riga, r: Registrazione): Riga {
  const { cespite, dismissione, variazione, ...resto } = x;
  const out: Riga = { ...resto };
  if (!isContoCespite(x.conto)) return out;
  if (x.dare > 0) {
    if (variazione?.cespiteId) out.variazione = variazione;
    else out.cespite = cespite?.id ? cespite : { ...nuovaScheda('', x.conto, trovaConto(x.conto)?.nome ?? r.descrizione, r.data), ...cespite, id: nuovoId() };
  } else if (x.avere > 0) {
    if (dismissione?.cespiteId) out.dismissione = dismissione;
    else if (variazione?.cespiteId) out.variazione = variazione;
  }
  return out;
}

const nomeBene = (b: Bene) => `${b.scheda.descrizione || 'bene senza descrizione'} (${fData(b.dataAcquisto)}, ${euro(b.costo, true)})`;

/** Below a line on an asset account: what the line records for the asset register. */
function MovimentoBene(props: {
  riga: Riga;
  beni: Bene[];
  schedaVuota: SchedaCespite;
  fondiIniziali: boolean;
  prezzoProposto: number;
  onChange: (campi: Partial<Riga>) => void;
}) {
  const { riga, beni } = props;
  const conto = riga.conto!;
  if (riga.dare > 0) {
    const scelta = riga.variazione?.cespiteId ?? 'nuovo';
    return (
      <div className="scheda-bene">
        <label className="largo">
          Che cosa registri su questo conto?
          <select
            value={scelta}
            onChange={(e) => props.onChange(e.target.value === 'nuovo' ? { variazione: undefined } : { variazione: { cespiteId: e.target.value }, cespite: undefined })}
          >
            <option value="nuovo">Un bene nuovo: compilo la scheda del bene</option>
            {beni.map((b) => <option key={b.scheda.id} value={b.scheda.id}>Aumento del costo di: {nomeBene(b)}</option>)}
          </select>
        </label>
        {scelta === 'nuovo' && (
          <SchedaBene
            conto={conto}
            scheda={riga.cespite ?? props.schedaVuota}
            fondiIniziali={props.fondiIniziali}
            onChange={(s) => props.onChange({ cespite: s })}
          />
        )}
      </div>
    );
  }
  const d = riga.dismissione;
  const scelta = d ? `v:${d.cespiteId}` : riga.variazione ? `r:${riga.variazione.cespiteId}` : '';
  const scegli = (v: string) => {
    if (!v) props.onChange({ dismissione: undefined, variazione: undefined });
    else if (v.startsWith('v:')) props.onChange({ dismissione: { cespiteId: v.slice(2), prezzo: d?.prezzo ?? props.prezzoProposto }, variazione: undefined });
    else props.onChange({ variazione: { cespiteId: v.slice(2) }, dismissione: undefined });
  };
  return (
    <div className="scheda-bene">
      <label className="largo">
        Che cosa registri su questo conto?
        <select value={scelta} onChange={(e) => scegli(e.target.value)}>
          <option value="">{CATEGORIE[conto].inConto ? 'Quota di ammortamento in conto, o altro movimento' : 'Altro movimento'}</option>
          {beni.length > 0 && (
            <optgroup label="Vendita o eliminazione del bene">
              {beni.map((b) => <option key={b.scheda.id} value={`v:${b.scheda.id}`}>Vendita o eliminazione di: {nomeBene(b)}</option>)}
            </optgroup>
          )}
          {beni.length > 0 && (
            <optgroup label="Riduzione del costo (contributo, svalutazione)">
              {beni.map((b) => <option key={b.scheda.id} value={`r:${b.scheda.id}`}>Riduzione del costo di: {nomeBene(b)}</option>)}
            </optgroup>
          )}
        </select>
      </label>
      {d && (
        <label>
          Prezzo di vendita (senza IVA; 0 se eliminato)
          <CampoImporto value={d.prezzo} onChange={(c) => props.onChange({ dismissione: { ...d, prezzo: c } })} label="Prezzo di vendita" />
        </label>
      )}
    </div>
  );
}

export function SchedaBene(props: { conto: number; scheda: SchedaCespite; fondiIniziali: boolean; onChange: (s: SchedaCespite) => void }) {
  const s = props.scheda;
  const inConto = CATEGORIE[props.conto].inConto;
  const set = (campi: Partial<SchedaCespite>) => props.onChange({ ...s, id: s.id || nuovoId(), ...campi });
  return (
    <>
      <b>Scheda del bene</b>
      <label className="largo">
        Descrizione
        <input value={s.descrizione} onChange={(e) => set({ descrizione: e.target.value })} />
      </label>
      <label>
        Entrata in funzione
        <input type="date" value={s.entrataInFunzione} onChange={(e) => set({ entrataInFunzione: e.target.value })} />
      </label>
      <label>
        Aliquota %
        <CampoPercentuale value={s.aliquota} onChange={(n) => set({ aliquota: n })} label="Aliquota di ammortamento" />
      </label>
      <label>
        Primo anno
        <select value={s.primoAnno} onChange={(e) => set({ primoAnno: e.target.value as SchedaCespite['primoAnno'] })}>
          <option value="mesi">dodicesimi dal mese di entrata in funzione</option>
          <option value="meta">metà aliquota</option>
          <option value="giorni">giorni effettivi di utilizzo</option>
        </select>
      </label>
      {props.fondiIniziali && (
        <label>
          {inConto ? 'Ammortamenti già fatti (in conto)' : 'Fondo già accumulato'}
          <CampoImporto value={s.fondoIniziale} onChange={(c) => set({ fondoIniziale: c })} label="Ammortamenti già effettuati" />
        </label>
      )}
      {props.fondiIniziali && (
        <p className="aiuto">
          {inConto ? 'Gli ammortamenti già fatti sono quelli' : 'Il fondo già accumulato è quello'} alla data di questa registrazione:
          dall'anno della registrazione in poi le quote le calcola l'app. Per una riapertura dei conti usa il 1° gennaio dell'anno dell'esercizio.
        </p>
      )}
      <label className="spunta">
        <input type="checkbox" checked={s.integrale} onChange={(e) => set({ integrale: e.target.checked })} />
        Costo unitario fino a 516,46 €: ammortamento intero nell'anno
      </label>
      <p className="aiuto">
        La data di entrata in funzione è proposta uguale alla data di registrazione: correggila se il bene è entrato in funzione in un altro giorno.
        Puoi correggere la scheda anche dal registro dei beni ammortizzabili.
      </p>
      <p className="aiuto">{CATEGORIE[props.conto].nota}</p>
    </>
  );
}

const ALIQUOTE = [22, 10, 5, 4, 0];

/** Daily takings split by VAT rate: the student types gross amounts only. */
function Corrispettivi(props: { iva: DatiIva; onChange: (lordi: { lordo: number; aliquota: number }[]) => void }) {
  const dettaglio = props.iva.dettaglio ?? [{ aliquota: props.iva.aliquota, imponibile: props.iva.imponibile, imposta: props.iva.imposta }];
  const lordi = dettaglio.map((d) => ({ lordo: d.imponibile + d.imposta, aliquota: d.aliquota }));
  const cambia = (i: number, campi: Partial<{ lordo: number; aliquota: number }>) =>
    props.onChange(lordi.map((l, j) => (j === i ? { ...l, ...campi } : l)));
  const libera = ALIQUOTE.find((a) => !lordi.some((l) => l.aliquota === a)) ?? 0;
  return (
    <table className="griglia righe corrispettivi">
      <thead>
        <tr><th className="num">Incasso lordo</th><th>Alq. %</th><th className="num">Imponibile</th><th className="num">Imposta</th><th></th></tr>
      </thead>
      <tbody>
        {dettaglio.map((d, i) => (
          <tr key={i}>
            <td><CampoImporto value={lordi[i].lordo} onChange={(c) => cambia(i, { lordo: c })} label={`Lordo aliquota riga ${i + 1}`} /></td>
            <td>
              <select value={d.aliquota} onChange={(e) => cambia(i, { aliquota: Number(e.target.value) })}>
                {ALIQUOTE.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </td>
            <td className="num">{euro(d.imponibile, true)}</td>
            <td className="num">{euro(d.imposta, true)}</td>
            <td>{lordi.length > 1 && <button className="piccolo" title="Togli aliquota" onClick={() => props.onChange(lordi.filter((_, j) => j !== i))}>×</button>}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td colSpan={2}><button className="piccolo" onClick={() => props.onChange([...lordi, { lordo: 0, aliquota: libera }])}>+ aliquota</button></td>
          <td className="num"><b>{euro(props.iva.imponibile, true)}</b></td>
          <td className="num"><b>{euro(props.iva.imposta, true)}</b></td>
          <td className="num">Totale <b>{euro(props.iva.imponibile + props.iva.imposta, true)}</b></td>
        </tr>
      </tfoot>
    </table>
  );
}
