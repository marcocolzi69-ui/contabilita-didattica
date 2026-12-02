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
    if (!nome.trim()) return setErrore('Scrivi un nome per la classe.');
    const { error } = await supabase.from('classi').insert({ docente_id: docenteId, nome: nome.trim(), codice: nuovoCodice() });
    if (error) return setErrore(messaggioErrore(error));
    setNome('');
    carica();
  };

  return (
    <section>
      <h1>Classi</h1>
      <p className="aiuto">Crea una classe e detta agli studenti il suo codice: lo useranno una sola volta, per iscriversi.</p>
      <form className="filtri" onSubmit={crea}>
        <label>Nome della classe <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="es. Contabilità gennaio 2027" /></label>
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
                <thead><tr><th>Nickname</th><th>Iscritto il</th></tr></thead>
                <tbody>
                  {iscritti.map((s) => (
                    <tr key={s.id}><td>{s.nickname}</td><td>{fData(s.creato_il.slice(0, 10))}</td></tr>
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
