import { useCallback, useEffect, useState } from 'react';
import {
  casoVuoto, correggi, GIUDIZI, isCaso, isPrimaNota, leggiFileEsercizio, nuovoIdBlocco, puntiTesto,
  type Blocco, type FileEsercizio, type Risposte, type RispostaCaso, type TipoBlocco,
} from '../domain/esercizi';
import { daCampoDataOra, dataOra, perCampoDataOra } from '../domain/formato';
import { messaggioErrore, supabase } from '../lib/supabase';
import { Correzione, GrigliaCaso, numerazione } from './Blocchi';
import { PannelloPrimaNota, SituazioneIniziale } from './PrimaNotaEsercizio';

interface RigaEsercizio { id: string; titolo: string; aggiornato_il: string }
interface Classe { id: string; nome: string }
interface Assegnazione { id: string; classe_id: string; scadenza: string | null }
export interface Lavoro {
  id: string;
  studente_id: string;
  assegnazione_id: string;
  stato: 'bozza' | 'consegnato' | 'corretto';
  risposte: Risposte;
  voto: string | null;
  commento: string | null;
  consegnato_il: string | null;
  riaperto_fino: string | null;
  aggiornato_il: string;
}

type Vista = { tipo: 'elenco' } | { tipo: 'modifica'; id: string | null; bozza?: FileEsercizio } | { tipo: 'consegne'; esercizioId: string; assegnazione: Assegnazione };

/** Teacher area: write exercises, assign them with a deadline, read hand-ins. */
export function Esercizi({ docenteId }: { docenteId: string }) {
  const [vista, setVista] = useState<Vista>({ tipo: 'elenco' });
  if (vista.tipo === 'modifica') {
    return <Editor key={vista.id ?? 'nuovo'} docenteId={docenteId} id={vista.id} bozza={vista.bozza} onChiudi={() => setVista({ tipo: 'elenco' })} onConsegne={(esercizioId, assegnazione) => setVista({ tipo: 'consegne', esercizioId, assegnazione })} onSalvato={(id) => setVista({ tipo: 'modifica', id })} />;
  }
  if (vista.tipo === 'consegne') {
    return <Consegne esercizioId={vista.esercizioId} assegnazione={vista.assegnazione} onChiudi={() => setVista({ tipo: 'modifica', id: vista.esercizioId })} />;
  }
  return <Elenco onApri={(id) => setVista({ tipo: 'modifica', id })} onNuovo={(bozza) => setVista({ tipo: 'modifica', id: null, bozza })} />;
}

function Elenco({ onApri, onNuovo }: { onApri: (id: string) => void; onNuovo: (b?: FileEsercizio) => void }) {
  const [righe, setRighe] = useState<RigaEsercizio[]>([]);
  const [errore, setErrore] = useState('');
  useEffect(() => {
    supabase.from('esercizi').select('id,titolo,aggiornato_il').order('aggiornato_il', { ascending: false })
      .then(({ data, error }) => (error ? setErrore(messaggioErrore(error)) : setRighe(data as RigaEsercizio[])));
  }, []);
  const importa = async (f: File | undefined) => {
    if (!f) return;
    try {
      onNuovo(leggiFileEsercizio(await f.text()));
    } catch (e) {
      setErrore(messaggioErrore(e));
    }
  };
  return (
    <section>
      <h1>Esercizi</h1>
      <p className="aiuto">Scrivi un esercizio con testo, domande e casi da registrare, inserisci la soluzione e assegnalo a una classe con una scadenza.</p>
      <div className="tasti sinistra">
        <button className="tasto" onClick={() => onNuovo()}>Nuovo esercizio</button>
        <label className="tasto secondario carica">
          Importa da file
          <input type="file" accept=".json,application/json" onChange={(e) => importa(e.target.files?.[0])} hidden />
        </label>
      </div>
      {errore && <p className="errore" role="alert">{errore}</p>}
      {righe.length === 0 ? <p className="vuoto">Nessun esercizio ancora.</p> : (
        <table className="griglia">
          <thead><tr><th>Titolo</th><th>Ultima modifica</th></tr></thead>
          <tbody>
            {righe.map((r) => (
              <tr key={r.id} className="cliccabile" onClick={() => onApri(r.id)}>
                <td>{r.titolo}</td><td>{dataOra(r.aggiornato_il)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

const NOMI_TIPO: Record<TipoBlocco, string> = { testo: 'Testo', scelta: 'Domanda a risposta multipla', caso: 'Caso da registrare', primanota: 'Prima nota completa' };

function bloccoNuovo(tipo: TipoBlocco): Blocco {
  const id = nuovoIdBlocco();
  if (tipo === 'testo') return { id, tipo, testo: '' };
  if (tipo === 'scelta') return { id, tipo, domanda: '', opzioni: ['', '', '', ''] };
  if (tipo === 'primanota') return { id, tipo, testo: '', operazioni: [{ id: nuovoIdBlocco(), testo: '' }], iniziali: [] };
  return { id, tipo: 'caso', titolo: '', testo: '', righe: 2 };
}

function Editor(props: {
  docenteId: string;
  id: string | null;
  bozza?: FileEsercizio;
  onChiudi: () => void;
  onSalvato: (id: string) => void;
  onConsegne: (esercizioId: string, a: Assegnazione) => void;
}) {
  const [titolo, setTitolo] = useState(props.bozza?.titolo ?? '');
  const [blocchi, setBlocchi] = useState<Blocco[]>(props.bozza?.blocchi ?? []);
  const [soluzione, setSoluzione] = useState<Risposte>(props.bozza?.soluzione ?? {});
  const [modificato, setModificato] = useState(!!props.bozza);
  const [errore, setErrore] = useState('');
  const [avviso, setAvviso] = useState(props.bozza ? 'Esercizio importato: controllalo e premi "Salva".' : '');

  useEffect(() => {
    if (!props.id) return;
    (async () => {
      const e = await supabase.from('esercizi').select('titolo,blocchi').eq('id', props.id).single();
      if (e.error) return setErrore(messaggioErrore(e.error));
      setTitolo(e.data.titolo);
      setBlocchi((e.data.blocchi as Blocco[]) ?? []);
      const s = await supabase.from('soluzioni').select('risposte').eq('esercizio_id', props.id).maybeSingle();
      if (s.error) return setErrore(messaggioErrore(s.error));
      setSoluzione((s.data?.risposte as Risposte) ?? {});
    })();
  }, [props.id]);

  const cambia = (f: () => void) => {
    f();
    setModificato(true);
    setAvviso('');
  };
  const aggiornaBlocco = (i: number, b: Blocco) => cambia(() => setBlocchi((bs) => bs.map((x, j) => (j === i ? b : x))));
  const sposta = (i: number, d: number) => cambia(() => setBlocchi((bs) => {
    const n = [...bs];
    const j = i + d;
    if (j < 0 || j >= n.length) return bs;
    [n[i], n[j]] = [n[j], n[i]];
    return n;
  }));
  const togli = (i: number) => cambia(() => setBlocchi((bs) => bs.filter((_, j) => j !== i)));
  const aggiungi = (t: TipoBlocco) => cambia(() => setBlocchi((bs) => [...bs, bloccoNuovo(t)]));
  const cambiaSoluzione = (id: string, v: Risposte[string]) => cambia(() => setSoluzione((s) => ({ ...s, [id]: v })));

  const salva = async () => {
    setErrore('');
    const t = titolo.trim() || 'Esercizio senza titolo';
    const ids = new Set(blocchi.map((b) => b.id));
    const sol = Object.fromEntries(Object.entries(soluzione).filter(([k]) => ids.has(k)));
    let id = props.id;
    if (id) {
      const r = await supabase.from('esercizi').update({ titolo: t, blocchi, aggiornato_il: new Date().toISOString() }).eq('id', id);
      if (r.error) return setErrore(messaggioErrore(r.error));
    } else {
      const r = await supabase.from('esercizi').insert({ docente_id: props.docenteId, titolo: t, blocchi }).select('id').single();
      if (r.error) return setErrore(messaggioErrore(r.error));
      id = r.data.id as string;
    }
    const s = await supabase.from('soluzioni').upsert({ esercizio_id: id, risposte: sol, aggiornata_il: new Date().toISOString() });
    if (s.error) return setErrore(messaggioErrore(s.error));
    setModificato(false);
    setAvviso('Salvato.');
    if (!props.id) props.onSalvato(id);
  };

  const esporta = () => {
    const f: FileEsercizio = { formato: 'contabilita-didattica/esercizio@1', titolo, blocchi, soluzione };
    const url = URL.createObjectURL(new Blob([JSON.stringify(f, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(titolo || 'esercizio').replace(/[^\w\- ]+/g, '').trim() || 'esercizio'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const elimina = async () => {
    if (!props.id) return props.onChiudi();
    const r = await supabase.from('esercizi').delete().eq('id', props.id);
    if (r.error) return setErrore(messaggioErrore(r.error));
    props.onChiudi();
  };

  const num = numerazione(blocchi);
  return (
    <section>
      <div className="intestazione-stampa">
        <h1>{props.id ? 'Modifica esercizio' : 'Nuovo esercizio'}</h1>
        <button className="piccolo" onClick={props.onChiudi}>← Torna all'elenco</button>
      </div>
      <fieldset className="testata">
        <label className="largo">Titolo <input value={titolo} onChange={(e) => cambia(() => setTitolo(e.target.value))} placeholder="es. G7 Assestamenti e fiscalità" /></label>
      </fieldset>
      <p className="aiuto">Sotto ogni domanda e ogni caso inserisci la soluzione: gli studenti la vedranno solo dopo la consegna. Nei casi la natura si compila da sola dal conto, ma puoi cambiarla.</p>

      {blocchi.map((b, i) => (
        <div key={b.id} className="blocco modifica">
          <div className="blocco-testa">
            <b>{num[b.id] ?? NOMI_TIPO[b.tipo]}</b>
            {b.tipo !== 'testo' && <span className="tenue">{NOMI_TIPO[b.tipo]}</span>}
            <span className="spazio" />
            <button className="piccolo" onClick={() => sposta(i, -1)} disabled={i === 0} aria-label="Sposta su">↑</button>
            <button className="piccolo" onClick={() => sposta(i, 1)} disabled={i === blocchi.length - 1} aria-label="Sposta giù">↓</button>
            <button className="piccolo" onClick={() => togli(i)}>Togli</button>
          </div>
          {b.tipo === 'testo' && (
            <textarea rows={4} value={b.testo} onChange={(e) => aggiornaBlocco(i, { ...b, testo: e.target.value })} placeholder="Istruzioni, titolo di una parte, legenda… (una riga vuota separa i paragrafi)" />
          )}
          {b.tipo === 'scelta' && (
            <>
              <textarea rows={2} value={b.domanda} onChange={(e) => aggiornaBlocco(i, { ...b, domanda: e.target.value })} placeholder="Testo della domanda" />
              {b.opzioni.map((o, k) => (
                <div key={k} className="opzione-modifica">
                  <label title="Risposta corretta">
                    <input type="radio" name={`sol-${b.id}`} checked={soluzione[b.id] === k} onChange={() => cambiaSoluzione(b.id, k)} />
                    {'ABCDEFGHIJ'[k]})
                  </label>
                  <input value={o} onChange={(e) => aggiornaBlocco(i, { ...b, opzioni: b.opzioni.map((x, j) => (j === k ? e.target.value : x)) })} placeholder={`Risposta ${'ABCDEFGHIJ'[k]}`} />
                  {b.opzioni.length > 2 && <button className="piccolo" onClick={() => aggiornaBlocco(i, { ...b, opzioni: b.opzioni.filter((_, j) => j !== k) })} aria-label="Togli risposta">×</button>}
                </div>
              ))}
              <div className="riga-azioni">
                {b.opzioni.length < 10 && <button className="piccolo" onClick={() => aggiornaBlocco(i, { ...b, opzioni: [...b.opzioni, ''] })}>+ risposta</button>}
                <span className={typeof soluzione[b.id] === 'number' ? 'ok' : 'ko'}>{typeof soluzione[b.id] === 'number' ? 'Risposta corretta indicata' : 'Seleziona il pallino della risposta corretta'}</span>
              </div>
            </>
          )}
          {b.tipo === 'caso' && (
            <>
              <input className="titolo-caso" value={b.titolo} onChange={(e) => aggiornaBlocco(i, { ...b, titolo: e.target.value })} placeholder="Titolo del caso (es. Ratei passivi)" />
              <textarea rows={3} value={b.testo} onChange={(e) => aggiornaBlocco(i, { ...b, testo: e.target.value })} placeholder="Testo dell'operazione" />
              <label className="tenue piccolo-testo">Righe vuote proposte allo studente{' '}
                <input type="number" min={1} max={12} value={b.righe} onChange={(e) => aggiornaBlocco(i, { ...b, righe: Math.max(1, Math.min(12, Number(e.target.value) || 1)) })} className="numero" />
              </label>
              <div className="soluzione-box">
                <b>Soluzione</b>
                <GrigliaCaso suggerisciNatura valore={isCaso(soluzione[b.id]) ? (soluzione[b.id] as RispostaCaso) : casoVuoto(b.righe)} onChange={(v) => cambiaSoluzione(b.id, v)} />
              </div>
            </>
          )}
          {b.tipo === 'primanota' && (
            <>
              <textarea rows={3} value={b.testo} onChange={(e) => aggiornaBlocco(i, { ...b, testo: e.target.value })} placeholder="Introduzione: azienda, periodo, istruzioni…" />
              <b>Operazioni da registrare</b>
              {b.operazioni.map((op, k) => (
                <div key={op.id} className="opzione-modifica">
                  <span className="tenue">{k + 1}.</span>
                  <textarea rows={2} value={op.testo} onChange={(e) => aggiornaBlocco(i, { ...b, operazioni: b.operazioni.map((x) => (x.id === op.id ? { ...x, testo: e.target.value } : x)) })} placeholder="es. 03/01 Acquistate merci da Rossi Spa, fattura n. 15, imponibile 1.000,00 + IVA 22%" />
                  {b.operazioni.length > 1 && <button className="piccolo" onClick={() => aggiornaBlocco(i, { ...b, operazioni: b.operazioni.filter((x) => x.id !== op.id) })} aria-label="Togli operazione">×</button>}
                </div>
              ))}
              <div className="riga-azioni">
                <button className="piccolo" onClick={() => aggiornaBlocco(i, { ...b, operazioni: [...b.operazioni, { id: nuovoIdBlocco(), testo: '' }] })}>+ operazione</button>
              </div>
              <details className="soluzione-box" open={b.iniziali.length > 0}>
                <summary><b>Situazione iniziale</b> <span className="tenue">(facoltativa: lo studente la trova già registrata)</span></summary>
                <SituazioneIniziale registrazioni={b.iniziali} onChange={(iniziali) => aggiornaBlocco(i, { ...b, iniziali })} />
              </details>
              <div className="soluzione-box">
                <b>Soluzione</b>
                <span className="tenue piccolo-testo">Premi "Registra" accanto a ogni operazione e inserisci le scritture corrette. La natura si compila da sola dal conto, ma puoi cambiarla.</span>
                <PannelloPrimaNota
                  blocco={b}
                  natura="docente"
                  registrazioni={isPrimaNota(soluzione[b.id]) ? (soluzione[b.id] as { registrazioni: never[] }).registrazioni : []}
                  onChange={(registrazioni) => cambiaSoluzione(b.id, { registrazioni })}
                />
              </div>
            </>
          )}
        </div>
      ))}

      <div className="tasti sinistra">
        <button className="piccolo grande" onClick={() => aggiungi('testo')}>+ Testo</button>
        <button className="piccolo grande" onClick={() => aggiungi('scelta')}>+ Domanda a risposta multipla</button>
        <button className="piccolo grande" onClick={() => aggiungi('caso')}>+ Caso da registrare</button>
        <button className="piccolo grande" onClick={() => aggiungi('primanota')}>+ Prima nota completa</button>
      </div>

      {errore && <p className="errore" role="alert">{errore}</p>}
      <div className="tasti">
        {avviso && <span className="ok allinea">{avviso}</span>}
        <button className="tasto pericolo" onClick={() => { if (confirm('Eliminare questo esercizio e tutte le consegne degli studenti?')) elimina(); }}>Elimina</button>
        <button className="tasto secondario" onClick={esporta}>Esporta su file</button>
        <button className="tasto" onClick={salva} disabled={!modificato}>Salva</button>
      </div>

      {props.id && <Assegna esercizioId={props.id} onConsegne={(a) => props.onConsegne(props.id!, a)} />}
    </section>
  );
}

function Assegna({ esercizioId, onConsegne }: { esercizioId: string; onConsegne: (a: Assegnazione) => void }) {
  const [classi, setClassi] = useState<Classe[]>([]);
  const [assegnazioni, setAssegnazioni] = useState<Assegnazione[]>([]);
  const [classe, setClasse] = useState('');
  const [scadenza, setScadenza] = useState('');
  const [errore, setErrore] = useState('');

  const carica = useCallback(async () => {
    const c = await supabase.from('classi').select('id,nome').order('creata_il', { ascending: false });
    if (c.error) return setErrore(messaggioErrore(c.error));
    setClassi(c.data as Classe[]);
    setClasse((v) => v || (c.data[0]?.id ?? ''));
    const a = await supabase.from('assegnazioni').select('id,classe_id,scadenza').eq('esercizio_id', esercizioId);
    if (a.error) return setErrore(messaggioErrore(a.error));
    setAssegnazioni(a.data as Assegnazione[]);
  }, [esercizioId]);
  useEffect(() => { carica(); }, [carica]);

  const assegna = async () => {
    setErrore('');
    const p = await supabase.from('esercizi').update({ pubblicato: true }).eq('id', esercizioId);
    if (p.error) return setErrore(messaggioErrore(p.error));
    const r = await supabase.from('assegnazioni').upsert({ esercizio_id: esercizioId, classe_id: classe, scadenza: daCampoDataOra(scadenza) }, { onConflict: 'esercizio_id,classe_id' });
    if (r.error) return setErrore(messaggioErrore(r.error));
    setScadenza('');
    carica();
  };
  const cambiaScadenza = async (a: Assegnazione, v: string) => {
    const r = await supabase.from('assegnazioni').update({ scadenza: daCampoDataOra(v) }).eq('id', a.id);
    if (r.error) return setErrore(messaggioErrore(r.error));
    carica();
  };
  const togli = async (a: Assegnazione) => {
    if (!confirm('Togliere l\'esercizio a questa classe? Si cancellano anche i lavori degli studenti.')) return;
    const r = await supabase.from('assegnazioni').delete().eq('id', a.id);
    if (r.error) return setErrore(messaggioErrore(r.error));
    carica();
  };
  const nomeClasse = (id: string) => classi.find((c) => c.id === id)?.nome ?? '';

  return (
    <div className="assegna">
      <h2>Assegna alla classe</h2>
      <p className="aiuto">Salva prima l'esercizio. All'ora di scadenza l'esercizio si chiude da solo; senza scadenza resta aperto finché lo studente non consegna.</p>
      {classi.length === 0 ? <p className="tenue">Crea prima una classe in "Classi e studenti".</p> : (
        <div className="filtri">
          <label>Classe
            <select value={classe} onChange={(e) => setClasse(e.target.value)}>
              {classi.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </label>
          <label>Scadenza (giorno e ora) <input type="datetime-local" value={scadenza} onChange={(e) => setScadenza(e.target.value)} /></label>
          <button className="tasto" onClick={assegna} disabled={!classe}>Assegna</button>
        </div>
      )}
      {errore && <p className="errore" role="alert">{errore}</p>}
      {assegnazioni.length > 0 && (
        <table className="griglia stretta">
          <thead><tr><th>Classe</th><th>Scadenza</th><th /></tr></thead>
          <tbody>
            {assegnazioni.map((a) => (
              <tr key={a.id}>
                <td>{nomeClasse(a.classe_id)}</td>
                <td><input type="datetime-local" defaultValue={perCampoDataOra(a.scadenza)} onBlur={(e) => e.target.value !== perCampoDataOra(a.scadenza) && cambiaScadenza(a, e.target.value)} aria-label="Scadenza" /></td>
                <td>
                  <button className="piccolo" onClick={() => onConsegne(a)}>Vedi consegne</button>{' '}
                  <button className="piccolo" onClick={() => togli(a)}>Togli</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

interface Studente { id: string; nickname: string }

export function statoLavoro(l: Lavoro | undefined, scadenza: string | null): string {
  if (!l) return scadenza && new Date(scadenza) < new Date() ? 'Non svolto' : 'Non iniziato';
  if (l.stato === 'corretto') return 'Giudicato';
  if (l.stato === 'consegnato') return 'Consegnato';
  if (l.riaperto_fino && new Date(l.riaperto_fino) > new Date()) return 'Riaperto';
  if (scadenza && new Date(scadenza) < new Date()) return 'Scaduto (non consegnato)';
  return 'In corso';
}

function Consegne({ esercizioId, assegnazione, onChiudi }: { esercizioId: string; assegnazione: Assegnazione; onChiudi: () => void }) {
  const [titolo, setTitolo] = useState('');
  const [blocchi, setBlocchi] = useState<Blocco[]>([]);
  const [soluzione, setSoluzione] = useState<Risposte>({});
  const [studenti, setStudenti] = useState<Studente[]>([]);
  const [lavori, setLavori] = useState<Lavoro[]>([]);
  const [aperto, setAperto] = useState<string | null>(null);
  const [errore, setErrore] = useState('');

  const carica = useCallback(async () => {
    const [e, s, p, l] = await Promise.all([
      supabase.from('esercizi').select('titolo,blocchi').eq('id', esercizioId).single(),
      supabase.from('soluzioni').select('risposte').eq('esercizio_id', esercizioId).maybeSingle(),
      supabase.from('profili').select('id,nickname').eq('classe_id', assegnazione.classe_id).eq('ruolo', 'studente').order('nickname'),
      supabase.from('lavori').select('*').eq('assegnazione_id', assegnazione.id),
    ]);
    const err = e.error ?? s.error ?? p.error ?? l.error;
    if (err) return setErrore(messaggioErrore(err));
    setTitolo(e.data!.titolo);
    setBlocchi(e.data!.blocchi as Blocco[]);
    setSoluzione((s.data?.risposte as Risposte) ?? {});
    setStudenti(p.data as Studente[]);
    setLavori(l.data as Lavoro[]);
  }, [esercizioId, assegnazione]);
  useEffect(() => { carica(); }, [carica]);

  const lavoroDi = (id: string) => lavori.find((l) => l.studente_id === id);
  const sel = aperto ? studenti.find((s) => s.id === aperto) : undefined;
  if (sel) {
    return <DettaglioConsegna studente={sel} lavoro={lavoroDi(sel.id)} blocchi={blocchi} soluzione={soluzione} scadenza={assegnazione.scadenza} onChiudi={() => { setAperto(null); carica(); }} />;
  }
  return (
    <section>
      <div className="intestazione-stampa">
        <h1>Consegne: {titolo}</h1>
        <button className="piccolo non-stampare" onClick={onChiudi}>← Torna all'esercizio</button>
        <p className="aiuto">Scadenza: {assegnazione.scadenza ? dataOra(assegnazione.scadenza) : 'nessuna'}. Clicca uno studente per vedere il lavoro, dare il giudizio o riaprirlo.</p>
      </div>
      {errore && <p className="errore" role="alert">{errore}</p>}
      {studenti.length === 0 ? <p className="vuoto">Nessuno studente iscritto alla classe.</p> : (
        <table className="griglia">
          <thead><tr><th>Studente</th><th>Stato</th><th>Consegnato il</th><th className="num">Correzione automatica</th><th>Giudizio</th></tr></thead>
          <tbody>
            {studenti.map((s) => {
              const l = lavoroDi(s.id);
              const e = l ? correggi(blocchi, soluzione, l.risposte ?? {}) : null;
              return (
                <tr key={s.id} className="cliccabile" onClick={() => setAperto(s.id)}>
                  <td>{s.nickname}</td>
                  <td>{statoLavoro(l, assegnazione.scadenza)}</td>
                  <td>{dataOra(l?.consegnato_il)}</td>
                  <td className="num">{e ? puntiTesto(e) : ''}</td>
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

function domani(): string {
  const d = new Date(Date.now() + 24 * 3600 * 1000);
  return perCampoDataOra(d.toISOString());
}

function DettaglioConsegna(props: { studente: Studente; lavoro?: Lavoro; blocchi: Blocco[]; soluzione: Risposte; scadenza: string | null; onChiudi: () => void }) {
  const l = props.lavoro;
  const [giudizio, setGiudizio] = useState(l?.voto ?? '');
  const [commento, setCommento] = useState(l?.commento ?? '');
  const [fino, setFino] = useState(domani());
  const [errore, setErrore] = useState('');
  const [avviso, setAvviso] = useState('');
  const esito = correggi(props.blocchi, props.soluzione, l?.risposte ?? {});

  const salvaGiudizio = async () => {
    if (!l) return;
    setErrore('');
    const r = await supabase.from('lavori').update({ stato: 'corretto', voto: giudizio, commento: commento.trim() || null }).eq('id', l.id);
    if (r.error) return setErrore(messaggioErrore(r.error));
    setAvviso('Giudizio salvato: lo studente lo vede subito.');
  };
  const riapri = async () => {
    if (!l) return;
    setErrore('');
    const r = await supabase.from('lavori').update({ stato: 'bozza', voto: null, commento: null, consegnato_il: null, riaperto_fino: daCampoDataOra(fino) }).eq('id', l.id);
    if (r.error) return setErrore(messaggioErrore(r.error));
    setAvviso(`Riaperto fino al ${dataOra(daCampoDataOra(fino))}.`);
  };

  return (
    <section>
      <div className="intestazione-stampa">
        <h1>Lavoro di {props.studente.nickname}</h1>
        <button className="piccolo non-stampare" onClick={props.onChiudi}>← Torna alle consegne</button>
        <p className="aiuto">{statoLavoro(l, props.scadenza)}{l?.consegnato_il ? ` il ${dataOra(l.consegnato_il)}` : ''} · Correzione automatica: <b>{puntiTesto(esito)}</b></p>
      </div>
      {!l ? <p className="vuoto">Lo studente non ha ancora iniziato questo esercizio.</p> : (
        <>
          <div className="giudizio non-stampare">
            <label>Giudizio
              <select value={giudizio} onChange={(e) => setGiudizio(e.target.value)}>
                <option value="">— scegli —</option>
                {GIUDIZI.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </label>
            <label className="largo">Commento per lo studente (facoltativo)
              <textarea rows={2} value={commento} onChange={(e) => setCommento(e.target.value)} />
            </label>
            <button className="tasto" onClick={salvaGiudizio} disabled={!giudizio}>Salva giudizio</button>
            <span className="spazio" />
            <label>Riapri fino a <input type="datetime-local" value={fino} onChange={(e) => setFino(e.target.value)} /></label>
            <button className="tasto secondario" onClick={riapri} disabled={!fino}>Riapri</button>
          </div>
          {errore && <p className="errore" role="alert">{errore}</p>}
          {avviso && <p className="ok">{avviso}</p>}
          <Correzione blocchi={props.blocchi} soluzione={props.soluzione} risposte={l.risposte ?? {}} esito={esito} />
        </>
      )}
    </section>
  );
}
