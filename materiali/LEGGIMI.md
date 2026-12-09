# Materiali di lavoro

- `piano-dei-conti-corso.csv`: piano dei conti del corso (207 conti: 205 ricavati dal libro giornale, il n. 87 manca anche nei fogli originali; 207 e 208, costi di ammortamento di avviamento e migliorie su beni di terzi, aggiunti il 9/12/2026). L'app usa la stessa lista in `src/domain/pianoDeiConti.json`.
- `modello-dati-bozza.md`: prima bozza del modello dati (1/12/2026). Superata in parte: l'hosting scelto è Cloudflare Pages + Supabase, lo schema reale è in `supabase/migrations/`.

Gli script SQL del database sono in `supabase/migrations/` (0001-0004).

Le tracce degli esercizi e le loro soluzioni NON vanno in questo repository (è pubblico).
Tienile nella cartella `esercizi-privati/`: Git la ignora, quindi non viene mai caricata su GitHub.
