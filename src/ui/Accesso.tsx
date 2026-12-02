import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { emailDaNickname, messaggioErrore, NICKNAME_VALIDO, normalizzaNickname, supabase } from '../lib/supabase';

export interface Profilo {
  id: string;
  nickname: string;
  ruolo: 'studente' | 'docente';
  classe_id: string | null;
}

export type Sessione =
  | { stato: 'caricamento' }
  | { stato: 'anonimo' }
  | { stato: 'connesso'; session: Session; profilo: Profilo | null; errore?: string };

export function useSessione(): Sessione {
  const [s, setS] = useState<Sessione>({ stato: 'caricamento' });
  useEffect(() => {
    let vivo = true;
    const carica = async (session: Session | null) => {
      if (!session) {
        if (vivo) setS({ stato: 'anonimo' });
        return;
      }
      const { data, error } = await supabase.from('profili').select('id,nickname,ruolo,classe_id').eq('id', session.user.id).maybeSingle();
      if (vivo) setS({ stato: 'connesso', session, profilo: (data as Profilo | null) ?? null, errore: error?.message });
    };
    supabase.auth.getSession().then(({ data }) => carica(data.session)).catch(() => vivo && setS({ stato: 'anonimo' }));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      // Defer: Supabase forbids awaiting its own calls inside this callback.
      setTimeout(() => carica(session), 0);
    });
    return () => {
      vivo = false;
      sub.subscription.unsubscribe();
    };
  }, []);
  return s;
}

export function Accesso({ onProva }: { onProva: () => void }) {
  const [modo, setModo] = useState<'entra' | 'iscriviti'>('entra');
  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState('');
  const [codice, setCodice] = useState('');
  const [errore, setErrore] = useState('');
  const [attesa, setAttesa] = useState(false);

  const invia = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrore('');
    const nick = normalizzaNickname(nickname);
    if (!NICKNAME_VALIDO.test(nick)) {
      setErrore('Il nickname deve avere da 3 a 30 caratteri: lettere minuscole, numeri, punto, trattino.');
      return;
    }
    if (password.length < 6) {
      setErrore('La password deve avere almeno 6 caratteri.');
      return;
    }
    setAttesa(true);
    try {
      if (modo === 'entra') {
        const { error } = await supabase.auth.signInWithPassword({ email: emailDaNickname(nick), password });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signUp({
          email: emailDaNickname(nick),
          password,
          options: { data: { nickname: nick, codice_classe: codice.trim().toUpperCase() } },
        });
        if (error) throw error;
      }
    } catch (err) {
      setErrore(messaggioErrore(err));
    } finally {
      setAttesa(false);
    }
  };

  return (
    <div className="accesso">
      <form className="scheda-accesso" onSubmit={invia}>
        <h1>Contabilità didattica</h1>
        <div className="schede">
          <button type="button" className={modo === 'entra' ? 'attiva' : ''} onClick={() => setModo('entra')}>Entra</button>
          <button type="button" className={modo === 'iscriviti' ? 'attiva' : ''} onClick={() => setModo('iscriviti')}>Prima volta? Iscriviti</button>
        </div>
        {modo === 'iscriviti' && (
          <>
            <p className="aiuto">Non serve l'email. Scegli un nickname (anche di fantasia) e una password, e scrivi il codice della classe che ti ha dato il docente.</p>
            <label>
              Codice classe
              <input value={codice} onChange={(e) => setCodice(e.target.value)} autoCapitalize="characters" placeholder="es. CONT27" />
            </label>
          </>
        )}
        <label>
          Nickname
          <input value={nickname} onChange={(e) => setNickname(e.target.value)} autoComplete="username" autoCapitalize="none" placeholder="es. studente07" />
        </label>
        <label>
          Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={modo === 'entra' ? 'current-password' : 'new-password'} />
        </label>
        {modo === 'iscriviti' && <p className="aiuto piccolo-testo">Annota nickname e password: senza email non c'è il recupero automatico della password.</p>}
        {errore && <p className="errore" role="alert">{errore}</p>}
        <button className="tasto" disabled={attesa}>{attesa ? 'Attendi…' : modo === 'entra' ? 'Entra' : 'Crea il mio accesso'}</button>
        <button type="button" className="link" onClick={onProva}>Prova senza account (i dati restano su questo computer)</button>
      </form>
    </div>
  );
}
