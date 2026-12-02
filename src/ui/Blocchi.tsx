import { quadrante, trovaConto } from '../domain/conti';
import {
  casoVuoto, isCaso, isPrimaNota, NATURE, rigaVuota,
  type Blocco, type EsitoBlocco, type Esito, type EsitoRiga, type Risposta, type RispostaCaso, type Risposte, type RigaCaso,
} from '../domain/esercizi';
import { data as fData, euro } from '../domain/formato';
import { CampoConto, CampoImporto } from './campi';
import { CorrezionePrimaNota, PannelloPrimaNota } from './PrimaNotaEsercizio';

const LETTERE = 'ABCDEFGHIJ';

/** Journal grid of a case: date, then nature / account / dare / avere lines. */
export function GrigliaCaso(props: {
  valore: RispostaCaso;
  onChange: (v: RispostaCaso) => void;
  /** Teacher's solution: fill the nature from the account when left empty. */
  suggerisciNatura?: boolean;
}) {
  const { valore, onChange } = props;
  const cambiaRiga = (i: number, r: RigaCaso) => {
    if (props.suggerisciNatura && !r.natura && r.conto != null && (r.dare || r.avere)) {
      const c = trovaConto(r.conto);
      if (c) r = { ...r, natura: quadrante(c.natura, r.dare ? 'D' : 'A') };
    }
    onChange({ ...valore, righe: valore.righe.map((x, j) => (j === i ? r : x)) });
  };
  return (
    <div className="caso-griglia">
      <label className="caso-data">
        Data <input type="date" value={valore.data} onChange={(e) => onChange({ ...valore, data: e.target.value })} />
      </label>
      <table className="griglia righe">
        <thead>
          <tr><th>Natura</th><th>Conto</th><th className="num">Dare</th><th className="num">Avere</th><th /></tr>
        </thead>
        <tbody>
          {valore.righe.map((r, i) => (
            <tr key={i}>
              <td>
                <select value={r.natura} aria-label={`Natura riga ${i + 1}`} onChange={(e) => cambiaRiga(i, { ...r, natura: e.target.value as RigaCaso['natura'] })}>
                  <option value="">—</option>
                  {NATURE.map((n) => <option key={n.valore} value={n.valore}>{n.nome}</option>)}
                </select>
              </td>
              <td><CampoConto value={r.conto} onChange={(c) => cambiaRiga(i, { ...r, conto: c })} label={`Conto riga ${i + 1}`} /></td>
              <td><CampoImporto value={r.dare} onChange={(c) => cambiaRiga(i, { ...r, dare: c, avere: c ? 0 : r.avere })} label={`Dare riga ${i + 1}`} /></td>
              <td><CampoImporto value={r.avere} onChange={(c) => cambiaRiga(i, { ...r, avere: c, dare: c ? 0 : r.dare })} label={`Avere riga ${i + 1}`} /></td>
              <td>
                {valore.righe.length > 1 && (
                  <button className="piccolo" aria-label={`Togli riga ${i + 1}`} onClick={() => onChange({ ...valore, righe: valore.righe.filter((_, j) => j !== i) })}>×</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="piccolo" onClick={() => onChange({ ...valore, righe: [...valore.righe, rigaVuota()] })}>+ riga</button>
    </div>
  );
}

export function SceltaMultipla(props: { blocco: Extract<Blocco, { tipo: 'scelta' }>; valore: number | undefined; onChange: (i: number) => void; nome: string }) {
  return (
    <div className="opzioni">
      {props.blocco.opzioni.map((o, i) => (
        <label key={i} className="opzione">
          <input type="radio" name={props.nome} checked={props.valore === i} onChange={() => props.onChange(i)} />
          <b>{LETTERE[i]})</b> {o}
        </label>
      ))}
    </div>
  );
}

export function TestoBlocco({ testo }: { testo: string }) {
  return <div className="testo-blocco">{testo.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>;
}

/** Numbering shown to students: questions and cases are counted separately. */
export function numerazione(blocchi: Blocco[]): Record<string, string> {
  let d = 0;
  let c = 0;
  const n: Record<string, string> = {};
  for (const b of blocchi) {
    if (b.tipo === 'scelta') n[b.id] = `Domanda ${++d}`;
    if (b.tipo === 'caso') n[b.id] = `Caso ${++c}`;
    if (b.tipo === 'primanota') n[b.id] = 'Prima nota';
  }
  return n;
}

/** The student's working view. */
export function Svolgimento(props: { blocchi: Blocco[]; risposte: Risposte; onChange: (id: string, r: Risposta) => void }) {
  const num = numerazione(props.blocchi);
  return (
    <div className="blocchi">
      {props.blocchi.map((b) => (
        <div key={b.id} className={`blocco blocco-${b.tipo}`}>
          {b.tipo === 'testo' && <TestoBlocco testo={b.testo} />}
          {b.tipo === 'scelta' && (
            <>
              <h3><span className="tenue">{num[b.id]}.</span> {b.domanda}</h3>
              <SceltaMultipla blocco={b} nome={b.id} valore={props.risposte[b.id] as number | undefined} onChange={(i) => props.onChange(b.id, i)} />
            </>
          )}
          {b.tipo === 'caso' && (
            <>
              <h3><span className="tenue">{num[b.id]}.</span> {b.titolo}</h3>
              <TestoBlocco testo={b.testo} />
              <GrigliaCaso
                valore={isCaso(props.risposte[b.id]) ? (props.risposte[b.id] as RispostaCaso) : casoVuoto(b.righe)}
                onChange={(v) => props.onChange(b.id, v)}
              />
            </>
          )}
          {b.tipo === 'primanota' && (
            <>
              <h3>{num[b.id]}</h3>
              <TestoBlocco testo={b.testo} />
              <PannelloPrimaNota
                blocco={b}
                natura="studente"
                registrazioni={isPrimaNota(props.risposte[b.id]) ? (props.risposte[b.id] as { registrazioni: [] }).registrazioni : []}
                onChange={(registrazioni) => props.onChange(b.id, { registrazioni })}
              />
            </>
          )}
        </div>
      ))}
    </div>
  );
}

const ETICHETTA: Record<EsitoBlocco['stato'], string> = { giusto: 'Corretto', quasi: 'Quasi corretto', errato: 'Da rivedere', vuoto: 'Non svolto' };

export function Bollino({ e }: { e?: EsitoBlocco }) {
  if (!e) return null;
  return <span className={`bollino b-${e.stato}`}>{ETICHETTA[e.stato]}</span>;
}

const nomeConto = (c: number | null) => (c == null ? '' : `${c} - ${trovaConto(c)?.nome ?? '?'}`);
const nomeNatura = (n: string) => NATURE.find((x) => x.valore === n)?.nome ?? '';

function RigaEsito({ r }: { r: EsitoRiga }) {
  const s = r.studente;
  if (!s) {
    return (
      <tr className="mancante">
        <td colSpan={4}>Riga mancante</td>
        <td className="soluzione">{nomeNatura(r.soluzione!.natura)} · {nomeConto(r.soluzione!.conto)} · {r.soluzione!.dare ? 'Dare' : 'Avere'} {euro(r.soluzione!.dare || r.soluzione!.avere)}</td>
      </tr>
    );
  }
  const cls = (ok: boolean) => (ok ? 'giusto' : 'sbagliato');
  return (
    <tr>
      <td className={cls(!!r.soluzione && r.natura)}>{nomeNatura(s.natura) || '—'}</td>
      <td className={r.soluzione ? (r.conto === 'ok' ? 'giusto' : r.conto === 'adiacente' ? 'quasi' : 'sbagliato') : 'sbagliato'}>{nomeConto(s.conto) || '—'}</td>
      <td className={`num ${s.dare ? cls(!!r.soluzione && r.sezione && r.importo) : ''}`}>{euro(s.dare)}</td>
      <td className={`num ${s.avere ? cls(!!r.soluzione && r.sezione && r.importo) : ''}`}>{euro(s.avere)}</td>
      <td className="soluzione">
        {r.soluzione
          ? `${nomeNatura(r.soluzione.natura)} · ${nomeConto(r.soluzione.conto)} · ${r.soluzione.dare ? 'Dare' : 'Avere'} ${euro(r.soluzione.dare || r.soluzione.avere)}`
          : 'Riga in più: non va registrata'}
      </td>
    </tr>
  );
}

/** Hand-in view: the student's answers marked against the solution. */
export function Correzione(props: { blocchi: Blocco[]; soluzione: Risposte; risposte: Risposte; esito: Esito }) {
  const num = numerazione(props.blocchi);
  return (
    <div className="blocchi">
      {props.blocchi.map((b) => {
        const e = props.esito.blocchi[b.id];
        if (b.tipo === 'testo') return <div key={b.id} className="blocco"><TestoBlocco testo={b.testo} /></div>;
        if (b.tipo === 'scelta') {
          const scelta = props.risposte[b.id];
          const giusta = props.soluzione[b.id];
          return (
            <div key={b.id} className="blocco">
              <h3><span className="tenue">{num[b.id]}.</span> {b.domanda} <Bollino e={e} /></h3>
              <ul className="opzioni-esito">
                {b.opzioni.map((o, i) => (
                  <li key={i} className={i === giusta ? 'giusto' : i === scelta ? 'sbagliato' : ''}>
                    <b>{LETTERE[i]})</b> {o}
                    {i === scelta && <span className="tenue"> ← la tua risposta</span>}
                    {i === giusta && <span className="ok"> ✓ risposta corretta</span>}
                  </li>
                ))}
              </ul>
            </div>
          );
        }
        if (b.tipo === 'primanota') {
          const r = props.risposte[b.id];
          return (
            <div key={b.id} className="blocco">
              <h3>{num[b.id]} {e && <span className="tenue piccolo-testo">· {e.punti.toString().replace('.', ',')} su {e.massimo} operazioni</span>} <Bollino e={e} /></h3>
              <TestoBlocco testo={b.testo} />
              <CorrezionePrimaNota blocco={b} esito={e} registrazioni={isPrimaNota(r) ? r.registrazioni : []} />
            </div>
          );
        }
        const risposta = props.risposte[b.id];
        const sol = props.soluzione[b.id];
        return (
          <div key={b.id} className="blocco">
            <h3><span className="tenue">{num[b.id]}.</span> {b.titolo} <Bollino e={e} /></h3>
            <TestoBlocco testo={b.testo} />
            {isCaso(sol) && sol.data && (
              <p className={e?.data === false ? 'ko' : 'tenue'}>
                Data: {isCaso(risposta) && risposta.data ? fData(risposta.data) : 'non indicata'}
                {e?.data === false && ` (corretta: ${fData(sol.data)})`}
              </p>
            )}
            {e?.righe && (
              <table className="griglia esito">
                <thead><tr><th>Natura</th><th>Conto</th><th className="num">Dare</th><th className="num">Avere</th><th>Soluzione</th></tr></thead>
                <tbody>{e.righe.map((r, i) => <RigaEsito key={i} r={r} />)}</tbody>
              </table>
            )}
          </div>
        );
      })}
    </div>
  );
}
