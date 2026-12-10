import { useState } from 'react';
import { trovaConto } from '../domain/conti';
import { dataDaTesto, NATURE, type Blocco, type EsitoBlocco, type EsitoRegistrazione } from '../domain/esercizi';
import { data as fData, euro } from '../domain/formato';
import { quadratura } from '../domain/stampe';
import type { Registrazione } from '../domain/types';
import { Maschera, type ModoNatura } from './PrimaNota';
import { BilancioVerifica, LibroGiornale, Liquidazione, Mastrini, RegistroCespiti, RegistroCorrispettivi, RegistroIva, type ModificaSchede } from './Stampe';
import { aggiornaScheda, beniDa } from '../domain/cespiti';
import { nuovoId } from './store';

type BloccoPN = Extract<Blocco, { tipo: 'primanota' }>;

const SCHEDE = [
  { id: 'operazioni', nome: 'Operazioni da registrare' },
  { id: 'giornale', nome: 'Libro giornale' },
  { id: 'mastrini', nome: 'Mastrini' },
  { id: 'bilancio', nome: 'Bilancio di verifica' },
  { id: 'cespiti', nome: 'Beni ammortizzabili' },
  { id: 'acquisti', nome: 'IVA acquisti' },
  { id: 'vendite', nome: 'IVA vendite' },
  { id: 'corrispettivi', nome: 'Corrispettivi' },
  { id: 'liquidazione', nome: 'Liquidazione IVA' },
] as const;
type Scheda = (typeof SCHEDE)[number]['id'];

/** Prints of the exercise: the opening entries plus the given ones. */
export function StampeEsercizio({ scheda, regs, teorica, modifica }: { scheda: Exclude<Scheda, 'operazioni'>; regs: Registrazione[]; teorica: boolean; modifica?: ModificaSchede }) {
  return (
    <div className="stampe-esercizio">
      {scheda === 'giornale' && <LibroGiornale regs={regs} />}
      {scheda === 'mastrini' && <Mastrini regs={regs} />}
      {scheda === 'bilancio' && <BilancioVerifica regs={regs} />}
      {scheda === 'cespiti' && <RegistroCespiti regs={regs} teorica={teorica} modifica={modifica} />}
      {scheda === 'acquisti' && <RegistroIva regs={regs} registro="acquisti" />}
      {scheda === 'vendite' && <RegistroIva regs={regs} registro="vendite" />}
      {scheda === 'corrispettivi' && <RegistroCorrispettivi regs={regs} />}
      {scheda === 'liquidazione' && <Liquidazione regs={regs} />}
    </div>
  );
}

function Schede({ attiva, onScegli }: { attiva: Scheda; onScegli: (s: Scheda) => void }) {
  return (
    <div className="schede-esercizio non-stampare">
      {SCHEDE.map((s) => (
        <button key={s.id} className={attiva === s.id ? 'attiva' : ''} onClick={() => onScegli(s.id)}>{s.nome}</button>
      ))}
    </div>
  );
}

const ordina = (rs: Registrazione[]) => [...rs].sort((a, b) => a.data.localeCompare(b.data) || a.numero - b.numero);

/**
 * Full-ledger work area: the operations of the text, each with the entries
 * that record it, plus the usual prints. Used by the student to work and by
 * the teacher to write the solution.
 */
export function PannelloPrimaNota(props: {
  blocco: BloccoPN;
  registrazioni: Registrazione[];
  onChange: (r: Registrazione[]) => void;
  natura: Exclude<ModoNatura, 'auto'>;
}) {
  const { blocco, registrazioni } = props;
  const [scheda, setScheda] = useState<Scheda>('operazioni');
  const [inModifica, setInModifica] = useState<Registrazione | null>(null);
  const tutte = [...blocco.iniziali, ...registrazioni];

  const nuova = (operazione: string) => {
    const numero = tutte.reduce((m, r) => Math.max(m, r.numero), 0) + 1;
    const precedenti = ordina(registrazioni);
    const ultima = precedenti.length ? precedenti[precedenti.length - 1].data : blocco.iniziali[0]?.data ?? new Date().toISOString().slice(0, 10);
    // The date written at the start of the operation text, if any.
    const testo = blocco.operazioni.find((o) => o.id === operazione)?.testo ?? '';
    const data = dataDaTesto(testo, Number(ultima.slice(0, 4))) ?? ultima;
    setInModifica({ id: nuovoId(), numero, data, causale: '', descrizione: '', righe: [], operazione });
  };

  if (inModifica) {
    const op = blocco.operazioni.find((o) => o.id === inModifica.operazione);
    return (
      <div className="pannello-pn">
        <Maschera
          iniziale={inModifica}
          natura={props.natura}
          beni={beniDa(tutte)}
          intestazione={op && <p className="operazione-testo"><b>Operazione {blocco.operazioni.indexOf(op) + 1}.</b> {op.testo}</p>}
          onAnnulla={() => setInModifica(null)}
          onConferma={(r) => {
            props.onChange(registrazioni.some((x) => x.id === r.id) ? registrazioni.map((x) => (x.id === r.id ? r : x)) : [...registrazioni, r]);
            setInModifica(null);
          }}
          onElimina={registrazioni.some((x) => x.id === inModifica.id) ? () => { props.onChange(registrazioni.filter((x) => x.id !== inModifica.id)); setInModifica(null); } : undefined}
        />
      </div>
    );
  }

  return (
    <div className="pannello-pn">
      <Schede attiva={scheda} onScegli={setScheda} />
      {scheda !== 'operazioni' ? (
        <StampeEsercizio
          scheda={scheda}
          regs={tutte}
          teorica={props.natura === 'docente'}
          modifica={{
            onSalva: (s) => props.onChange(aggiornaScheda(registrazioni, s)),
            puo: (b) => registrazioni.some((r) => r.id === b.registrazioneId),
            fondiIniziali: false,
          }}
        />
      ) : (
        <>
          {blocco.iniziali.length > 0 && (
            <p className="aiuto">La situazione iniziale è già registrata ({blocco.iniziali.length} {blocco.iniziali.length === 1 ? 'registrazione' : 'registrazioni'}): la trovi nel libro giornale e nei mastrini.</p>
          )}
          {blocco.operazioni.length === 0 ? <p className="vuoto">Nessuna operazione.</p> : (
            <table className="griglia operazioni">
              <thead><tr><th>N.</th><th>Operazione</th><th>Registrazioni</th><th /></tr></thead>
              <tbody>
                {blocco.operazioni.map((op, i) => {
                  const sue = ordina(registrazioni.filter((r) => r.operazione === op.id));
                  return (
                    <tr key={op.id}>
                      <td>{i + 1}</td>
                      <td className="testo-operazione">{op.testo}</td>
                      <td>
                        {sue.length === 0 && <span className="tenue">da registrare</span>}
                        {sue.map((r) => {
                          const q = quadratura(r.righe);
                          return (
                            <button key={r.id} className="link registrazione" onClick={() => setInModifica(r)}>
                              n. {r.numero} del {fData(r.data)} {q.quadra ? '' : <span className="ko">(non quadra)</span>}
                            </button>
                          );
                        })}
                      </td>
                      <td><button className="piccolo" onClick={() => nuova(op.id)}>{sue.length ? '+ altra' : 'Registra'}</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </>
      )}
    </div>
  );
}

/** Teacher: the opening entries the student finds already recorded. */
export function SituazioneIniziale({ registrazioni, onChange }: { registrazioni: Registrazione[]; onChange: (r: Registrazione[]) => void }) {
  const [inModifica, setInModifica] = useState<Registrazione | null>(null);
  if (inModifica) {
    return (
      <Maschera
        iniziale={inModifica}
        beni={beniDa(registrazioni)}
        fondiIniziali
        onAnnulla={() => setInModifica(null)}
        onConferma={(r) => {
          onChange(registrazioni.some((x) => x.id === r.id) ? registrazioni.map((x) => (x.id === r.id ? r : x)) : [...registrazioni, r]);
          setInModifica(null);
        }}
        onElimina={registrazioni.some((x) => x.id === inModifica.id) ? () => { onChange(registrazioni.filter((x) => x.id !== inModifica.id)); setInModifica(null); } : undefined}
      />
    );
  }
  return (
    <div>
      {registrazioni.length === 0 ? <p className="tenue piccolo-testo">Nessuna: lo studente parte da zero.</p> : (
        <table className="griglia stretta">
          <tbody>
            {ordina(registrazioni).map((r) => (
              <tr key={r.id} className="cliccabile" onClick={() => setInModifica(r)}>
                <td>n. {r.numero}</td><td>{fData(r.data)}</td><td>{r.descrizione}</td><td className="num">{euro(quadratura(r.righe).dare)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <button className="piccolo" onClick={() => setInModifica({ id: nuovoId(), numero: registrazioni.reduce((m, r) => Math.max(m, r.numero), 0) + 1, data: new Date().toISOString().slice(0, 10), causale: 'GEN', descrizione: 'Riapertura dei conti', righe: [] })}>
        + Registrazione iniziale
      </button>
    </div>
  );
}

const ETICHETTA: Record<EsitoBlocco['stato'], string> = { giusto: 'Corretta', quasi: 'Quasi corretta', errato: 'Da rivedere', vuoto: 'Non registrata' };
const nomeConto = (c: number | null) => (c == null ? '' : `${c} - ${trovaConto(c)?.nome ?? '?'}`);
const nomeNatura = (n: string | undefined) => NATURE.find((x) => x.valore === n)?.nome ?? '';

function TabellaRegistrazione({ e }: { e: EsitoRegistrazione }) {
  const titolo = e.studente
    ? `Tua registrazione n. ${e.studente.numero} del ${fData(e.studente.data)}`
    : 'Registrazione mancante';
  return (
    <div className="esito-registrazione">
      <p className={e.studente ? 'tenue' : 'ko'}>
        {titolo}
        {e.studente && e.soluzione && e.esito.data === false && <span className="ko"> · data corretta: {fData(e.soluzione.data)}</span>}
        {!e.soluzione && <span className="ko"> · registrazione in più: non andava fatta</span>}
      </p>
      {e.esito.righe && e.esito.righe.length > 0 && (
        <table className="griglia esito">
          <thead><tr><th>Natura</th><th>Conto</th><th className="num">Dare</th><th className="num">Avere</th><th>Soluzione</th></tr></thead>
          <tbody>
            {e.esito.righe.map((r, i) => {
              const s = r.studente;
              const sol = r.soluzione;
              const testoSol = sol ? `${nomeNatura(sol.natura)} · ${nomeConto(sol.conto)} · ${sol.dare ? 'Dare' : 'Avere'} ${euro(sol.dare || sol.avere)}` : 'Riga in più: non va registrata';
              if (!s) return <tr key={i} className="mancante"><td colSpan={4}>Riga mancante</td><td className="soluzione">{testoSol}</td></tr>;
              const cls = (ok: boolean) => (ok ? 'giusto' : 'sbagliato');
              return (
                <tr key={i}>
                  <td className={cls(!!sol && r.natura)}>{nomeNatura(s.natura) || '—'}</td>
                  <td className={sol ? (r.conto === 'ok' ? 'giusto' : r.conto === 'adiacente' ? 'quasi' : 'sbagliato') : 'sbagliato'}>{nomeConto(s.conto) || '—'}</td>
                  <td className={`num ${s.dare ? cls(!!sol && r.sezione && r.importo) : ''}`}>{euro(s.dare)}</td>
                  <td className={`num ${s.avere ? cls(!!sol && r.sezione && r.importo) : ''}`}>{euro(s.avere)}</td>
                  <td className="soluzione">{testoSol}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {!e.soluzione && e.studente && (
        <table className="griglia esito">
          <tbody>
            {e.studente.righe.map((r, i) => (
              <tr key={i}><td className="sbagliato">{nomeNatura(r.natura) || '—'}</td><td className="sbagliato">{nomeConto(r.conto)}</td><td className="num">{euro(r.dare)}</td><td className="num">{euro(r.avere)}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** Hand-in view of a full ledger: operation by operation, then the prints. */
export function CorrezionePrimaNota({ blocco, registrazioni, esito }: { blocco: BloccoPN; registrazioni: Registrazione[]; esito?: EsitoBlocco }) {
  const [scheda, setScheda] = useState<Scheda>('operazioni');
  return (
    <div className="pannello-pn">
      <Schede attiva={scheda} onScegli={setScheda} />
      {scheda !== 'operazioni' ? <StampeEsercizio scheda={scheda} regs={[...blocco.iniziali, ...registrazioni]} teorica /> : (
        <div className="operazioni-esito">
          {blocco.operazioni.map((op, i) => {
            const e = esito?.operazioni?.[op.id];
            return (
              <div key={op.id} className="operazione-esito">
                <p>
                  <b>Operazione {i + 1}.</b> {op.testo}
                  {e && <span className={`bollino b-${e.stato}`}>{ETICHETTA[e.stato]}</span>}
                </p>
                {e?.registrazioni.map((r, k) => <TabellaRegistrazione key={k} e={r} />)}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
