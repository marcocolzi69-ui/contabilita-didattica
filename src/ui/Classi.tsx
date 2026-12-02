import { useCallback, useEffect, useState } from 'react';
import { data as fData } from '../domain/formato';
import { messaggioErrore, supabase } from '../lib/supabase';

interface Classe {
  id: string;
  nome: string;
  codice: string;
  creata_il: string;
}

interface Studente {
  id: string;
  nickname: string;
  classe_id: string;
  creato_il: string;
}

const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I: easy to dictate

export function nuovoCodice(lunghezza = 6): string {
  const buf = new Uint32Array(lunghezza);
  crypto.getRandomValues(buf);
  return Array.from(buf, (n) => ALFABETO[n % ALFABETO.length]).join('');
}

/** Teacher page: create classes, hand out their codes, see who joined. */
export function Classi({ docenteId }: { docenteId: string }) {
  const [classi, setClassi] = useState<Classe[]>([]);
  const [studenti, setStudenti] = useState<Studente[]>([]);
  const [nome, setNome] = useState('');
  const [errore, setErrore] = useState('');

  const carica = useCallback(async () => {
    const c = await supabase.from('classi').select('id,nome,codice,creata_il').order('creata_il', { ascending: false });
    if (c.error) return setErrore(messaggioErrore(c.error));
    setClassi(c.data as Classe[]);
    const s = await supabase.from('profili').select('id,nickname,classe_id,creato_il').eq('ruolo', 'studente').order('nickname');
    if (s.error) return setErrore(messaggioErrore(s.error));
    setStudenti(s.data as Studente[]);
  }, []);

  useEffect(() => {
    carica();
  }, [carica]);

  const crea = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrore('');
    // An empty name is fine: the grey hint looked like a pre-filled value.
    const nomeClasse = nome.trim() || `Classe del ${new Date().toLocaleDateString('it-IT')}`;
    const { error } = await supabase.from('classi').insert({ docente_id: docenteId, nome: nomeClasse, codice: nuovoCodice() });
    if (error) return setErrore(messaggioErrore(error));
    setNome('');
    carica();
  };

  return (
    <section>
      <h1>Classi</h1>
      <p className="aiuto">Crea una classe e detta agli studenti il suo codice: lo useranno una sola volta, per iscriversi.</p>
      <form className="filtri" onSubmit={crea}>
        <label>Nome della classe <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="scrivi il nome (facoltativo)" /></label>
        <button className="tasto">Crea classe</button>
      </form>
      {errore && <p className="errore" role="alert">{errore}</p>}
      {classi.length === 0 && <p className="vuoto">Nessuna classe ancora.</p>}
      {classi.map((c) => {
        const iscritti = studenti.filter((s) => s.classe_id === c.id);
        return (
          <div key={c.id} className="classe">
            <h2>
              {c.nome} <span className="codice">Codice: {c.codice}</span>
            </h2>
            <p className="aiuto">Creata il {fData(c.creata_il.slice(0, 10))} · {iscritti.length} iscritti</p>
            {iscritti.length > 0 && (
              <table className="griglia stretta">
                <thead><tr><th>Nickname</th><th>Iscritto il</th><th>Password</th></tr></thead>
                <tbody>
                  {iscritti.map((s) => (
                    <tr key={s.id}>
                      <td>{s.nickname}</td>
                      <td>{fData(s.creato_il.slice(0, 10))}</td>
                      <td><ReimpostaPassword studente={s} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        );
      })}
    </section>
  );
}

/** Teacher sets a new password and tells it to the student in class. */
function ReimpostaPassword({ studente }: { studente: Studente }) {
  const [aperto, setAperto] = useState(false);
  const [nuova, setNuova] = useState('');
  const [esito, setEsito] = useState('');
  if (!aperto) {
    return (
      <span>
        <button className="piccolo" onClick={() => { setAperto(true); setEsito(''); }}>Reimposta password</button>
        {esito && <span className="ok"> {esito}</span>}
      </span>
    );
  }
  const conferma = async () => {
    const { error } = await supabase.rpc('reimposta_password', { p_studente: studente.id, p_password: nuova });
    if (error) return setEsito(messaggioErrore(error));
    setEsito(`Fatto: comunica a ${studente.nickname} la nuova password.`);
    setNuova('');
    setAperto(false);
  };
  return (
    <span className="reimposta">
      <input value={nuova} onChange={(e) => setNuova(e.target.value)} placeholder="nuova password (min. 6)" aria-label={`Nuova password per ${studente.nickname}`} />
      <button className="piccolo" disabled={nuova.length < 6} onClick={conferma}>Salva</button>
      <button className="piccolo" onClick={() => setAperto(false)}>Annulla</button>
      {esito && <span className="aiuto"> {esito}</span>}
    </span>
  );
}
