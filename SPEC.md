# Prompt: Fold School

## Obiettivo

Costruisci in questa cartella un programma/gioco che mi porti da **zero assoluto** a saper giocare a **Texas Hold'em No-Limit** in un casinò dal vivo. Non so niente: nemmeno le regole, l'ordine dei punti o il significato di "buio". Alla fine del percorso devo poter sedermi a un tavolo cash, poi a un torneo, sapendo cosa succede, cosa fare e perché.

## Scelte già fatte

- App per Mac con Tauri: finestra propria, tutto in locale, il più leggera possibile. Interfaccia web dentro l'app.
- Interfaccia e spiegazioni in italiano. I termini del tavolo restano in inglese (fold, call, raise, flop, pot odds…), spiegati alla prima comparsa e raccolti in un glossario consultabile ovunque.
- Due parti collegate: un **corso a livelli** con esercizi e un **tavolo di gioco contro bot** con coach.
- Prima il **cash game**, poi un modulo **tornei**.
- Coach di base a regole e calcoli, offline e gratis. Coach IA via Claude API **spento di default**, attivabile dalle impostazioni. Senza API key l'app deve funzionare al 100%.
- Solo fiches finte: nessun soldo vero, account o gioco online.
- Comandi con clic, tastiera opzionale. Niente gesti.

## Cosa deve insegnare

Parti dal presupposto che ogni concetto sia nuovo. Ogni lezione: spiegazione breve, esempio visuale con carte, esercizio interattivo, verifica. Si passa al livello successivo superando la verifica, ma posso comunque saltare.

1. **Basi**: mazzo, obiettivo del gioco, classifica dei punti, kicker, pareggi, "le 5 carte migliori su 7".
2. **La mano**: dealer button, bui, ante, posizioni, preflop/flop/turn/river/showdown, azioni possibili e dimensioni legali delle puntate, all-in, side pot.
3. **Matematica**: combinazioni, outs, probabilità, pot odds, implied odds, equity, EV, varianza. Con il calcolo passo passo e le scorciatoie mentali usabili al tavolo.
4. **Preflop**: mani iniziali per posizione, open, limp, 3-bet, difesa dei bui.
5. **Postflop**: lettura del board, c-bet, value bet, bluff e semi-bluff, pot control, sizing, range dell'avversario.
6. **Avversari**: tipi di giocatore (tight/loose, passivo/aggressivo), adattamento, tell con la loro reale affidabilità.
7. **Casinò dal vivo**: comprare le fiches, sedersi, cosa fa il dealer, rake, annunciare le puntate, string bet, etichetta, errori tipici del principiante.
8. **Testa e soldi**: bankroll, tilt, limiti di perdita. Di' chiaramente che la maggior parte dei giocatori perde, anche per via del rake.
9. **Tornei**: struttura e livelli, stack in big blind, ante, push/fold, bolla, ICM, differenze rispetto al cash.

Questo è lo scheletro: se manca qualcosa di importante, proponilo.

## Tavolo e coach

- Tavolo da 2 a 9 posti (6 di default), con bot di profili diversi e riconoscibili. I bot decidono solo con le informazioni che avrebbe un giocatore: non vedono le mie carte né il mazzo.
- Coach a tre modalità: **guidata** (suggerisce prima della mia mossa e spiega), **feedback** (commenta dopo), **silenziosa** (commenta a fine sessione).
- Ogni consiglio mostra i numeri calcolati dal motore (equity, pot odds, outs) e le assunzioni sul range avversario, non frasi generiche.
- Distingui una decisione buona da un risultato fortunato.
- Revisione delle mani giocate e statistiche di progresso, con i punti deboli che rimandano alla lezione giusta.
- Possibilità di allenare situazioni specifiche (es. solo draw al flop, solo difesa del big blind).

## Correttezza (prioritaria)

Un errore nelle regole o nella matematica mi insegnerebbe una cosa sbagliata.

- Motore di gioco separato dall'interfaccia, con seed per riprodurre le mani e test automatici su: kicker e pareggi, scala A-2-3-4-5, split pot e fiche dispari, side pot con più all-in, min-raise, all-in incompleto che non riapre l'azione, ordine dei bui in heads-up, conservazione delle fiches.
- Probabilità ed equity: calcolate dal codice, non scritte a memoria, e controllate con test contro valori noti di una fonte citata.
- Tabelle preflop: indica la fonte e presentale come **baseline semplificata**, non come GTO.
- Regole di sala che cambiano da casinò a casinò (es. rake, string bet): verificale su fonti e segnala le varianti.

## Coach IA

Prima di scegliere modello o API, leggi la skill `claude-api` e la documentazione ufficiale. L'API key non va mai nel codice, in git o nel bundle del browser: proponi come inserirla e conservarla. Il coach IA riceve i numeri dal motore e li spiega, non li ricalcola, e non vede carte che io non vedo. Mostra una stima del costo e consenti di spegnerlo.

## Come lavorare

1. Prima di scrivere codice, presentami: stack proposto (il più semplice che regge), dove salvare i progressi, struttura del progetto e piano. Fermati per il mio ok.
2. Poi procedi per fasi, ognuna giocabile e verificata:
   - **F1** motore di gioco e test;
   - **F2** lezioni 1-2 e tavolo giocabile contro bot semplici;
   - **F3** lezioni 3-8, coach a calcoli, bot con profili, statistiche;
   - **F4** tornei;
   - **F5** coach IA;
   - **F6** temi e altre impostazioni.
3. A fine fase: dimmi cosa hai verificato e come, cosa no, come provarla, e aspetta il mio ok. Prova l'interfaccia nell'app vera, non solo con i test.
4. Spiega il layout a parole; bozzetti solo se te li chiedo.

## Skill da usare

- Punto 1 (piano): `writing-plans`; per eseguire le fasi, `executing-plans`. Le scelte di prodotto qui sopra sono già decise, non riaprirle.
- Motore, regole e calcoli: `test-driven-development`.
- Interfaccia: `frontend-design` (installata in questa cartella). I bozzetti restano solo su mia richiesta.
- Chiusura di ogni fase: `verification-before-completion`.
- Motore e matematica: propormi una revisione con `verify-agent`.
- F5: `claude-api`.

## Finito quando

Partendo da zero riesco a completare il corso, giocare una sessione cash e un torneo contro i bot, capire ogni consiglio del coach e installare e aprire l'app seguendo il README.
