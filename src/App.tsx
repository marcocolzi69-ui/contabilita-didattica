import { useState } from 'react';
import { aggiornaScheda } from './domain/cespiti';
import { esempio } from './domain/esempio';
import { ElencoConti } from './ui/campi';
import { PrimaNota } from './ui/PrimaNota';
import { BilancioVerifica, Causali, LibroGiornale, Liquidazione, Mastrini, PianoConti, RegistroCespiti, RegistroCorrispettivi, RegistroIva } from './ui/Stampe';
import { Accesso, useSessione, type Profilo } from './ui/Accesso';
import { Classi } from './ui/Classi';
import { Esercizi } from './ui/Esercizi';
import { MieiEsercizi } from './ui/MieiEsercizi';
import { useRegistrazioni, type StatoSalvataggio } from './ui/store';
import { supabase } from './lib/supabase';

type Pagina =
  | 'home' | 'primanota' | 'giornale' | 'mastrini' | 'bilancio' | 'cespiti'
  | 'ivaAcquisti' | 'ivaVendite' | 'corrispettivi' | 'liquidazione' | 'conti' | 'causali' | 'classi' | 'esercizi' | 'mieiEsercizi';

const MENU: { area: string; voci: { id: Pagina; nome: string }[] }[] = [
  { area: 'Contabilità', voci: [
    { id: 'primanota', nome: 'Gestione prima nota' },
    { id: 'giornale', nome: 'Libro giornale' },
    { id: 'mastrini', nome: 'Mastrini' },
    { id: 'bilancio', nome: 'Bilancio di verifica' },
    { id: 'cespiti', nome: 'Registro beni ammortizzabili' },
  ] },
  { area: 'IVA', voci: [
    { id: 'ivaAcquisti', nome: 'Registro IVA acquisti' },
    { id: 'ivaVendite', nome: 'Registro IVA vendite' },
    { id: 'corrispettivi', nome: 'Registro corrispettivi' },
    { id: 'liquidazione', nome: 'Liquidazione IVA' },
  ] },
  { area: 'Archivi', voci: [
    { id: 'conti', nome: 'Piano dei conti' },
    { id: 'causali', nome: 'Causali contabili' },
  ] },
];

const MENU_DOCENTE = { area: 'Docente', voci: [
  { id: 'esercizi' as Pagina, nome: 'Esercizi e consegne' },
  { id: 'classi' as Pagina, nome: 'Classi e studenti' },
] };
const MENU_STUDENTE = { area: 'Esercizi', voci: [{ id: 'mieiEsercizi' as Pagina, nome: 'I miei esercizi' }] };

const nomeDi = (p: Pagina) => [...MENU, MENU_DOCENTE, MENU_STUDENTE].flatMap((m) => m.voci).find((v) => v.id === p)?.nome ?? 'Home';

const TESTO_SALVATAGGIO: Record<StatoSalvataggio, string> = {
  locale: 'Dati salvati solo su questo computer',
  caricamento: 'Caricamento…',
  salvataggio: 'Salvataggio…',
  salvato: 'Salvato online',
  errore: 'Salvataggio non riuscito: controlla la connessione',
};

/** Entry point: login first, or a no-account trial kept in the browser. */
export function Radice() {
  const sessione = useSessione();
  const [prova, setProva] = useState(false);
  if (sessione.stato === 'caricamento') return <div className="accesso"><p className="aiuto">Caricamento…</p></div>;
  if (sessione.stato === 'connesso') {
    if (!sessione.profilo) {
      return (
        <div className="accesso">
          <div className="scheda-accesso">
            <p className="errore">Il tuo profilo non è stato trovato. Esci e riprova, oppure avvisa il docente.</p>
            {sessione.errore && <p className="aiuto piccolo-testo">Dettaglio tecnico: {sessione.errore}</p>}
            <button className="tasto" onClick={() => supabase.auth.signOut()}>Esci</button>
          </div>
        </div>
      );
    }
    return <App key={sessione.profilo.id} profilo={sessione.profilo} onEsci={() => supabase.auth.signOut()} />;
  }
  if (prova) return <App profilo={null} onEsci={() => setProva(false)} />;
  return <Accesso onProva={() => setProva(true)} />;
}

export function App({ profilo, onEsci }: { profilo: Profilo | null; onEsci: () => void }) {
  const [regs, setRegs, salvataggio] = useRegistrazioni(profilo?.id ?? null);
  const docente = profilo?.ruolo === 'docente';
  const menu = docente ? [MENU_DOCENTE, ...MENU] : profilo ? [MENU_STUDENTE, ...MENU] : MENU;
  const [pagina, setPagina] = useState<Pagina>('home');
  const [menuAperto, setMenuAperto] = useState(false);

  const vai = (p: Pagina) => {
    setPagina(p);
    setMenuAperto(false);
  };

  return (
    <div className="app">
      <header className="barra non-stampare">
        <button className="hamburger" aria-label="Menu" onClick={() => setMenuAperto(!menuAperto)}>☰</button>
        <span className="marchio">Contabilità didattica</span>
        <span className="scheda">{nomeDi(pagina)}</span>
        <span className="spazio" />
        <span className={`ditta ${salvataggio === 'errore' ? 'ko' : ''}`}>{TESTO_SALVATAGGIO[salvataggio]}</span>
        <span className="utente">{profilo ? `${profilo.nickname}${docente ? ' (docente)' : ''}` : 'Prova senza account'}</span>
        <button className="esci" onClick={onEsci}>{profilo ? 'Esci' : 'Accedi'}</button>
      </header>
      <div className="corpo">
        <nav className={`menu non-stampare ${menuAperto ? 'aperto' : ''}`}>
          <button className={`voce home ${pagina === 'home' ? 'attiva' : ''}`} onClick={() => vai('home')}>Home</button>
          {menu.map((m) => (
            <div key={m.area}>
              <div className="area">{m.area}</div>
              {m.voci.map((v) => (
                <button key={v.id} className={`voce ${pagina === v.id ? 'attiva' : ''}`} onClick={() => vai(v.id)}>{v.nome}</button>
              ))}
            </div>
          ))}
        </nav>
        <main className="contenuto">
          {pagina === 'home' && (
            <section>
              <h1>Contabilità</h1>
              <p className="aiuto">
                {profilo
                  ? 'Esercitazione libera: le registrazioni si salvano da sole nel tuo archivio online.'
                  : 'Stai provando senza account: le registrazioni restano solo su questo computer.'}
              </p>
              <div className="preferiti">
                {docente && <button className="preferito evidenza" onClick={() => vai('esercizi')}>Esercizi e consegne</button>}
                {profilo && !docente && <button className="preferito evidenza" onClick={() => vai('mieiEsercizi')}>I miei esercizi</button>}
                {(['primanota', 'giornale', 'mastrini', 'bilancio', 'cespiti', 'ivaAcquisti', 'ivaVendite', 'corrispettivi', 'liquidazione', 'conti'] as Pagina[]).map((p) => (
                  <button key={p} className="preferito" onClick={() => vai(p)}>{nomeDi(p)}</button>
                ))}
              </div>
              <div className="tasti">
                <button className="tasto secondario" onClick={() => setRegs(() => esempio())}>Carica esempio</button>
                <button className="tasto pericolo" onClick={() => setRegs(() => [])}>Svuota tutto</button>
              </div>
            </section>
          )}
          {pagina === 'primanota' && <PrimaNota regs={regs} setRegs={setRegs} />}
          {pagina === 'giornale' && <LibroGiornale regs={regs} />}
          {pagina === 'mastrini' && <Mastrini regs={regs} />}
          {pagina === 'bilancio' && <BilancioVerifica regs={regs} />}
          {pagina === 'cespiti' && (
            <RegistroCespiti
              regs={regs}
              teorica
              modifica={{ onSalva: (s) => setRegs((prev) => aggiornaScheda(prev, s)), puo: () => true, fondiIniziali: true }}
            />
          )}
          {pagina === 'ivaAcquisti' && <RegistroIva regs={regs} registro="acquisti" />}
          {pagina === 'ivaVendite' && <RegistroIva regs={regs} registro="vendite" />}
          {pagina === 'corrispettivi' && <RegistroCorrispettivi regs={regs} />}
          {pagina === 'liquidazione' && <Liquidazione regs={regs} />}
          {pagina === 'conti' && <PianoConti />}
          {pagina === 'causali' && <Causali />}
          {pagina === 'classi' && docente && profilo && <Classi docenteId={profilo.id} />}
          {pagina === 'esercizi' && docente && profilo && <Esercizi docenteId={profilo.id} />}
          {pagina === 'mieiEsercizi' && profilo && !docente && <MieiEsercizi studenteId={profilo.id} />}
        </main>
      </div>
      <footer className="stato non-stampare">Contabilità didattica · {regs.length} registrazioni · F3 inserimento · F10 conferma · F9 abbandona</footer>
      <ElencoConti />
    </div>
  );
}
