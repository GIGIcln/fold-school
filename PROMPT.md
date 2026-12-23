# Prossimo passaggio: F2, lezioni 1-2 e tavolo nel browser

Consigliati: Opus 5.6, effort alto. Lavora in questa cartella.

## Obiettivo

Un principiante assoluto apre l'app con `npm start`, completa le lezioni "Basi" e "La mano" e gioca una sessione cash contro bot semplici. Tutto offline, in italiano, con i progressi salvati.

## Da leggere prima

1. `SPEC.md`: la specifica. Le scelte di prodotto sono già decise.
2. `docs/plans/2026-12-23-f1-motore.md` e `docs/fonti.md`: regole adottate e fonti.
3. `src/engine/hand.ts`, `src/engine/view.ts`, `src/cli/gioca.ts`: come si usa il motore.

## Stato di partenza

- F1 approvata dall'utente il 23/12/2026.
- Ultimo commit di codice: `0afb1e5`. `npm run verifica`: 132 test su 132.
- Pronti: motore, equity, outs, pot odds, bot elementare, partita da terminale (`npm run gioca`).
- Due revisioni indipendenti: nessun errore in regole, piatti ed equity. Hanno trovato testi fuorvianti e outs mancanti, corretti. Quella di Codex si è interrotta prima del rapporto finale.
- Non verificati: regole cash dei casinò italiani (F3), versioni di Node diverse dalla 26.

## Decisioni già approvate

- TypeScript, React + Vite, server Node senza framework, solo su `127.0.0.1:4747`. `npm start` installa ciò che manca, compila e apre il browser.
- Progressi in `~/Library/Application Support/LearnPoker/`: un JSON per progressi e impostazioni, uno per le mani. Pulsante per esportare.
- Equity fuori dal thread dell'interfaccia.
- Navigazione a sinistra: Corso, Tavolo, Allenamento, Revisione, Progressi. Glossario in un pannello laterale apribile ovunque. Tavolo ovale con l'utente in basso e coach a destra. Lezione a colonna singola.
- Ripasso automatico degli esercizi sbagliati.
- Git: piccoli commit locali, nessun push. Coach, statistiche e lezioni 3-8 sono F3.

## Trappole

- Interfaccia, bot e coach leggono solo `PlayerView`, mai `HandState`: contiene mazzo e carte altrui.
- Prezzo di un call: usa `callTerms`. Con un all-in per meno, il piatto visibile non è tutto in palio. Con un side pot una sola percentuale non basta: vale solo se l'equity è uguale in ogni piatto.
- I testi per il principiante sbagliano più del motore: distingui il punto già sul board (`madeHand`), mostra le cinque carte allo showdown (`bestFive`), non promettere ciò che dipende da chi deve ancora parlare. Riusa `src/cli/testo.ts`.
- `improvingOuts` dice cosa migliora la mano, non cosa vince.
- `actedAt` e `minRaise` decidono chi può rilanciare: usa `legalActions`, non ricalcolarlo.
- Bottone, posti vuoti e ricompra non sono nel motore: vanno gestiti dal tavolo.
- Il server locale deve rifiutare richieste con Host o Origin diversi dal proprio.
- L'utente usa clic e, se vuole, tastiera: niente gesti.

## Come lavorare

1. Usa `writing-plans` per il piano di F2 in `docs/plans/`. Se contiene decisioni nuove, chiedile prima di scrivere codice.
2. Usa `frontend-design` per l'interfaccia; spiega il layout a parole, bozzetti solo su richiesta.
3. TDD per logica di tavolo, salvataggi e correzione degli esercizi. Se `test-driven-development` e `verification-before-completion` non sono richiamabili, leggi i file in `~/.claude/skills/`.

## Chiusura

- `npm run verifica` e build senza errori.
- Nel browser: lezioni 1-2 completate, almeno 10 mani giocate a 2, 6 e 9 posti, progressi ancora presenti dopo il riavvio.
- README aggiornato, `PROMPT.md` riscritto per F3.
- Riferisci cosa è verificato e cosa no, poi fermati per l'ok dell'utente.
