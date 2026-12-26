# F3: lezioni 3-8, coach e bot con profili

**Stato:** approvato dall’utente il 25/12/2026, con le proposte P1-P6. Otto consegne, ognuna con il suo ok. **F3 chiusa dall’utente il 26/12/2026**, a `56fecb8`: vedi "Esito" in fondo. Merge, push e release `v0.3.0` non ancora autorizzati.

**Obiettivo:** l'utente completa le lezioni da "Matematica" a "Testa e soldi", gioca contro quattro tipi di bot riconoscibili e riceve dal coach consigli con i numeri. Le statistiche rimandano alla lezione giusta. Tutto offline, in italiano.

**Metodo:** otto consegne in sequenza, senza sub-agent per il codice. TDD per motore, bot, coach, statistiche. Piccoli commit locali sul branch `f3`, creato da `main`. Dopo ogni consegna: build, prova nell'app vera, resoconto e **stop per l'ok dell'utente**.

## Stato di partenza (controllato il 25/12/2026)

- `main` a `e257f40`, uguale su GitHub. Release `v0.2.0` pubblicata, dal commit `1111ad0`; `e257f40` cambia solo il README.
- `npm run verifica`: 212 test su 212, tipi e build ok. `npm run test:rust`: 8 su 8.
- Non riprovato oggi: l'app installata dal `.dmg`.

## Decisioni dell'utente (25/12/2026)

| Tema | Decisione |
|---|---|
| Rake al tavolo | 5%, massimo 10 fiches (5 big blind), sempre attivo |
| Profili dei bot | Quattro: roccia, calling station, solido, maniaco |
| Mostrarli | Lo sceglie l'utente quando si siede. Se sono nascosti, si vede solo quanto spesso ogni bot entra e rilancia; i profili si scoprono quando ci si alza. Cambiano posto a ogni sessione |
| Difetti noti | Cinque su sei prima di F3. Resta fuori la ripresa di una mano o di una verifica a metà |

## Proposte approvate con il piano

| # | Proposta | Perché |
|---|---|---|
| P1 | Il rake segue Sanremo nei dettagli: arrotondato per difetto, niente se la mano finisce prima del flop, niente sui piatti divisi, prima dal main pot e poi dai side pot. Non si applica la soglia dei 60 € sotto cui Sanremo non lo prende | La soglia è in euro fissi e il documento non dice a quali bui si riferisce. A Mendrisio non risulta |
| P2 | Le tabelle preflop le scriviamo noi, semplificate, e un test le confronta con le percentuali di PokerSkill. Non si copiano le sue liste | Il sito riporta "All rights reserved" e la nostra repo è pubblica con licenza MIT |
| P3 | Il coach parte in modalità guidata | L'utente parte da zero |
| P4 | Il giudizio del coach si salva insieme alla mano, in un campo facoltativo di `mani.json` | Se le regole del coach cambiano, le statistiche passate non cambiano da sole. Le mani vecchie restano valide, senza giudizio |
| P5 | L'allenamento su situazioni specifiche (draw al flop, difesa del big blind) entra in F3 | `SPEC.md` lo chiede ma non dice in quale fase. Usa il coach, quindi viene dopo |
| P6 | Una sola release pubblica alla fine di F3 (`v0.3.0`), con ok separato | Ogni consegna si prova con una build locale |

## Fonti

Consultate il 25/12/2026. Vanno in `docs/fonti.md` con la consegna che le usa.

### Rake e regole di sala

| Fonte | Cosa dice | Limiti |
|---|---|---|
| [Regolamenti dei giochi, Casinò di Sanremo](https://trasparenza.comune.sanremo.im.it/downloadArchivio.php/sanremo/utente2668/Regolamenti%20Giochi%20Casino%20Sanremo.pdf?gtp=1&file=sanremo/utente2668/Regolamenti+Giochi+Casino+Sanremo.pdf), sezione "Texas Hold'em Poker Cash" | Rake "solitamente" del 5% con un massimo (cap). Difetto all'euro. Niente prima del flop, sotto 60 € e sui piatti divisi. Le puntate non viste non contano. L'esempio con 1.300 € di piatto arriva a 30 € | PDF del febbraio 2020. Il cap non è scritto: 30 € si ricava dall'esempio. La direzione può cambiarlo |
| [Volantino poker, Casinò Admiral Mendrisio](https://mendrisio.admiral.ch/wp-content/uploads/2023/10/Flyer-Poker-Digital-ITA.pdf) | 2/5: 5%, massimo 25 €, buy-in 200-1.000 €. 5/10: 2,5%, massimo 50 €. 10/20: 2,5%, massimo 75 € | Ottobre 2023. La tabella è scritta accanto alla sigla PLO: che valga anche per l'Hold'em è un'inferenza |
| [Tio.ch, chiusura della poker room di Mendrisio](https://www.tio.ch/ticino/attualita/1956222/poker-ruiu-mendrisio-marketing-casino-gioco-room-anni-azienda-admiral) | Ultimo giorno: 30 novembre 2026 | Letta da un agente. Il sito del casinò elenca ancora i tavoli cash: pagina non aggiornata |
| [Assopoker, sala PokerStars di Campione](https://www.assopoker.com/poker-live/pokerstars-campione/) | Cash tutti i giorni, con orari. Aggiornata il 21/12/2026 | Bui, buy-in e rake non indicati. [campione.poker](https://campione.poker/) scrive "Cash tables are not yet opened": non si capisce se non hanno mai aperto o se in quel momento erano chiusi |
| [CasinoRating, Casinò Lugano](https://casinorating.ch/en/casinos/casino-lugano/) | Nessun tavolo cash, solo Ultimate Texas Hold'em contro il banco. Dicembre 2026 | Fonte non ufficiale |
| PokerStars.it: [rake](https://www.pokerstars.it/poker/room/rake), [tempo per agire](https://www.pokerstars.it/poker/faq), [strumenti vietati](https://www.pokerstars.it/poker/room/policy-di-utilizzo) | Hold'em 1/2: 5,5%, massimo 1,50 € in 2, 2,50 € in 3-4, 3,50 € da 5 in su; 0,01/0,02: 5,5%, massimo 2 € da 5 in su. Niente rake senza flop. Cash: 10 secondi più il time bank. Vietati i consigli in tempo reale, ammesse semplici tabelle di mani iniziali | Pagine senza data: ricontrollare il rake prima della release. Regolamento Hold'em e contratto di conto non letti (i PDF non si aprono). Che le string bet non esistano online è un'inferenza |

Costo misurato con i bot di oggi, 1.500 mani simulate: 5% con massimo 10 costa circa 4,6 big blind ogni 100 mani a testa in 6 posti e 5,3 in 9. Con i profili nuovi il numero cambierà e va rimisurato.

**Rimisurato con i quattro profili (consegna 4):** 15,4 ± 0,2 big blind ogni 100 mani a testa in 6 posti (20.300 mani) e 11,9 ± 0,2 in 9 (15.400), in sessioni da 50 mani con 200 fiches a testa e solo bot al tavolo. Con lo stesso metodo i bot vecchi danno 5,2 in 6 posti e 4,9 in 9. Il costo sale perché i profili giocano piatti più grandi: il rake dipende dal piatto. È una media tra tutti: chi entra in poche mani paga meno.

Conseguenza per l'utente: **Mendrisio, la sala più vicina, non ha più il poker.** La più vicina con tavoli cash sembra Campione, da confermare al telefono. La lezione 7 non scrive quali sale sono aperte, perché invecchierebbe: dà le domande da fare prima di andare.

Le regole di Sanremo confermano ciò che il motore fa già su fiche dispari, all-in incompleto e chi mostra per primo. Aggiungono materiale per la lezione 7: una sola fiche senza parlare è un call, regola del 50% sulle puntate sbagliate, puntata in un solo movimento, dichiarazione vincolante anche fuori turno se nessuno rilancia prima, niente telefono, solo italiano o inglese al tavolo, un minuto per decidere quando viene chiamato il tempo.

### Preflop

- [PokerSkill, opening ranges](https://www.pokerskill.com/charts/opening-ranges/) e [3-bet](https://www.pokerskill.com/charts/3bet-ranges/), 22/12/2026, 100 big blind. Le percentuali dichiarate tornano con le liste: UTG 16,4, HJ 22,3, CO 28,2, BTN 42,4, SB 33,0; a 9 posti EP 10,6 e MP 14,8; difesa del big blind contro il bottone 52,3. Le ho ricalcolate tutte. Il sito non dice quale solver usa né con quale rake.
- [Card Player](https://www.cardplayer.com/online-poker/starting-hands-in-texas-holdem) è **scartata**: dichiara il 48% per il bottone, ma la sua lista ne vale il 22,8%.
- Mancano: difesa del big blind contro le altre posizioni, 3-bet in quasi tutte le combinazioni, tavolo a due.

### Risultati dei giocatori e tell

- [Potter van Loon e altri, PLOS ONE 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4346402/): 611.484 giocatori online, 2009-2010. Solo il 32% in attivo dopo il rake; senza rake sarebbe stato il 37,5%. Letto da un agente nella sezione dei dati. È online, non dal vivo: il testo lo deve dire.
- [Slepian e altri, 2013, nel resoconto dell'APS](https://www.psychologicalscience.org/news/were-only-human/calling-a-bluff-is-it-all-in-the-arms.html): guardando solo il viso si indovina peggio del caso, guardando le braccia meglio. Un solo studio, clip di due secondi, dimensione dell'effetto non trovata. La lezione non deve dare percentuali.

## Vincoli

- `SPEC.md` non si modifica. Nessuna dipendenza nuova. Rust si tocca solo se una prova lo richiede.
- A React arrivano solo `PlayerView` e messaggi già pronti. Bot e coach ricevono solo `PlayerView`. **Con i profili nascosti il coach non li usa e non li lascia capire.**
- I dati delle versioni già pubblicate devono restare leggibili: ogni campo nuovo in `progressi.json` e `mani.json` è facoltativo, con un valore predefinito in lettura. Oggi `isSettings` è rigido: un campo obbligatorio in più farebbe mettere da parte i progressi di chi aggiorna.
- Le mani senza `rake` si rigiocano senza rake, identiche a prima.
- Gli id degli esercizi esistenti non cambiano.
- Le risposte degli esercizi le calcola il codice. Ogni testo si rilegge uno per uno prima della consegna.
- Ogni termine inglese nuovo ha voce nel glossario e rimando alla prima comparsa.

## Moduli

| File | Contenuto | Consegna |
|---|---|---|
| `src/engine/rake.ts` | `takeRake(pots, rule)` | 1 |
| `src/engine/hand.ts`, `src/table/session.ts`, `src/data/archive.ts` | campo facoltativo `rake` in `HandConfig` e `HandRecord` | 1 |
| `src/course/matematica.ts`, `preflop.ts`, `postflop.ts`, `avversari.ts`, `casino.ts`, `testa-e-soldi.ts` | una lezione per file | 2, 3, 6, 7 |
| `src/strategy/ranges.ts` | notazione, conteggio, tabelle per posizione | 3 |
| `src/web/RangeGrid.tsx` | griglia 13×13 | 3 |
| `src/bots/profiles.ts` | i quattro profili e `profileBot` | 4 |
| `src/table/observe.ts` | quanto spesso ogni posto entra e rilancia | 4 |
| `src/coach/assume.ts`, `advise.ts`, `judge.ts` | range supposti, consiglio, giudizio | 5 |
| `src/web/CoachPanel.tsx` | pannello a destra del tavolo | 5 |
| `src/stats/stats.ts` | numeri e punti deboli dalle mani salvate | 8 |
| `src/training/spots.ts` | mani costruite per una situazione | 8 |

Interfacce condivise tra le consegne:

```ts
// src/engine/rake.ts
export interface RakeRule { percent: number; cap: number }        // al tavolo: { percent: 5, cap: 10 }
/** Trattenuta per ogni piatto, nell'ordine main, side 1, side 2. Zero sui piatti divisi. */
export function takeRake(pots: { amount: number; split: boolean }[], rule: RakeRule): number[]
// HandConfig: rake?: RakeRule      HandResult: rake: number[]

// src/strategy/ranges.ts
export function parseRange(text: string): Combo[]                 // '77+, ATs+, A5s-A2s, KQo'
export function percentOf(range: Combo[]): number                 // su 1.326 combinazioni
export function openRange(seat: number, button: number, seats: number): { range: Combo[]; note: string | null }

// src/bots/profiles.ts
export type ProfileId = 'roccia' | 'station' | 'solido' | 'maniaco'
export function profileBot(view: PlayerView, profile: ProfileId, rng: Rng): Action

// src/coach/advise.ts
export type Move = 'fold' | 'check' | 'call' | 'bet' | 'raise'
export interface Assumption { seat: number; text: string; combos: number; percent: number }
export interface Advice {
  best: Move[]                    // più di una se la differenza è dentro il margine
  okay: Move[]                    // non la prima scelta, ma neanche un errore
  to: number | null               // importo consigliato, se si punta
  basis: 'calcolo' | 'regola'     // EV calcolato, oppure regola pratica
  numbers: { equity: number; error: number; required: number | null; callEv: number | null; pot: number; call: number; rake: number; outs: number | null }
  assumptions: Assumption[]
  why: string[]
  calc: string[]                  // i conti, un passaggio per riga
  topic: Topic                    // collega la decisione a una lezione
}
export type Topic = 'preflop-apertura' | 'preflop-risposta' | 'difesa-bb' | 'prezzo' | 'draw' | 'valore' | 'bluff'
/** `known`: profili solo se l'utente li ha resi visibili. */
export function advise(view: PlayerView, known: (ProfileId | null)[]): Advice

// src/coach/judge.ts
export interface Verdict { action: number; topic: Topic; grade: 'buona' | 'al limite' | 'errore'; cost: number | null; tooBig?: true; best: Move[] }
export function judge(advice: Advice, played: Action, actionIndex: number): Verdict

// HandRecord, campi facoltativi: rake?, profiles?: ProfileId[] (solo se si vedevano), verdicts?: Verdict[]
// Settings, con predefiniti in lettura: coach: 'guidata' | 'feedback' | 'silenziosa' (guidata), showProfiles: boolean (true)
```

## Consegne

Ogni consegna segue lo stesso giro: test che fallisce, codice minimo, `npm run verifica`, commit. Alla fine build e prova con dati separati:

```bash
open -n --env FOLDSCHOOL_DATI="$HOME/fold-school-prova" "src-tauri/target/release/bundle/macos/Fold School.app"
```

### 1. Difetti e rake

1. `style.css`: il pulsante scelto resta leggibile con il puntatore sopra. `button:hover:not(:disabled)` non deve vincere su `[aria-pressed='true']`.
2. `LessonPage.tsx`: dopo "Avanti" e "Domanda successiva" il fuoco va al titolo del passo nuovo, non in cima.
3. `Text.tsx`: la punteggiatura che segue un termine del glossario resta attaccata al termine.
4. Impostazioni del tavolo: due scelte veloci non si annullano. L'aggiornamento manda solo il campo cambiato e lo unisce `applyUpdate`, non la pagina. Test: due aggiornamenti in coda con la prima scrittura che fallisce, poi entrambi presenti.
5. Byte non UTF-8: `openStore` mette da parte il file se il testo contiene U+FFFD, il segno che Rust lascia al posto del byte rovinato. Test: file con un byte non valido dentro una stringa, avviso mostrato e file conservato. Prima si controlla che nessun dato legittimo possa contenere quel segno.
6. `rake.ts`. Test: gli esempi di Sanremo (190 dà 9; 100 + 200 + 1.000 con massimo 30 dà 5, 10, 15); massimo 10; mano finita preflop; piatto diviso; all-in preflop con flop scoperto, che paga; puntata non vista, che non conta.
7. Rake nel motore e nella sessione. Test: fiches dei giocatori più rake costanti su 200 mani; una mano salvata da `v0.2.0` si rigioca con lo stesso risultato; `mani.json` conserva la regola del rake.
8. A fine mano una riga dice quanto è stato trattenuto. Il conto della sessione mostra il rake totale dei piatti vinti dall'utente.

**Da provare:** il puntatore sul posto scelto; una mano vinta dopo il flop con piatto di almeno 20 fiches; una vinta preflop, senza rake; la Revisione di mani vecchie.

### 2. Lezione 3, "Matematica"

Passi: combinazioni (6 per una coppia, 4 suited, 12 offsuit, 1.326 in tutto); outs e outs che non valgono; probabilità esatta e regola del 2 e del 4, con lo scarto tra le due; pot odds; equity; EV; implied odds; varianza.

- I numeri vengono da `src/math/`. Il blocco nuovo `{ steps: string[] }` mostra il calcolo riga per riga.
- `number` riceve `tolerance?: number`. Se l'arrotondamento conta, la domanda dice come arrotondare.
- Il passo sulla varianza simula con seed fisso molte sessioni di un giocatore con lo stesso vantaggio, e mostra quanto si allargano i risultati.
- Almeno 14 domande per la verifica, come nelle altre lezioni. Vale per tutte le lezioni nuove.
- Test: ogni numero nei testi viene da una funzione; la regola del 2 e del 4 non viene mai presentata come esatta.
- Qui si propone `verify-agent` sulla matematica.

**Da provare:** la lezione intera e la verifica.

### 3. Tabelle e lezione 4, "Preflop"

1. **Prima del codice**, ricerca di una fonte per la difesa del big blind contro le altre posizioni e per il tavolo a due. Se non si trova, il coach lì usa equity e prezzo, senza tabella, e lo dice.
2. `parseRange` e `percentOf`. Test: le otto liste di PokerSkill danno le percentuali dichiarate, entro 0,1 punti. Nei test le liste sono citate come controllo; l'app usa le nostre.
3. Tabelle nostre per UTG, HJ, CO, BTN, SB a 6 posti e per le prime posizioni a 7-9. Test: ognuna entro 3 punti dalla fonte; ogni posizione più larga della precedente, tranne lo small blind.
4. Lezione: come si legge un range, perché la posizione conta, quanto rilanciare, limp e perché evitarlo di solito, rispondere a un raise, 3-bet, difesa dei bui. Ogni griglia porta fonte e scritta "baseline semplificata".

**Da provare:** la lezione, la griglia, un termine nuovo nel glossario.

### 4. Bot con profili

| Profilo | Entra nel piatto | Rilancia preflop | Dopo il flop |
|---|---|---|---|
| Roccia | 8-16% | 3-9% | punta solo con punti forti, folda presto |
| Calling station | 45-65% | 2-8% | chiama molto, punta di rado, quasi mai in bluff |
| Solido | 18-28% | 14-22% | punta per valore, qualche bluff, rispetta il prezzo |
| Maniaco | 55-75% | 35-55% | punta e rilancia spesso, anche con poco |

Gli intervalli sono scelte di progetto per renderli distinguibili, a 6 posti; non sono statistiche di giocatori veri. L'app lo dice.

1. Test prima: su 2.000 mani con seed fisso ogni profilo sta nei suoi intervalli e quelli dichiarati separati non si toccano; solo azioni legali; la decisione non cambia se cambiano le carte che il bot non vede; a 2 e 9 posti le mani arrivano in fondo.
2. `profileBot`: tabella preflop allargata o ristretta per profilo, poi equity e soglie proprie. Sostituisce `simpleBot` al tavolo e in `npm run gioca`; `simple.ts` e il suo test si tolgono quando nessuno li usa più.
3. Assegnazione dei profili dal seed della sessione, uno per posto, almeno due diversi se i bot sono due o più. I nomi non dicono il profilo.
4. `observe.ts`: conta dal registro pubblico, mai dal profilo. Sotto 20 mani il tavolo scrive che sono poche.
5. Scelta "Mostra i profili" quando ci si siede. Se è spenta, il worker non li manda alla pagina prima che ci si alzi: test sui messaggi.
6. Si rimisura il costo del rake con i bot nuovi.

**Da provare:** una sessione con profili visibili e una nascosta di almeno 30 mani, provando a indovinare.

### 5. Coach

1. **Range supposti** (`assume.ts`). Preflop: la tabella della posizione di chi apre, allargata o ristretta dal profilo solo se visibile. Dopo il flop, chi punta o rilancia tiene la parte alta del suo range su quel board più i draw; chi chiama perde la parte più debole. Le frazioni sono costanti in un solo posto e si mostrano: "Suppongo che Ada abbia 212 combinazioni, il 16%".
2. **Numeri.** Equity contro quei range con l'errore della simulazione, prezzo da `callTerms`, rake atteso tolto dal piatto, outs. Con più piatti l'EV si calcola piatto per piatto, contro chi lo può vincere.
3. **Consiglio.** Tra call e fold decide l'EV (`basis: 'calcolo'`). Per puntare e rilanciare servirebbe sapere quanto spesso gli altri foldano: il coach usa regole pratiche e lo dichiara (`basis: 'regola'`), senza inventare un EV. Entro 3 punti di equity dal prezzo la decisione è "al limite" e nessuna delle due mosse è un errore. Prima del flop, con più giocatori e fiches ancora da giocare, l'EV del solo call non dice quanto si perde dopo: valgono le regole della lezione 4 (`'regola'`), ma se l'equity è sotto il prezzo di oltre 3 punti decide l'EV (confermato dall'utente il 25/12/2026). In due, dal big blind contro un raise, foldare una mano fuori dalla difesa della lezione non è un errore, anche se il prezzo basterebbe.
4. **Giudizio separato dal risultato.** Il voto nasce prima di sapere come finisce la mano. Se divergono, lo dice: "Decisione buona, risultato sfortunato". Un importo oltre 4 volte quello normale è un errore, anche se puntare andava bene. Contro una sola calling station con il profilo visibile un bluff senza punto né draw è un errore (deciso dall'utente il 26/12/2026): misurato, a ogni street non rende più del check. Con un draw resta accettabile.
5. **Modalità.** Guidata: consiglio prima della mossa. Feedback: commento subito dopo la mossa. Silenziosa: niente durante il gioco, riepilogo quando ci si alza con le decisioni più costose. Si cambia dal tavolo.
6. **Dove gira.** Nel worker, sulla vista del posto dell'utente. Misurato su questo Mac con Node: da 3 a 24 ms per decisione. Va rimisurato nell'app.
7. I giudizi si salvano nella mano e compaiono in Revisione.

Test che devono esserci: il consiglio non cambia se cambiano le carte nascoste o, a profili nascosti, il profilo; stessa vista, stesso consiglio; prezzo ed EV su casi fatti a mano, con rake e senza; all-in con due side pot; con il punto imbattibile al river mai "fold"; una mano vinta con un call sbagliato resta "errore"; le tre modalità mandano i messaggi giusti nel momento giusto.

Qui si propone `verify-agent` sui consigli del coach: è la parte che può insegnare cose sbagliate.

**Da provare:** dieci mani per modalità; un consiglio di cui l'utente rifà i conti a mano.

### 6. Lezioni 5, "Postflop", e 6, "Avversari"

- **Postflop:** leggere il board (asciutto, collegato, accoppiato), c-bet, value bet, bluff e semi-bluff con la frequenza di fold che serve (`puntata / (piatto + puntata)`), pot control, quanto puntare, come si restringe il range di un avversario. Gli esempi usano lo stesso codice del coach, così lezione e consigli non si contraddicono.
- **Avversari:** i due assi, i quattro profili, come cambiare gioco contro ognuno, quante mani servono per farsi un'idea, tell. Sui tell: cosa ha misurato lo studio, cosa non ha misurato, perché le puntate contano più delle facce.
- Test: gli esercizi sull'adattamento danno la stessa mossa del coach con quel profilo visibile.

**Da provare:** le due lezioni, poi una sessione a profili nascosti.

### 7. Lezioni 7, "Casinò dal vivo", e 8, "Testa e soldi"

- **Casinò dal vivo:** lista d'attesa e posto, buy-in, dealer, rake con l'esempio calcolato dal motore, dire la puntata prima di muovere le fiches, string bet, fiche singola, regola del 50%, etichetta, showdown, errori tipici. Dove le sale differiscono il testo dice "a Sanremo (regolamento 2020)" e invita a chiedere. Una scheda finale raccoglie le domande per la sala: bui, buy-in minimo e massimo, rake e cap, orari, valuta, documento.
- Il tavolo dell'app ha bui 1/2; quello che risultava a Mendrisio era 2/5, con almeno 200 €. La lezione traduce in big blind: 200 fiches qui sono 100 big blind, a un 2/5 sono 500 €.
- **Riquadro "E online?"** (chiesto dall'utente il 25/12/2026), in coda alla parte sul rake. Usa i blocchi che ci sono già (un paragrafo e un elenco), senza un tipo nuovo. I conti sul piatto li calcola il codice. Testo:

  > **E online?** Le regole del gioco sono le stesse, il resto cambia. Esempio: PokerStars.it, tavoli 1/2 €, dicembre 2026.
  >
  > - **Rake:** 5,5%, con un massimo di 3,50 € se nella mano entrano almeno cinque giocatori. Su un piatto da 100 € paghi 3,50 €; al tavolo di questa app sarebbero 5 fiches. Ai bui più bassi il massimo è molto più alto in proporzione: a 0,01/0,02 € è di 100 big blind, quindi la percentuale si paga quasi sempre intera.
  > - **Tempo:** hai 10 secondi per decidere, più una piccola riserva.
  > - **Fiches:** le muove il programma. String bet e fiche singola sono problemi del tavolo vero.
  > - **Aiuti:** è ammessa solo una semplice tabella delle mani da giocare quando nessuno, prima di te, ha fatto call o raise. Consigli in tempo reale e raccolte di tabelle più complete sono vietati, anche senza tavoli aperti: **finché il programma di PokerStars è acceso, tieni chiusa questa app.**
- **Testa e soldi:** la maggior parte perde, con il dato PLOS ONE e il suo limite (online); quanto pesa il rake; bankroll e varianza con simulazioni del codice; tilt; limite di perdita deciso prima; quando alzarsi; dove chiedere aiuto. Il contatto per il gioco problematico si verifica su una fonte ufficiale prima di scriverlo, per Italia e Svizzera.
- Nessuna frase promette guadagni.

**Da provare:** le due lezioni e la scheda delle domande.

### 8. Statistiche, allenamento su situazioni e chiusura

1. **Statistiche** in Progressi: mani, risultato con e senza rake, quanto spesso l'utente entra e rilancia, decisioni per argomento con errori e costo. Il risultato in fiches porta sempre il suo margine d'incertezza.
2. **Punti deboli:** un argomento compare con almeno 10 decisioni e il 30% di errori, e porta alla lezione. Sotto quella soglia la pagina dice che i dati non bastano. Le soglie sono una scelta di progetto.
3. Corrispondenza argomento-lezione: apertura, risposta e difesa → Preflop; prezzo e draw → Matematica; valore e bluff → Postflop.
4. **Allenamento su situazioni:** "Draw al flop" e "Difesa del big blind". `spots.ts` cerca un seed in cui la situazione si verifica giocando davvero la mano; l'utente decide, il coach giudica, si passa alla prossima. Queste mani non entrano in `mani.json` né nelle statistiche.
5. Prova completa nell'app in release: lezioni 3-8, tre modalità, statistiche, uso senza rete, aggiornamento da una cartella dati creata con `v0.2.0`.
6. README aggiornato, `PROMPT.md` riscritto per F4, resoconto di cosa è verificato e cosa no. **Stop.**

**Da provare:** una serie per situazione, poi un link da un punto debole alla lezione.

## Rischi

- **Un consiglio sbagliato presentato con numeri precisi.** È il rischio maggiore: l'equity è esatta solo rispetto a un range supposto. Per questo range, margine e tipo di base sono sempre visibili.
- **Coach e lezioni che si contraddicono.** Usano le stesse funzioni e tabelle; un test li confronta.
- **Imparare a battere i bot e non le persone.** I profili sono caricature: lo dicono il tavolo e la lezione 6.
- **Aggiornamento dei dati di altri utenti.** Un test apre file veri di `v0.2.0` a ogni modifica del formato.
- **Regole di sala vecchie.** Sanremo è del 2020, Mendrisio del 2023: nei testi compare sempre l'anno.

## Fuori da F3

Tornei e ante al tavolo (F4), coach IA (F5), ripresa di una mano o di una verifica a metà, bui diversi da 1/2, jackpot e mance al tavolo.

## Criteri di chiusura

- `npm run verifica` e `npm run test:rust` senza errori.
- Le otto consegne approvate una per una dall'utente.
- Lezioni, coach nelle tre modalità, profili e statistiche provati nell'app vera, con dati separati.
- Le mani e i progressi di `v0.2.0` si aprono senza avvisi e senza perdite.
- Fonti nuove in `docs/fonti.md`.

## Esito (26/12/2026, commit `56fecb8`)

- 405 test su 405, 8 test Rust su 8, tipi e build.
- **Nella build locale, con dati separati:** i 51 passi delle lezioni 3-8 e le sei verifiche, tutte 10 su 10; statistiche con 1, 2 e 300 mani (300 simulate); due serie da 10; le tre modalità del coach; dati di `v0.2.0` aperti senza avvisi né perdite; una mano, lezioni e Revisione con la rete negata al processo. Le lezioni sono state provate sull'ultimo commit, il resto su `caef4f7`: dopo sono cambiate solo alcune frasi.
- **Non verificato:** le domande che le verifiche non hanno pescato, ⌘Q, Wi-Fi spento davvero, il `.dmg`, macOS prima della 27.3, lettore di schermo.
- **Scelte fatte nella consegna 8:** i draw si allenano sempre davanti a una puntata, perché quando si può fare check quasi nessuna mossa è un errore; il margine del risultato non scende sotto quello misurato al nostro tavolo; in allenamento i profili sono nascosti anche al coach.
