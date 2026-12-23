# Prossimo passaggio: app Mac leggera con Tauri, poi repo pubblica

Consigliati: Opus 5.6, effort alto. Lavora in questa cartella. Viene prima di F3, che aspetta in `docs/prompt-f3.md`. Si parte solo con l'ok dell'utente.

## Obiettivo

LearnPoker diventa un'app per Mac il più leggera possibile, con l'interfaccia di oggi. Un estraneo la scarica da GitHub, la installa e la usa senza Node, Rust o terminale. Regole, lezioni e grafica non cambiano.

## Da leggere prima

1. `SPEC.md`, `README.md`, `docs/plans/2026-12-23-f2-lezioni-e-tavolo.md`.
2. Ciò che si sostituisce: `scripts/avvia.mjs`, `src/server/server.ts`, `src/server/store.ts` e i loro test.
3. Chi chiama il server: `src/web/useProgress.ts`, `src/web/table.worker.ts`, `src/web/pages.tsx` (Revisione ed esportazione).
4. Documentazione Tauri v2: [prerequisiti](https://v2.tauri.app/start/prerequisites/), [dimensione](https://v2.tauri.app/concept/size/), [firma](https://v2.tauri.app/distribute/sign/macos/), [DMG](https://v2.tauri.app/distribute/dmg/), [GitHub Actions](https://v2.tauri.app/distribute/pipelines/github/).

## Stato di partenza

- Ultimo commit di codice: `21ddbdd`. Il 23/12/2026: 203 test su 203, tipi e build senza errori.
- Peso misurato: `node_modules` 82 MB, server Node circa 85 MB di RAM (browser escluso), interfaccia compilata 0,3 MB.
- Rust non risulta installato, Xcode sì. Nessun remote. La cartella dei progressi dell'utente è vuota.
- Non misurato: peso e RAM di Tauri con questa app. Aperti da F2: vedi `docs/prompt-f3.md`.

## Decisioni già prese

- Tauri v2 con l'interfaccia React e il motore TypeScript attuali. Rust fa solo finestra, file ed esportazione. Niente riscrittura del motore, niente server o porta locale.
- "Leggera": niente Node per usarla, app sotto 15 MB, RAM misurata prima e dopo.
- Solo Mac Apple Silicon. `.dmg` nelle Releases, creato da GitHub Actions, con firma ad hoc gratuita; niente Apple Developer per ora. Si può anche compilare da sorgente.
- Licenza MIT, storia git conservata. `SPEC.md` e i piani diventano pubblici; `tmp/` e `.claude/` restano fuori.

## Fase 1: l'app

1. **Prova minima, su un branch.** Chiedi l'ok per installare Rust. Metti l'interfaccia attuale in Tauri quanto basta per aprire una lezione e giocare una mano, anche senza salvare. Misura in build release la dimensione del `.app` e la RAM totale, a parità di schermata, contro server più scheda di Safari.
   Crea anche il `.dmg` con firma ad hoc, servilo da localhost e fallo scaricare e aprire all'utente con Safari: annota i passaggi esatti del primo avvio.
   **Stop:** riporta numeri e passaggi. Se l'app supera 15 MB, la RAM non cala o macOS non offre "Apri comunque", decide l'utente.
2. **Piano** in `docs/plans/` con `writing-plans`, poi ok dell'utente.
3. **Migrazione**, TDD. Restano garantiti: scrittura atomica, file illeggibile messo da parte, aggiornamenti contemporanei non persi, mano salvata una sola volta e solo se il motore la rigioca, esercizi spariti ignorati ma conservati, `LEARNPOKER_DATI`. Stessa cartella e stesso formato dei file.
4. **Pulizia:** via server e avvio Node solo quando i loro test hanno un equivalente. Aggiorna i messaggi che citano `npm start` o il terminale (`App.tsx`, `PlayPage.tsx`) e il README.

**Stop** per l'ok dell'utente, con `PROMPT.md` riscritto per la fase 2.

## Fase 2: la pubblicazione (da dettagliare alla fine della fase 1)

- Ricontrolla tutta la storia: segreti, dati personali, percorsi. Poi `.gitignore`, `LICENSE`, README per estranei, avvisi di licenza delle dipendenze nell'app.
- Verifica se si possono ridistribuire i dati copiati dalle fonti in `equity.test.ts` ed `exact-equity.test.ts`.
- GitHub Actions esegue le verifiche e prepara una release in bozza. Prima di pubblicarla, l'utente la prova da terzo: scarica con il browser, installa e apre seguendo solo il README.
- Serve un ok separato per creare la repo pubblica, per il primo push e per pubblicare la release.

## Da chiedere all'utente

- Con il piano della fase 1: identificatore dell'app e versione minima di macOS.
- Prima della fase 2: nome della repo; se rendere pubblici anche `CLAUDE.md`, `PROMPT.md`, `docs/prompt-f3.md` e `skills-lock.json`. I primi due sono già nella storia git: toglierli dall'ultima versione non li nasconde.

## Trappole

- La RAM di Tauri sta anche nei processi WebKit, separati da quello dell'app: contali, o la misura è falsa.
- `table.worker.ts` salva con `fetch` dal worker. Verifica se da lì i comandi Tauri sono raggiungibili; altrimenti il salvataggio passa dalla pagina. `createTable` riceve già `save` dall'esterno: il controller non va toccato.
- Mazzo e carte coperte restano nel worker: a React arriva solo `PlayerView`.
- Nella WebView verifica: worker come modulo, `crypto.randomUUID`, CSP, compatibilità con la versione minima di macOS da dichiarare. L'esportazione oggi è un link `download`: serve un salvataggio vero.
- Chiudere la finestra non deve perdere mani finite o progressi in coda.
- `src/course` importa da `src/server/progress.ts`: è logica pura, non va cancellata con il server.
- Le regole di auto mode bloccano il push su `main`: non aggirarle, quel comando lo lancia l'utente.
- Usa sempre `LEARNPOKER_DATI` su una cartella a parte. `.claude/launch.json` indica la porta 5173, l'app di oggi usa 4747.

## Skill

- **Fase 1:** `writing-plans` per il piano, `test-driven-development` per la migrazione, `systematic-debugging` per i problemi della WebView, `verification-before-completion` a ogni chiusura. Se non sono richiamabili, leggi i file in `~/.claude/skills/`.
- **Prove nell'app vera:** serve il controllo del computer; il browser integrato non pilota la finestra di Tauri.
- **Fase 2:** `open-sourcing`, installata in questa cartella. Le decisioni qui sopra prevalgono sui suoi consigli (licenza MIT, non Apache). Applica solo ciò che serve a questo progetto. Cerca i segreti con l'output oscurato (`gitleaks git --redact .`; installare gitleaks richiede l'ok). Impostazioni di GitHub, tag e push solo con l'ok dell'utente.
- **Prima di pubblicare:** proponi `verify-agent` su salvataggi e migrazione.

## Chiusura

- **Fase 1:** `npm run verifica` e test Rust senza errori; nell'app vera, lezioni 1-2, ripasso, mani a 2, 6 e 9 posti, revisione, esportazione e riavvio; uso offline; tabella dei pesi prima e dopo.
- **Fase 2:** prova da utente terzo riuscita, release pubblicata; F3 riportata in `PROMPT.md` e aggiornata.
- Commit piccoli e locali. A ogni stop riferisci cosa è verificato, come, e cosa no.
