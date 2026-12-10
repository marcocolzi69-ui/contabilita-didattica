# Contabilità didattica: istruzioni per Claude

## Con chi lavori

Il proprietario è Marco, docente di contabilità. Non è un programmatore.

- Rispondi sempre in italiano, con parole semplici e senza gergo tecnico.
- Prima di una risposta dettagliata o di un lavoro importante, fai almeno 5 domande di chiarimento.
- Quando Marco deve fare qualcosa lui (terminale, Supabase, Cloudflare, browser), guidalo un passo alla volta: passi numerati e brevi, poi aspetta che scriva "fatto" prima del passo successivo.
- Scrivi gli indirizzi web in chiaro (https://...), non come link Markdown: nella sua app non si vedono.
- Lavora su Windows 10, in VS Code con Claude Code. Il terminale di VS Code è PowerShell.

## Scopo dell'app

App web in cui gli studenti dei corsi di Marco registrano in partita doppia le operazioni di un caso aziendale, con correzione automatica di base; il giudizio finale resta al docente. Sostituisce i fogli Excel del corso conservandone il metodo: libro giornale, natura dei conti VFA/VFP/VEN/VEP (più RETTIFICA), quadratura dare/avere.
Non è un gestionale per aziende reali: serve a imparare e non produce adempimenti fiscali.

Utenti:
- Docente (Marco): crea classi con codice, scrive gli esercizi con la soluzione, li assegna con scadenza, rivede le consegne e dà il giudizio.
- Studenti: adulti principianti o in riqualificazione. Svolgono gli esercizi assegnati, consegnano, vedono esito e soluzione.

Interfaccia ispirata all'organizzazione dei gestionali professionali (TeamSystem): prima nota con causali, registri, stampe. Non copiarne marchio, colori o schermate.
Lingua italiana, importi in euro con formato 1.234,56 (in memoria: centesimi interi).

## Perimetro della prima versione (in aula a gennaio 2027)

- Contabilità generale (regime ordinario): prima nota con causali e IVA, personale in tre scritture, cespiti, banca, assestamenti, chiusura.
- Contabilità semplificata: registri IVA con annotazioni di costi e ricavi, reddito per cassa.
- Escluso per ora: magazzino, DDT, accise.

Stampe previste: libro giornale, registri IVA (acquisti, vendite e corrispettivi con liquidazione), mastrini, bilancio contabile (di verifica), bilancio civilistico (artt. 2424 e 2425 c.c.).
Registro dei corrispettivi: scorporo giorno per giorno, anche con più aliquote nello stesso giorno (causale CO).

Le regole del corso (fatture sempre da clienti e fornitori, busta paga in tre scritture, oneri sociali al 30%) si segnalano alla consegna con un messaggio, senza bloccare lo studente.

## Architettura

- Vite + React + TypeScript. Test con Vitest.
  - `npm install`, `npm run dev` (avvio in locale), `npm test`, `npm run build` (in `dist/`).
- `src/domain/`: logica contabile pura, con test (piano dei conti, causali, stampe, esercizi e correzione).
- `src/ui/`: schermate React. `src/lib/supabase.ts`: collegamento al database.
- Database e accessi: Supabase, regione Europa, piano gratuito.
- Pubblicazione: Cloudflare Pages pubblica da sola a ogni push sul branch `prototipo-prima-nota`, all'indirizzo https://contabilita-didattica.pages.dev/
- Branch di lavoro: `prototipo-prima-nota`. Non fare push su `main` senza chiedere a Marco.
- Migrazioni del database in `supabase/migrations/` (0001-0004 già eseguite). Una nuova migrazione va numerata in ordine (0005, ...) e Marco la esegue a mano: la incolla nell'SQL Editor di Supabase. Guidalo passo passo e chiedigli di confermare l'esito.
- Servizi solo gratuiti: non proporre servizi a pagamento senza una stima concreta dei costi.
- Materiali di lavoro in `materiali/` (piano dei conti del corso in CSV, bozza iniziale del modello dati).

## Esercizi e correzione

- Un esercizio è una sequenza di blocchi combinabili: testo libero, domanda a risposta multipla, caso da registrare (griglia data, conto, dare, avere, natura), prima nota completa. La soluzione la inserisce il docente con gli stessi blocchi. Import ed export in JSON.
- Il docente assegna l'esercizio a una classe con scadenza (data e ora). Dopo la scadenza o la consegna l'esercizio è bloccato finché il docente non lo riapre.
- La correzione parte subito dopo la consegna. Lo studente vede esito e soluzione ma non può più correggere.
- Errore = qualsiasi differenza: conto, importo, data, dare/avere, natura.
- Unica tolleranza: conto "adiacente", cioè codice del conto corretto ±1. Vale mezzo punto ed è evidenziato in giallo.
- La natura del conto la indica lo studente, riga per riga, e deve essere giusta.
- Prima nota completa: operazioni testuali; per ognuna lo studente fa una o più registrazioni con la maschera causali/IVA. 1 punto per operazione. Numero documento e controparte NON vengono corretti. Il docente può caricare una situazione iniziale facoltativa. Se il testo dell'operazione comincia con una data, la registrazione nuova la propone (decisione di Marco); altrimenti propone la data dell'ultima registrazione.
- Il punteggio automatico è visibile a docente e studente. Il docente dà un giudizio (non un voto): insufficiente, sufficiente, buono, ottimo, più un commento.

## Piano dei conti

Ricavato dal libro giornale del corso: 205 conti, più 207 Ammortamento avviamento e 208 Ammortamento migliorie su beni di terzi, aggiunti il 9/12/2026 su richiesta di Marco. Totale 207 conti, in `src/domain/pianoDeiConti.json` (copia in `materiali/piano-dei-conti-corso.csv`).
I fondi ammortamento degli immateriali (18-20) esistono ma nel corso non si usano: gli immateriali si ammortizzano in conto (Giornata 7).
Il conto 87 manca anche nei fogli originali (numero probabilmente saltato, sarebbe un conto economico di costo): lascialo libero e non inventargli un nome.

## Cespiti

Metodo del corso (slide Giornate 5 e 7 nella cartella del corso su Google Drive): materiali con fondo (metodo indiretto), immateriali in conto (metodo diretto); quota = costo × aliquota; primo anno in dodicesimi dal mese di entrata in funzione (metà aliquota accettata se non si discosta molto, OIC 16).

- `src/domain/cespiti.ts`: conti di immobilizzazione con fondo (o in conto), costo di ammortamento e aliquota proposta (valori tipici del D.M. 31/12/1988, da far confermare a Marco; immateriali secondo l'art. 103 TUIR). Il conto 197 (beni fino a 516,46 €) è un costo: non entra nel registro. Il 196 (acconti) non è un bene del registro.
- Sotto ogni riga di un conto di immobilizzazione lo studente indica che cosa registra. In dare: bene nuovo (scheda del bene) o aumento del costo di un bene già registrato. In avere: vendita o eliminazione, riduzione del costo (contributo, svalutazione) o altro movimento (quota in conto). La scheda non viene corretta. La data di entrata in funzione è proposta uguale alla data di registrazione (e la descrizione uguale al nome del conto); la scheda si corregge anche dal registro dei beni ammortizzabili (tasto «Modifica scheda»), tranne i beni della situazione iniziale dell'esercizio.
- Causali: AM ammortamento, VC vendita cespite (scrittura unica come negli esempi G5 14-15). L'eliminazione senza vendita si registra con GEN. Niente rateizzazione delle plusvalenze (decisione di Marco).
- Registro dei beni ammortizzabili: durante l'esercizio lo studente vede solo i dati registrati; quote calcolate, residui e plus/minusvalenze compaiono dopo la consegna (e sempre al docente e nell'esercitazione libera).

## Privacy e repository pubblico

- Il repository è PUBBLICO. Mai inserire password, chiavi segrete (in particolare la service role key di Supabase), email o dati personali.
- Studenti: solo pseudonimo, codice classe e password. Nessuna email o account Google obbligatori, nessun dato personale.
- Tracce e soluzioni degli esercizi NON vanno mai nel repository: stanno nella cartella `esercizi-privati/`, che è esclusa da `.gitignore`. Prima di ogni commit controlla che non ci finiscano dentro contenuti degli esercizi.
