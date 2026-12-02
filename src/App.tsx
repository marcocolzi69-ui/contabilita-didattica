import { useState } from 'react';
import { esempio } from './domain/esempio';
import { ElencoConti } from './ui/campi';
import { PrimaNota } from './ui/PrimaNota';
import { BilancioVerifica, Causali, LibroGiornale, Liquidazione, Mastrini, PianoConti, RegistroCorrispettivi, RegistroIva } from './ui/Stampe';
import { useRegistrazioni } from './ui/store';

type Pagina =
  | 'home' | 'primanota' | 'giornale' | 'mastrini' | 'bilancio'
  | 'ivaAcquisti' | 'ivaVendite' | 'corrispettivi' | 'liquidazione' | 'conti' | 'causali';

const MENU: { area: string; voci: { id: Pagina; nome: string }[] }[] = [
  { area: 'Contabilità', voci: [
    { id: 'primanota', nome: 'Gestione prima nota' },
    { id: 'giornale', nome: 'Libro giornale' },
    { id: 'mastrini', nome: 'Mastrini' },
    { id: 'bilancio', nome: 'Bilancio di verifica' },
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

const nomeDi = (p: Pagina) => MENU.flatMap((m) => m.voci).find((v) => v.id === p)?.nome ?? 'Home';

export function App() {
  const [regs, setRegs] = useRegistrazioni();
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
        <span className="ditta">Ditta: Esercitazione · {regs.length} registrazioni</span>
      </header>
      <div className="corpo">
        <nav className={`menu non-stampare ${menuAperto ? 'aperto' : ''}`}>
          <button className={`voce home ${pagina === 'home' ? 'attiva' : ''}`} onClick={() => vai('home')}>Home</button>
          {MENU.map((m) => (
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
              <p className="aiuto">Prototipo per provare la prima nota e le stampe. I dati restano in questo browser.</p>
              <div className="preferiti">
                {(['primanota', 'giornale', 'mastrini', 'bilancio', 'ivaAcquisti', 'ivaVendite', 'corrispettivi', 'liquidazione', 'conti'] as Pagina[]).map((p) => (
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
          {pagina === 'ivaAcquisti' && <RegistroIva regs={regs} registro="acquisti" />}
          {pagina === 'ivaVendite' && <RegistroIva regs={regs} registro="vendite" />}
          {pagina === 'corrispettivi' && <RegistroCorrispettivi regs={regs} />}
          {pagina === 'liquidazione' && <Liquidazione regs={regs} />}
          {pagina === 'conti' && <PianoConti />}
          {pagina === 'causali' && <Causali />}
        </main>
      </div>
      <footer className="stato non-stampare">Contabilità didattica · prototipo · F3 inserimento · F10 conferma · F9 abbandona</footer>
      <ElencoConti />
    </div>
  );
}
