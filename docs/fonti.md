# Fonti

Consultate il 23/12/2026.

## Regole di gioco

- [Poker TDA Rules 2026, v1.1](https://www.pokertda.com/view-poker-tda-rules/): regole 17-18 (showdown), 21 e 23 (fiche dispari, side pot), 36-C (heads-up), 45 (rilanci), 49 (riapertura delle puntate).
- [Poker TDA Rules 2019, Illustration Addendum](https://ris.dls.virginia.gov/uploads/11VAC20/dibr/Poker%20Tournament%20Directors%20Assoc_2019%20Rules-20221228170122.pdf): esempi numerici sulle regole 43 e 47, che nel 2026 sono 45 e 49. I test di `betting.test.ts` li riproducono. L'addendum 2026 non è stato letto.
- [Forum TDA, Big blind all-in for less](https://www.pokertda.com/forum/index.php?msg=9072): risposta di un amministratore del 2014, con esempi su big blind corto e apertura all-in sotto il minimo.
- [Robert's Rules of Poker](https://www.pagat.com/docs/RobsPkrRulesHome.pdf), sezione 14: regole no-limit per cash e tornei; la regola 3 copre gli all-in incompleti dopo un check o un call.

TDA è un regolamento per tornei. Per il cash vedi sotto.

## Rake al tavolo (F3)

Consultate il 25/12/2026.

- [Regolamenti dei giochi, Casinò di Sanremo](https://trasparenza.comune.sanremo.im.it/downloadArchivio.php/sanremo/utente2668/Regolamenti%20Giochi%20Casino%20Sanremo.pdf?gtp=1&file=sanremo/utente2668/Regolamenti+Giochi+Casino+Sanremo.pdf), febbraio 2020, sezione cash: rake "solitamente" del 5% con un massimo, per difetto all'euro, niente senza flop e sui piatti divisi, le puntate non viste non contano. I test di `rake.test.ts` riproducono i suoi due esempi. Il massimo non è scritto: 30 € si ricava dal secondo esempio.
- [Volantino poker, Casinò Admiral Mendrisio](https://mendrisio.admiral.ch/wp-content/uploads/2023/10/Flyer-Poker-Digital-ITA.pdf), ottobre 2023: ai tavoli 2/5 il 5%, massimo 25 €. La riga porta la sigla PLO: che valga anche per l'Hold'em è un'inferenza. La sala da poker ha chiuso il 30 novembre 2026, il casinò no: la data è quella annunciata il 13 ottobre 2026 da [Tio.ch](https://www.tio.ch/ticino/attualita/1956222/poker-ruiu-mendrisio-marketing-casino-gioco-room-anni-azienda-admiral), letto il 26/12/2026.

Il tavolo dell'app usa la percentuale di entrambe, il massimo di Mendrisio in proporzione (5 big blind, 10 fiches) e i dettagli di Sanremo. Non applica la sua soglia di 60 €, sotto cui il rake non si prende: è in euro fissi e il documento non la lega ai bui.

## Preflop (F3)

Consultate il 25/12/2026.

- [PokerSkill, opening ranges](https://www.pokerskill.com/charts/opening-ranges/) , [tavoli da nove](https://www.pokerskill.com/charts/preflop/) e [3-bet](https://www.pokerskill.com/charts/3bet-ranges/), 22/12/2026, cash, 100 big blind. Per UTG, HJ, CO e BTN dichiara le soluzioni di un solver, che non nomina, con raise a 2,5 (3 dallo small blind); small blind, big blind e tavoli da nove sono "simplified teaching ranges". Il sito riporta "All rights reserved": le tabelle dell'app sono scritte da noi e `ranges.test.ts` controlla che stiano entro 3 punti dalle sue percentuali. Le singole mani non coincidono.
- Importi, letti da un agente: [PokerStrategy](https://www.pokerstrategy.com/strategy/weekly-no-limit/bet-raise-sizes-preflop/), [VIP-Grinders](https://www.vip-grinders.com/poker-strategy/3-bet/), [BlackRain79](https://www.blackrain79.com/2022/08/preflop-bet-sizing.html). Per aprire vanno da 2 a 4 big blind, con uno in più per ogni limp; la 3-bet è circa 3 volte il raise in posizione; fuori posizione va da 3,5 a 4 volte, o 3 volte più 1-2 big blind per PokerStrategy. La lezione usa 3 e 4.
- 3-bet per valore dallo small blind contro il bottone, da 10-10 e A-Q suited in su, e quasi mai call: VIP-Grinders, stessa pagina.

Lacune, dichiarate anche nella lezione:

- **Big blind contro le altre posizioni.** [PokerStrategy](https://www.pokerstrategy.com/strategy/bss/2258/) difende l'8% contro UTG e il 25% contro il cutoff, [VIP-Grinders](https://www.vip-grinders.com/poker-strategy/big-blind-defense/) il 25-30% e il 40-48%. Troppo distanti per ricavarne una tabella: c'è solo quella contro il bottone.
- **In due.** Trovate solo tabelle da torneo ([Poker Academy](https://poker.academy/blog/post/how-to-play-heads-up-poker-in-tournaments)) o percentuali senza condizioni ([DeucesCracked](https://www.deucescracked.com/blog/heads-up-poker-strategy-2026-guide)). `openRange` risponde `null`.

## Avversari e tell (F3)

- [Resoconto dell'Association for Psychological Science](https://www.psychologicalscience.org/news/were-only-human/calling-a-bluff-is-it-all-in-the-arms.html), 9 aprile 2013, riletto il 26/12/2026, sullo studio di Michael Slepian (Stanford): 20 video di meno di due secondi dalle World Series of Poker del 2009, giudicati da persone non esperte. Con il solo viso peggio del caso, con le sole braccia meglio. Il resoconto non dà percentuali né numero di partecipanti, e l'articolo originale non è stato letto: la lezione lo dice e non dà numeri.
- I profili dei bot e quanto foldano alla c-bet non hanno una fonte: i primi sono scelte nostre, i secondi sono misurati sui bot (`profiles-cbet.test.ts`). La lezione dice tutte e due le cose.
- Le frazioni con cui il coach restringe i range dopo il flop sono ipotesi nostre, dichiarate nella lezione “Postflop”.

## Casinò dal vivo (F3)

- [Regolamenti dei giochi, Casinò di Sanremo](https://trasparenza.comune.sanremo.im.it/downloadArchivio.php/sanremo/utente2668/Regolamenti%20Giochi%20Casino%20Sanremo.pdf?gtp=1&file=sanremo/utente2668/Regolamenti+Giochi+Casino+Sanremo.pdf), febbraio 2020, sezione cash, riletta il 26/12/2026: lista e posto, buy-in, puntate, fiche singola, regola del 50%, showdown, etichetta. `casino.test.ts` riproduce i suoi esempi sulla regola del 50%. La fiche singola che vale per intero ha come esempi solo flop, turn e river: che preflop non valga, perché ci sono i bui, è un'inferenza, sostenuta dalla regola TDA qui sotto. La mano nuova comincia quando il dealer inizia a mescolare. Sulle mance ai tavoli di poker non dice niente: la lezione invita a chiedere. Sulle assenze dal tavolo dà due limiti diversi, 20 e 40 minuti: la lezione non ne scrive nessuno.
- [Regole TDA 2026](https://www.pokertda.com/view-poker-tda-rules/), versione 1.1 del 21 settembre 2026, regola 46, letta il 26/12/2026: davanti a una puntata **o a un buio**, una fiche sola è un call se non si dichiara prima il raise; se nessuno ha puntato, vale per intero. È un regolamento per tornei: per il cash conferma l'uso, non la regola di una sala.
- Rake più alto o a tempo: [Pennsylvania Code, § 637a.17](https://www.pacodeandbulletin.gov/Display/pacode?file=/secure/pacode/data/058/chapter637a/s637a.17.html), letto il 26/12/2026: ammette una percentuale fino al 10%, oppure una tariffa a tempo. È un limite di legge americano, non la tariffa di una sala: dice che i due modi esistono, non quanto si paga in Italia o in Svizzera.
- Buy-in di Mendrisio nel 2023: il volantino citato in “Rake al tavolo”. Anche questa riga porta la sigla PLO, e la lezione lo dice.
- PokerStars.it: [rake](https://www.pokerstars.it/poker/room/rake) e [strumenti vietati](https://www.pokerstars.it/poker/room/policy-di-utilizzo), riletti il 02/01/2027; [tempo per agire](https://www.pokerstars.it/poker/faq), riletto il 02/01/2027: nel cash 10 secondi, più una riserva di 15 preflop e 15 dopo, che cresce giocando. Pagine senza data: il rake va ricontrollato prima della release. Tra gli strumenti, sono ammesse solo semplici tabelle per i piatti non aperti, cioè quelli in cui nessuno ha ancora fatto call o raise; tabelle più complete e consigli in tempo reale sono vietati quando il client è in funzione, anche senza tavoli aperti. Che le string bet online non esistano è un'inferenza.
- Far aspettare chi ha perso prima di mostrare la mano vincente è maleducato: consuetudine diffusa, senza una fonte.

## Testa e soldi (F3)

- [Potter van Loon e altri, PLOS ONE 2015](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0115479), letto il 26/12/2026 nella sezione dei dati: cash game online, ottobre 2009 - settembre 2010, oltre 600.000 giocatori, uno per account. In attivo dopo il rake il 32%, senza rake il 37,5%; contando insieme tutte le mani, la perdita media è di 6,6 big blind ogni 100 (49 persi su 746 mani). Sono il rake: nella Tabella 1 la media per giocatore è −49 con il rake e 0 senza. I 16 big blind ogni 100 mani di rake che lo studio riporta sono una media per giocatore, dove chi ha giocato due mani pesa come chi ne ha giocate centomila: non si confrontano con il nostro tavolo. Gli autori avvertono che bonus e rakeback alzano un po' la quota vera. Per il gioco dal vivo una ricerca del 26/12/2026 non ha trovato misure, solo stime.
- Mani all'ora dal vivo, da 20 a 30: [Deuces Cracked](https://www.deucescracked.com/learn/online-poker-vs-live-poker), 2026. È una guida, non una misura, e la lezione lo dice.
- Rake a testa e scarto ogni cento mani: misurati sui bot (`table-costs.test.ts`), valgono solo per il tavolo dell'app. Circa sette serate su dieci entro 260 fiches dalla media: 71% su 1.800 serate del bot solido, misura del 26/12/2026 non ripetuta dai test. Le medie dei tre giocatori simulati (−28, 0, +28 fiches) sono ipotesi nostre, e la lezione lo dice.
- Che chi comincia, con ogni probabilità, perda almeno il rake è una deduzione nostra: non abbiamo una misura sui soli principianti, e la lezione lo dice.
- Quanti buy-in portare in una serata e i segnali del tilt sono consigli nostri, senza una fonte.
- Descrizione del disturbo da gioco: [Istituto Superiore di Sanità, Gioco d'azzardo](https://www.iss.it/il-gioco-d-azzardo), pagina modificata il 14/01/2026, letta il 26/12/2026.

Contatti per il gioco problematico, controllati il 26/12/2026. **Da ricontrollare prima di ogni release:**

- Italia: [Telefono Verde dell'Istituto Superiore di Sanità](https://www.iss.it/numeri-verdi), 800 558822, dal lunedì al venerdì, 10-16. Scheda modificata il 19/06/2026. Si raggiunge anche dal numero unico dipendenze, 800 940789. Riletto il 02/01/2027.
- Svizzera: [Gespa](https://www.gespa.ch/it/prevenzione-contro-la-dipendenza-dal-gioco), autorità intercantonale di vigilanza sui giochi in denaro: 0800 040 080, 24 ore su 24, anonimo, nelle tre lingue nazionali. Riletto il 02/01/2027.
- Ticino: [Ingrado, disturbi comportamentali GAT-P](https://ingrado.ch/prestazioni/disturbi-comportamentali-gat-p/), a cui rimanda Gespa. Riporta lo stesso numero.

## Tornei (F4)

Consultate il 01/01/2027. Dove non è scritto altro, la pagina è stata letta da un agente. I calcoli di prova citati qui sono di uno script usa e getta, non dell'app: vanno rifatti nei test.

### Regole

- [Regole TDA 2026](https://www.pokertda.com/view-poker-tda-rules/), versione 1.1 del 21 settembre 2026. Regole 22, 34 e 36-B rilette sul testo, 36-C e 25-A lette da un agente. 22: con l'ante del big blind, se in zona premi escono in due o più nella stessa mano, arriva più in alto chi aveva più fiches dopo aver messo l'ante. 34: si gioca con il bottone morto. 36-B: il bottone può avanzare sui posti vuoti, purché nessuno salti il big blind o lo paghi due volte di fila. 36-C: in due lo small blind è il bottone, che si sposta se serve a non ripetere il big blind. 25-A: il livello nuovo vale dalla mano dopo.
- [Regole TDA 2019](https://ris.dls.virginia.gov/uploads/11VAC20/dibr/Poker%20Tournament%20Directors%20Assoc_2019%20Rules-20221228170122.pdf), procedure raccomandate RP-8 e RP-11, lette sul testo: l'ante lo paga il big blind, **prima l'ante e poi il buio**, e non si riduce mai, neanche al tavolo finale. Nel gioco “mano per mano” (RP-8), chi esce nella stessa mano in cui si entra nei premi li divide.
- [Regolamento BARGE](https://ts4z.github.io/barge-rulebook/big-blind-ante.html), fonte secondaria: nel 2024 la TDA avrebbe cambiato la RP-11, **prima il buio e poi l'ante**.
- [Venetian, Ante Up Championship](https://www.venetianlasvegas.com/content/dam/vlvweb/casino/poker/deepstack/2026/structures/dse_dec_2026-structure_6.pdf), foglio del 22 ottobre 2026, letto sul testo: ante solo dal big blind, **prima il buio e poi l'ante**. Ante pari al big blind in tutti i livelli, 40.000 fiches, livelli da 40 minuti. Iscrizione 1.100 $, di cui 140 alla sala e 960 nei premi.

Lacune:

- **RP-11 del 2026 non letta**: la pagina TDA non la riporta e la cartella con i PDF non si è aperta.
- **Chi può vincere l'ante** quando un altro giocatore è all-in con meno di un ante: nessuna fonte trovata.
- **Una struttura italiana**: le pagine di Sisal non rispondono e PokerNews da questa rete è bloccato dall'ADM. Da un risultato di ricerca, non dalla pagina: Campione 2025, iscrizione 1.100 €, 2.423 iscrizioni, montepremi 2.326.080 €. Fa 960 € a testa: i 140 € di differenza sono una nostra deduzione.

### ICM e bolla

- [Wikipedia, Independent Chip Model](https://en.wikipedia.org/wiki/Independent_Chip_Model), revisione del 29 ottobre 2026: metodo Malmuth-Harville. Esempi da riprodurre nei test: stack 50/30/20 con premi 70/30, circa 45, 32 e 22; stack 25/87/88 con premi 50/30/20, 25,69 per il più corto; 21/89/90, 24,85. Il calcolo di prova dà gli stessi valori. Limiti dichiarati: suppone tutti ugualmente bravi e, da tre giocatori in su, le probabilità dei piazzamenti sono imprecise, mentre il premio atteso è una buona approssimazione.
- [PokerStrategy, Bubble Factor](https://www.pokerstrategy.com/strategy/sit-and-go/1496/), aggiornata l'11 marzo 2026: quanto costa perdere diviso quanto rende vincere. In quattro con stack uguali e premi 50/30/20: 25 se foldo, 38,5 se vinco, fattore 1,9. Il capo con il doppio degli altri: 1,3 contro uno di loro, loro 2,1 contro di lui. La pagina scrive 67% in un punto e 65% in un altro per la stessa soglia: il conto dà 65%.
- [PokerSkill, Bubble Factor](https://www.pokerskill.com/poker-glossary/bubble-factor/): stessa definizione. Il suo esempio (62% con fattore 2) contraddice la sua formula, che dà 67%: **non si usa**.

### Push/fold

- [HoldemResources, heads-up](https://www.holdemresources.net/hune), calcolo pubblicato nel 2007: in due, senza ante, fino a quanti big blind si spinge o si chiama con ogni mano. L'app, con equity esatte, dà le stesse soglie su 17 delle 18 mani del test e non contraddice la diciottesima (54s: la pagina scrive solo "20+"). Su tutta la pagina lo scarto peggiore è 0,3 (74s). Poco sotto la soglia qualche mano va e viene: 92s, 94s, 84s, 74s, T5s e J8o a certi stack si foldano.
- [PokerSkill, push/fold](https://www.pokerskill.com/charts/push-fold/), 29 dicembre 2026, “All rights reserved”: 9 posti, stack uguali, ante che in tutto valgono un big blind (non dice chi li paga), conta le fiches e non i premi. Percentuali di all-in per chi entra per primo, da UTG allo small blind:

  | Stack | UTG | UTG+1 | UTG+2 | LJ | HJ | CO | BTN | SB |
  |---|---|---|---|---|---|---|---|---|
  | 5 BB | 23,4 | 27,0 | 30,6 | 33,3 | 39,1 | 43,6 | 54,4 | 83,1 |
  | 10 BB | 15,4 | 17,2 | 20,4 | 24,0 | 30,6 | 34,2 | 44,2 | 71,9 |
  | 15 BB | 10,9 | 12,8 | 15,1 | 17,8 | 21,3 | 29,7 | 36,7 | 61,7 |
  | 20 BB | 7,8 | 8,9 | 12,1 | 14,0 | 18,9 | 23,7 | 33,0 | 54,4 |

  Chiamare l'all-in di UTG a 10 BB, se gli altri foldano: 7,5% subito dopo di lui, 10,3% dallo small blind, 12,8% dal big blind. Per la pagina il push/fold è la linea più pulita sotto i 12 BB circa. I nomi dei posti centrali sono i nostri.
- **Le nostre tabelle** (`src/strategy/push.ts`), riscritte il 02/01/2027, sono due serie, a 10 e a 5 BB. In mezzo si passa dall'una all'altra una mano alla volta; sopra i 10 e sotto i 5 si perdono o si aggiungono 10 punti a ogni raddoppio o dimezzamento, una regola nostra. Tutte e 32 le percentuali stanno entro 3 punti da PokerSkill; quella dello small blind la dà il calcolo in due con l'ante (82,2 / 71,0 / 61,7 / 53,5). Della fonte abbiamo confrontato le percentuali, non le liste, che pure pubblica.
- **Come sono scelte le mani:** `scripts/pushfold.mjs` cerca l'equilibrio tra chi apre e chi può chiamare, con i call multipli giocati davvero, e misura quanto rende ogni mano rispetto al fold. Poi le abbiamo arrotondate a mano verso le percentuali della fonte. Quanto costa usarle al posto della scelta migliore contro quegli avversari: al massimo 0,001 BB a mano a 5 e a 10 BB, 0,004 a 7 e a 12, 0,005 a 3, a 14 e a 20. Un secondo simulatore, scritto da un altro agente, dà gli stessi ordini di grandezza (peggiore: 0,006 a 2 BB).
- **Perché ci fidiamo di questo calcolo in nove**, mentre i primi tre di prova davano risultati lontani tra loro: due simulatori scritti separatamente concordano, e sono vicini alla fonte. Da UTG danno 14,9% e 14,6% a 10 BB (PokerSkill 15,4) e 21,4% e 21,0% a 5 BB (23,4).
- **Chiamare un all-in:** serve il prezzo più un margine di equity per ogni giocatore che deve ancora parlare, fino a tre: un punto a 10 BB, due a 5, in proporzione inversa allo stack, e mai più di sei in tutto. Il tetto conta sotto i 5 BB: con tre giocatori dietro e un raise di uno stack grande, in una simulazione dove dopo i call nessuno punta più, il costo medio a 1, 2 e 3 BB scende da 0,42, 0,14 e 0,05 BB a mano a 0,004, 0,036 e 0,021. Regola nostra, provata con una simulazione usa e getta su 72 casi tra 5 e 12 BB: costa in media 0,001 BB a mano e al massimo 0,008; con il solo prezzo erano 0,009 e 0,054. Contro l'all-in di UTG a 10 BB: 7,5% subito dopo di lui, 9,7% dallo small blind, 13,1% dal big blind, che pagato l'ante ne gioca 9. PokerSkill: 7,5 / 10,3 / 12,8.
- **Limiti:**
  - stack tutti uguali, fiches e non premi, nessuno small blind assente. Se manca, il calcolo è rifatto solo per il bottone, che spinge il 73, 67 e 59% delle mani a 3, 5 e 10 BB; per chi parla prima la tabella resta quella;
  - a 20 BB da UTG mancano mani come AJs e KQs, che renderebbero circa 0,3-0,4 BB: sopra i 12 BB la tabella è solo un'indicazione;
  - a 7 BB da UTG restano dentro A7o e A8o, che perdono 0,2 e 0,1 BB;
  - sotto i 5 BB non c'è una fonte di confronto, solo il nostro calcolo.
  - la regola dei call guarda solo l'equity: con altri dietro tiene ancora qualche asso debole di troppo (A7o a 5 BB, fino a -0,37) e lascia fuori mani come QJs e QTs (fino a +0,51 a 7 BB). A 3 BB, con stack uguali e prima del tetto di sei punti, costava in media 0,010 BB a mano, al massimo 0,024: con il tetto questo caso non è stato rimisurato;
  - se qualcuno ha già chiamato l'all-in, la regola non vale: il prezzo migliora e farebbe chiamare di più, quando invece serve una mano più forte. Non misurato.

### Lezione 9

- Dalle fonti qui sopra: l'esempio del Venetian, l'ordine tra buio e ante con la versione TDA del 2019, la regola 22, il bottone morto, le percentuali di PokerSkill, i limiti dell'ICM.
- Calcolati dall'app: griglie, prezzi, ICM, bubble factor e le risposte sulle mosse. Le mani con cui il big blind chiama l'all-in del bottone non hanno un confronto, e la lezione lo dice.
- Nostre, senza una fonte: le considerazioni a 30 big blind, ricavate dai conti; che l'ICM dia troppo poco a chi gioca meglio, dedotto dalla sua ipotesi di giocatori ugualmente bravi.

## Nomi e convenzioni delle lezioni (F2)

Letti nei risultati di ricerca del 23/12/2026, non pagina per pagina.

- Posizioni al tavolo (UTG, LJ, HJ, CO, BTN): [Deuces Cracked](https://www.deucescracked.com/learn/positions), [PokerListings](https://www.pokerlistings.com/poker-guides/poker-positions). Le guide non concordano sulle sigle dei posti centrali, e la lezione lo dice.
- Poker all'italiana, dove il colore batte il full e i semi spareggiano: [Sisal, Texas Hold'em e poker all'italiana](https://www.sisal.it/news/texas-holdem-e-poker-allitaliana-origini-e-differenze), [Pagat, Italian Poker](https://pagat.com/poker/variants/italian.html).

## Probabilità

- [Wikipedia, Poker probability](https://en.wikipedia.org/wiki/Poker_probability): frequenze delle mani da 5 e 7 carte.
- [Geoffrey Irving, exact.txt](https://raw.githubusercontent.com/girving/poker/master/exact.txt): conteggi interi per enumerazione completa. È il controllo più forte: 13 confronti, uguaglianza esatta.
- [Deuces Cracked, Preflop Poker Equity Matchups](https://www.deucescracked.com/blog/preflop-poker-equity-matchups-exact-data): equity preflop per enumerazione di 1.712.304 board.
- [Deuces Cracked, Equity vs Random Opponents](https://www.deucescracked.com/blog/texas-holdem-equity-vs-random-opponents-by-hand-data): equity contro 1-9 mani a caso, simulata con 180.000 prove (errore dichiarato 0,12 punti).

Le fonti servono solo da controllo nei test: l'app mostra i valori calcolati dal codice.
