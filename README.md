# Contabilità didattica

App web per esercitarsi in contabilità generale (partita doppia), pensata per i corsi di Marco Colzi.

Prototipo attuale: prima nota con causali, quadratura dare/avere, natura dei conti (VFA/VFP/VEN/VEP),
libro giornale, mastrini, bilancio di verifica, registri IVA e liquidazione mensile,
cespiti con registro dei beni ammortizzabili.
I dati del prototipo restano nel browser; account docente/studenti e archivio online arriveranno con Supabase.

## Sviluppo

```bash
npm install
npm run dev     # avvia in locale
npm test        # test della logica contabile
npm run build   # build di produzione in dist/
```

Struttura:
- `src/domain/` logica contabile pura (piano dei conti, causali, stampe), con test
- `src/ui/` schermate React
