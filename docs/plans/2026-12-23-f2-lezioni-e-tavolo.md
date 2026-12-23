# F2: lezioni 1-2 e tavolo nel browser

**Obiettivo:** un principiante assoluto apre l'app con `npm start`, completa "Basi" e "La mano" e gioca una sessione cash contro bot semplici. Tutto offline, in italiano, con i progressi salvati.

**Metodo:** TDD per tavolo, salvataggi, server ed esercizi. Interfaccia provata nel browser. Un commit locale per ogni passo.

## Decisioni dell'utente

Approvate dall'utente il 23/12/2026.

| Tema | Decisione |
|---|---|
| Regole del tavolo | Bui 1/2, 200 fiches a testa. I bot a zero ricomprano subito 200; l'utente sceglie se ricomprare o alzarsi. Nessun posto vuoto, quindi il bottone avanza sempre di uno |
| Cosa resta dopo il riavvio | Lezioni, esercizi da ripassare, impostazioni e mani finite. La sessione al tavolo no: si riparte da 200 |
| Verifica di fine lezione | 10 domande, superata con 8. Si può ripetere e si può saltare |
| Ripasso | L'esercizio sbagliato entra subito in Allenamento ed esce dopo due risposte giuste in giorni diversi |
| Sezioni e pannello prima di F3 | Allenamento = ripasso; Revisione = elenco delle mani con lo svolgimento; Progressi = lezioni ed esportazione. A destra del tavolo i fatti (punto, costo, mosse possibili), senza consigli né percentuali |
| Grafica | Sala da gioco, di giorno: pagina chiara grigio-azzurra, panno blu petrolio come unica grande superficie di colore, giallo fiche solo per ciò che tocca all'utente. Titoli stretti e forti come i cartelli dei tavoli, testo in Avenir Next. Le lezioni usano lo stesso panno e le stesse carte del tavolo |

L'ante si spiega nella lezione 2 ma al tavolo non c'è: era già rimandato a F4 dal piano di F1.

## Vincoli

- `SPEC.md` non si modifica. Coach, statistiche, profili dei bot e lezioni 3-8 sono F3.
- L'interfaccia riceve solo `PlayerView`, mai `HandState`.
- Il server ascolta solo su `127.0.0.1:4747` e rifiuta Host e Origin diversi dal proprio.
- Nessuna risorsa da Internet durante l'uso: caratteri di sistema del Mac, niente CDN.
- Dipendenze nuove: `react`, `react-dom`, `vite`, `@vitejs/plugin-react` e i tipi di React. Nient'altro.
- Clic per tutto, tastiera facoltativa, niente gesti.
- Le risposte giuste degli esercizi le calcola il motore. Dove non si può, un test le confronta con il motore.

## Architettura

- **Un Web Worker possiede la partita.** Tiene `HandState` e bot e manda all'interfaccia solo `PlayerView`: l'equity dei bot non blocca la pagina e il mazzo non arriva mai a React.
- **Il server fa poco:** file statici compilati e API dei progressi. Il client manda aggiornamenti piccoli e il server li applica, così due schede non si cancellano a vicenda. Scrittura su file temporaneo e poi rename. Un file illeggibile viene messo da parte, non sovrascritto.
- **Le mani si salvano rigiocabili:** configurazione, mazzo e azioni. F3 potrà ricostruire ogni decisione. La Revisione le mostra passando da `viewFor`.
- **La logica sta in file `.ts`** senza React, provati con `node --test`. I `.tsx` disegnano e basta.

## Moduli

| File | Interfaccia pubblica | Test |
|---|---|---|
| `src/table/session.ts` | `createSession`, `nextHand`, `act`, `rebuy`, `record`, `replay` | `session.test.ts` |
| `src/table/reveal.ts` | `revealSteps(before, after)`: viste intermedie tra due azioni | `reveal.test.ts` |
| `src/table/controller.ts` | `createTable({ emit, wait, save, ... })`, messaggi `TableCommand` e `TableUpdate` | `controller.test.ts` |
| `src/table/facts.ts` | `positionName`, `betSizes`, `moveFacts` | `facts.test.ts` |
| `src/course/stage.ts` | `setup`, `play` (spostati da `test/helpers.ts`): scene vere del motore con carte scelte | test esistenti |
| `src/course/exercises.ts` | tipi `Exercise`, `Answer`; `grade`, `solution`, `pickQuiz` | `exercises.test.ts` |
| `src/course/basi.ts`, `la-mano.ts`, `glossary.ts`, `index.ts` | contenuti come dati | `course.test.ts` |
| `src/server/progress.ts` | `emptyProgress`, `parseUpdate`, `applyUpdate`, `dueToday` | `progress.test.ts` |
| `src/server/store.ts` | `openStore(dir, file, isValid, empty)`: lettura, scrittura atomica, file illeggibili | `store.test.ts` |
| `src/server/server.ts` | `createApp({ dataDir, staticDir, known })`; tipi delle risposte in `replies.ts` | `server.test.ts` |
| `scripts/avvia.mjs` | `npm start` | prova manuale |
| `src/web/` | React: Corso, Tavolo, Allenamento, Revisione, Progressi, glossario; worker del tavolo | browser |

## Passi

Ognuno: test che fallisce, codice minimo, `npm run verifica`, commit.

1. **Sessione al tavolo.** Bottone che avanza di uno, ricompra dei bot, ricompra dell'utente solo su richiesta, fiches conservate, mano registrata e rigiocata identica, a 2, 6 e 9 posti.
2. **Ritmo e fatti del tavolo.** Le puntate restano visibili prima che esca la street; con tutti all-in le carte comuni escono una street alla volta. Puntate rapide sempre legali. Il motivo quando non si può rilanciare.
3. **Progressi e server.** Regola 8 su 10, ripasso in due giorni diversi, file illeggibile messo da parte, richieste con Host o Origin estranei rifiutate, mano non valida rifiutata.
4. **Esercizi e lezione "Basi".** Mazzo, obiettivo, due carte più cinque, classifica, kicker, pareggi.
5. **Lezione "La mano" e glossario.** Bottone, bui e ante, posizioni, street, azioni, dimensioni legali, all-in e side pot, showdown. Ogni termine inglese è spiegato alla prima comparsa e sta nel glossario: lo controlla un test.
6. **Interfaccia e `npm start`.** `verifica` copre anche i tipi dell'interfaccia e la build.
7. **Prova nel browser** su una cartella di dati separata (`LEARNPOKER_DATI`), per non lasciare all'utente lezioni già completate. Poi README e `PROMPT.md` per F3.

## Criteri di chiusura

- `npm run verifica` e build senza errori.
- Nel browser, passando dall'interfaccia vera: lezioni 1-2 completate, almeno 10 mani a 2, 6 e 9 posti, progressi presenti dopo il riavvio.
- README aggiornato, `PROMPT.md` riscritto per F3, stop per l'ok dell'utente.
