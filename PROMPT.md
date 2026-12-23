# Prossimo passaggio: fase 2, la repo pubblica

Consigliati: Opus 5.6, effort alto. Lavora in questa cartella. Viene prima di F3, che aspetta in `docs/prompt-f3.md`. Si parte solo con l'ok dell'utente.

## Obiettivo

Un estraneo scarica LearnPoker da GitHub, la installa e la usa seguendo solo il README. La repo è pubblica, con licenza MIT e senza segreti né dati personali. Il `.dmg` lo costruisce GitHub Actions.

## Stato di partenza

- Branch `app-mac`, non ancora unito a `main`. Ultimo commit di codice: `9bbd445`. Nessun remote.
- Verificato il 23/12/2026: 209 test su 209, 8 test Rust su 8, app da 3,3 MB, 88 MB di RAM al tavolo, nessuna porta aperta. Prove nell'app e pesi: "Esito della migrazione" nel piano.
- Non verificato: le lezioni per intero nella build finale (lo sono in quella di debug), uso con la rete spenta, macOS prima della 27.3, primo avvio della build finale scaricata da un browser, scorciatoie ⌘Q e ⌘W dalla tastiera.

## Da leggere

1. `SPEC.md`, `README.md`, `docs/plans/2026-12-23-app-mac-tauri.md`, `docs/fonti.md`.
2. `src-tauri/tauri.conf.json`, `package.json`, `.gitignore`.
3. Tauri v2: [GitHub Actions](https://v2.tauri.app/distribute/pipelines/github/), [firma](https://v2.tauri.app/distribute/sign/macos/).

## Decisioni già prese

- Licenza MIT. Storia git conservata. `SPEC.md` e i piani diventano pubblici; `tmp/` e `.claude/` restano fuori.
- Solo Apple Silicon, macOS 15 o successivo, firma ad hoc, niente Apple Developer. Identificatore `io.github.gigicln.learnpoker`.
- Release in bozza da GitHub Actions. Prima di pubblicarla la prova l'utente, da terzo.

## Da chiedere all'utente

- Unire `app-mac` a `main`, e quando.
- Se va bene che una seconda copia aperta mostri un avviso e non salvi, invece di chiudersi come diceva il piano.
- Nome della repo.
- Se rendere pubblici `CLAUDE.md`, `PROMPT.md`, `docs/prompt-f3.md` e `skills-lock.json`. I primi tre sono già nella storia git: toglierli dall'ultima versione non li nasconde.
- Un ok separato per ciascuno: installare gitleaks, creare la repo, primo push, pubblicare la release.

## Lavoro

1. Ricontrolla tutta la storia: segreti, dati personali, percorsi (`gitleaks git --redact .`).
2. Verifica se si possono ridistribuire i dati copiati dalle fonti in `equity.test.ts` ed `exact-equity.test.ts`.
3. `LICENSE`, `.gitignore`, README per estranei, avvisi di licenza delle dipendenze dentro l'app.
4. GitHub Actions: verifiche, test Rust, release in bozza con il `.dmg`.
5. Proponi `verify-agent` su salvataggi e migrazione.

## Trappole

- L'app compilata su questo Mac contiene percorsi `/Users/<nome>/.cargo/…`: si distribuisce solo quella di GitHub Actions, dopo averla controllata con `strings`.
- La firma ad hoc cambia a ogni build: un aggiornamento può richiedere di nuovo "Apri comunque". Provalo e scrivilo nel README.
- Annota il testo esatto dell'avviso del primo avvio: finora manca.
- Rust non è nel PATH: `. ~/.cargo/env`. `src-tauri/target` occupa oltre 3 GB e si può cancellare.
- Il push su `main` è bloccato dalle regole di auto mode: lo lancia l'utente.
- Prove sempre con `open -n --env LEARNPOKER_DATI=/cartella/di/prova <app>`: controlla la cartella in Progressi prima di giocare.

## Difetti noti, già in F2

- Al tavolo, il posto o la velocità scelti diventano bianco su bianco mentre il puntatore ci sta sopra: in `style.css` la regola `button:hover` vince su `.choices [aria-pressed='true']`.

## Skill

`open-sourcing` (valgono le decisioni qui sopra: MIT, non Apache), `verification-before-completion` a ogni chiusura.

## Chiusura

- Prova da utente terzo riuscita: scaricata dal browser, installata, aperta, usata con la rete spenta.
- Repo e release pubblicate, ognuna con il suo ok.
- F3 riportata in `PROMPT.md` e aggiornata: non c'è più un server e i dati stanno in `src/data`.
- **Stop** lì: F3 parte solo con l'ok dell'utente.
