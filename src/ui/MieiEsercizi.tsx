import { useCallback, useEffect, useRef, useState } from 'react';
import { correggi, puntiTesto, type Blocco, type Risposta, type Risposte } from '../domain/esercizi';
import { dataOra } from '../domain/formato';
import { messaggioErrore, supabase } from '../lib/supabase';
import { Correzione, Svolgimento } from './Blocchi';
import { statoLavoro, type Lavoro } from './Esercizi';

interface Assegnato {
  id: string;
  scadenza: string | null;
  esercizi: { id: string; titolo: string; blocchi: Blocco[] } | null;
}

const modificabile = (a: Assegnato, l?: Lavoro) => {
  if (l && l.stato !== 'bozza') return false;
  const ora = new Date();
  return !a.scadenza || ora < new Date(a.scadenza) || (!!l?.riaperto_fino && ora < new Date(l.riaperto_fino));
};

/** Student area: exercises assigned to the class, to do and hand in. */
export function MieiEsercizi({ studenteId }: { studenteId: string }) {
  const [assegnati, setAssegnati] = useState<Assegnato[]>([]);
  const [lavori, setLavori] = useState<Lavoro[]>([]);
  const [aperto, setAperto] = useState<string | null>(null);
  const [errore, setErrore] = useState('');

  const carica = useCallback(async () => {
    const a = await supabase.from('assegnazioni').select('id,scadenza,esercizi(id,titolo,blocchi)').order('scadenza', { ascending: true, nullsFirst: false });
    if (a.error) return setErrore(messaggioErrore(a.error));
    setAssegnati((a.data as unknown as Assegnato[]).filter((x) => x.esercizi));
    const l = await supabase.from('lavori').select('*').eq('studente_id', studenteId).not('assegnazione_id', 'is', null);
    if (l.error) return setErrore(messaggioErrore(l.error));
    setLavori(l.data as Lavoro[]);
  }, [studenteId]);
  useEffect(() => { carica(); }, [carica]);

  const sel = assegnati.find((a) => a.id === aperto);
  if (sel) {
    return <Esercizio key={sel.id} studenteId={studenteId} assegnato={sel} lavoro={lavori.find((l) => l.assegnazione_id === sel.id)} onChiudi={() => { setAperto(null); carica(); }} />;
  }
  return (
    <section>
      <h1>I miei esercizi</h1>
      <p className="aiuto">Gli esercizi che il docente ha assegnato alla tua classe. Il lavoro si salva da solo; quando hai finito premi "Consegna".</p>
      {errore && <p className="errore" role="alert">{errore}</p>}
      {assegnati.length === 0 ? <p className="vuoto">Nessun esercizio assegnato per ora.</p> : (
        <table className="griglia">
          <thead><tr><th>Esercizio</th><th>Scadenza</th><th>Stato</th><th>Giudizio</th></tr></thead>
          <tbody>
            {assegnati.map((a) => {
              const l = lavori.find((x) => x.assegnazione_id === a.id);
              return (
                <tr key={a.id} className="cliccabile" onClick={() => setAperto(a.id)}>
                  <td>{a.esercizi!.titolo}</td>
                  <td>{a.scadenza ? dataOra(a.scadenza) : 'nessuna'}</td>
                  <td>{statoLavoro(l, a.scadenza)}</td>
                  <td>{l?.stato === 'corretto' ? l.voto : ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

type Salvataggio = '' | 'salvataggio' | 'salvato' | 'errore';

function Esercizio(props: { studenteId: string; assegnato: Assegnato; lavoro?: Lavoro; onChiudi: () => void }) {
  const es = props.assegnato.esercizi!;
  const [lavoro, setLavoro] = useState<Lavoro | undefined>(props.lavoro);
  const [risposte, setRisposte] = useState<Risposte>(props.lavoro?.risposte ?? {});
  const [salv, setSalv] = useState<Salvataggio>('');
  const [conferma, setConferma] = useState(false);
  const [soluzione, setSoluzione] = useState<Risposte | null>(null);
  const [errore, setErrore] = useState('');
  const sporco = useRef(false);
  const idLavoro = useRef<string | null>(props.lavoro?.id ?? null);
  const aperto = modificabile(props.assegnato, lavoro);

  const scrivi = useCallback(async (r: Risposte, stato: 'bozza' | 'consegnato') => {
    const id = idLavoro.current;
    const res = id
      ? await supabase.from('lavori').update({ risposte: r, stato }).eq('id', id).select('*').single()
      : await supabase.from('lavori').insert({ studente_id: props.studenteId, assegnazione_id: props.assegnato.id, risposte: r, stato }).select('*').single();
    if (res.error) throw res.error;
    idLavoro.current = res.data.id as string;
    return res.data as Lavoro;
  }, [props.studenteId, props.assegnato.id]);

  // Autosave a moment after each change.
  useEffect(() => {
    if (!sporco.current || !aperto) return;
    setSalv('salvataggio');
    const t = setTimeout(async () => {
      sporco.current = false;
      try {
        setLavoro(await scrivi(risposte, 'bozza'));
        setSalv(sporco.current ? 'salvataggio' : 'salvato');
      } catch (e) {
        setSalv('errore');
        setErrore(messaggioErrore(e));
      }
    }, 800);
    return () => clearTimeout(t);
  }, [risposte, aperto, scrivi]);

  // Once closed, the solution becomes readable.
  useEffect(() => {
    if (aperto) return;
    supabase.from('soluzioni').select('risposte').eq('esercizio_id', es.id).maybeSingle()
      .then(({ data, error }) => (error ? setErrore(messaggioErrore(error)) : setSoluzione((data?.risposte as Risposte) ?? null)));
  }, [aperto, es.id]);

  const cambia = (id: string, r: Risposta) => {
    sporco.current = true;
    setRisposte((x) => ({ ...x, [id]: r }));
  };

  const consegna = async () => {
    setErrore('');
    try {
      sporco.current = false;
      setLavoro(await scrivi(risposte, 'consegnato'));
      setConferma(false);
    } catch (e) {
      setErrore(messaggioErrore(e));
    }
  };

  const esito = soluzione ? correggi(es.blocchi, soluzione, risposte) : null;
  return (
    <section>
      <div className="intestazione-stampa">
        <h1>{es.titolo}</h1>
        <button className="piccolo non-stampare" onClick={props.onChiudi}>← I miei esercizi</button>
        <p className="aiuto">
          Scadenza: {props.assegnato.scadenza ? dataOra(props.assegnato.scadenza) : 'nessuna'}
          {lavoro?.riaperto_fino && aperto ? ` · Riaperto dal docente fino al ${dataOra(lavoro.riaperto_fino)}` : ''}
          {aperto && salv === 'salvataggio' && ' · Salvataggio…'}
          {aperto && salv === 'salvato' && ' · Salvato'}
        </p>
      </div>
      {errore && <p className="errore" role="alert">{errore}</p>}

      {aperto ? (
        <>
          <Svolgimento blocchi={es.blocchi} risposte={risposte} onChange={cambia} />
          <div className="tasti">
            {conferma ? (
              <>
                <span className="allinea">Dopo la consegna non potrai più modificare il lavoro. Confermi?</span>
                <button className="tasto secondario" onClick={() => setConferma(false)}>Annulla</button>
                <button className="tasto" onClick={consegna}>Sì, consegna</button>
              </>
            ) : (
              <button className="tasto" onClick={() => setConferma(true)}>Consegna</button>
            )}
          </div>
        </>
      ) : (
        <>
          {lavoro?.stato === 'corretto' && (
            <div className="giudizio-studente">
              <b>Giudizio del docente: {lavoro.voto}</b>
              {lavoro.commento && <p>{lavoro.commento}</p>}
            </div>
          )}
          {!lavoro && <p className="vuoto">Il tempo è scaduto e non hai svolto questo esercizio.</p>}
          {lavoro && esito && soluzione && (
            <>
              <p className="punteggio">Correzione automatica: <b>{puntiTesto(esito)}</b> {lavoro.stato !== 'corretto' && <span className="tenue">· il giudizio finale lo dà il docente</span>}</p>
              <p className="aiuto legenda"><span className="giusto">verde</span> corretto · <span className="quasi">giallo</span> conto vicino a quello giusto (mezzo punto) · <span className="sbagliato">rosso</span> da rivedere</p>
              <Correzione blocchi={es.blocchi} soluzione={soluzione} risposte={risposte} esito={esito} />
            </>
          )}
        </>
      )}
    </section>
  );
}
