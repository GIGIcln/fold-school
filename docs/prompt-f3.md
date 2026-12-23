> Messo da parte il 23/12/2026: prima si fa la migrazione a Tauri descritta in `PROMPT.md`. Alla fine torna in `PROMPT.md`, con stato di partenza, avvio e trappole aggiornati.

# Prossimo passaggio: F3, lezioni 3-8, coach e bot con profili

Consigliati: Opus 5.6, effort alto. Lavora in questa cartella. È una fase grande: il piano può dividerla in più consegne.

## Obiettivo

L'utente completa le lezioni da "Matematica" a "Testa e soldi", gioca contro bot riconoscibili e riceve dal coach consigli con i numeri. Le statistiche rimandano alla lezione giusta. Tutto offline, in italiano.

## Da leggere prima

1. `SPEC.md`: scelte di prodotto già decise.
2. `docs/plans/2026-12-23-f2-lezioni-e-tavolo.md`: decisioni e architettura di F2. `docs/fonti.md`: fonti usate.
3. `src/course/exercises.ts`, `la-mano.ts`: come si scrive una lezione. `src/table/controller.ts`, `src/bots/simple.ts`: dove entrano coach e bot.

## Stato di partenza

- Ultimo commit di codice: `21ddbdd`. 203 test su 203, tipi e build senza errori.
- Provati nel browser, in gran parte con uno script che clicca i comandi veri: lezioni 1-2 complete, ripasso, 11 mani a 2, 6 e 9 posti, riavvio, server spento a metà.
- Un revisore Claude indipendente ha riletto tutti i testi di `ea5da5f`, visto a occhio i 16 passi e 12 domande su 35 e provato primo avvio, esportazione, uso offline e ripasso su due giorni (orologio spostato). Un secondo revisore ha ricontrollato le correzioni fino a `2cb3661` e guardato le altre 23 domande. Errori confermati corretti.
- Aperti, minori: ricaricare la pagina a metà mano o a metà verifica le fa ricominciare; dopo "Avanti" il fuoco torna in cima; una virgola può andare a capo dopo un termine del glossario; 9 posti non stanno in 375 px.
- Non verificati: le correzioni dopo la seconda revisione (`2cb3661..21ddbdd`) le ha provate solo chi le ha scritte, Safari e Firefox, Node 24 e 25, lettore di schermo, regole cash dei casinò italiani.
- F2 approvata dall'utente il 23/12/2026. F3 parte solo con il suo ok.

## Decisioni già prese

- Bui 1/2, 200 fiches; i bot ricomprano subito, l'utente sceglie; nessun posto vuoto. Dopo il riavvio la sessione al tavolo riparte da zero.
- Verifica: 10 domande, superata con 8. Un errore esce dal ripasso dopo due risposte giuste in giorni diversi.
- Grafica "sala da gioco, di giorno"; giallo solo per ciò che tocca all'utente. Coach a destra del tavolo.
- Coach a tre modalità, come in `SPEC.md`. Tabelle preflop con fonte e chiamate "baseline semplificata".
- Git: piccoli commit locali, nessun push.

## Da chiedere all'utente

- Rake al tavolo: se applicarlo e quanto, dopo averlo verificato su fonti.
- Quali profili di bot, e se il tavolo li mostra o li fa indovinare.

## Trappole

- Partita, mazzo e bot vivono nel worker: a React arriva solo `PlayerView`. Anche il coach deve partire da lì.
- Le risposte degli esercizi si calcolano con il motore. I testi vanno riletti uno per uno: i test non vedono una spiegazione sbagliata.
- Una scena può svelare la risposta: in F2 lo facevano gli stack. Vedi `hideBets` e `positions`.
- Ogni termine inglese ha il rimando al glossario alla prima comparsa (`course.test.ts`).
- Con un side pot una sola percentuale non basta. `improvingOuts` dice cosa migliora, non cosa vince. Prezzo di un call: `callTerms`.
- `mani.json` conserva mazzo e azioni: `replay` ricostruisce ogni decisione. Se cambi il motore, le mani vecchie devono restare rigiocabili.
- Un esercizio rinominato sparisce dal ripasso dell'utente (resta solo nel file): non cambiare gli id senza motivo.
- Prova sempre con `LEARNPOKER_DATI` su una cartella a parte: i progressi veri sono dell'utente.

## Come lavorare

1. `writing-plans` per il piano in `docs/plans/`; decisioni nuove prima del codice.
2. TDD per coach, bot e statistiche. Se `test-driven-development` e `verification-before-completion` non sono richiamabili, leggi i file in `~/.claude/skills/`.
3. `frontend-design` per l'interfaccia. Proponi `verify-agent` per matematica e consigli del coach.

## Chiusura

- `npm run verifica` senza errori; lezioni, coach nelle tre modalità e statistiche provati nel browser.
- README aggiornato, `PROMPT.md` riscritto per F4.
- Riferisci cosa è verificato e cosa no, poi fermati per l'ok dell'utente.
