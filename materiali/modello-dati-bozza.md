# Bozza modello dati (v0, 1/12/2026)

Stack proposto (da confermare): React + TypeScript, Supabase (Postgres + auth), Netlify.
Importi in centesimi interi; formato visualizzato 1.234,56.

## Organizzazione
- users(id, nome, email, ruolo: docente|studente)
- courses(id, docente_id, titolo, anno)
- classes(id, course_id, nome, codice_invito)
- enrollments(class_id, student_id)

## Esercizi
- exercises(id, docente_id, titolo, testo, regime: ordinario|semplificato, causali_attive bool, stato: bozza|pubblicato, fonte_import)
- exercise_accounts(exercise_id, codice, descrizione, natura: VFA|VFP|VEN|VEP|RETTIFICA, voce_civilistica, saldo_iniziale)
- exercise_solution_entries / lines (stessa forma delle scritture studente)
- typical_errors(exercise_id, regola, messaggio)
- assignments(id, exercise_id, class_id, scadenza)

## Lavoro dello studente
- submissions(id, assignment_id, student_id, stato: da_fare|bozza|consegnato|corretto, consegnato_il, punteggio_auto, voto, commento)
- journal_entries(id, submission_id, numero, data, causale_id, descrizione)
- journal_lines(id, entry_id, conto_codice, dare, avere, natura)
- vat_lines(entry_id, registro: acquisti|vendite|corrispettivi, aliquota, imponibile, imposta, controparte)
- worksheets(submission_id, tipo: riconciliazione|liquidazione_iva|bilancio, dati jsonb)

## Causali (stile gestionale)
- causali(id, codice, descrizione, registro_iva, righe_modello: [{ruolo, conto_suggerito, sezione}])

## Stampe (calcolate, non memorizzate)
Libro giornale, registri IVA + liquidazione, mastrini, bilancio di verifica, bilancio civilistico (mappa conto -> voce 2424/2425).
