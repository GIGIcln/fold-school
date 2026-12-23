# Fonti

Consultate il 23/12/2026.

## Regole di gioco

- [Poker TDA Rules 2026, v1.1](https://www.pokertda.com/view-poker-tda-rules/): regole 17-18 (showdown), 21 e 23 (fiche dispari, side pot), 36-C (heads-up), 45 (rilanci), 49 (riapertura delle puntate).
- [Poker TDA Rules 2019, Illustration Addendum](https://ris.dls.virginia.gov/uploads/11VAC20/dibr/Poker%20Tournament%20Directors%20Assoc_2019%20Rules-20221228170122.pdf): esempi numerici sulle regole 43 e 47, che nel 2026 sono 45 e 49. I test di `betting.test.ts` li riproducono. L'addendum 2026 non è stato letto.
- [Forum TDA, Big blind all-in for less](https://www.pokertda.com/forum/index.php?msg=9072): risposta di un amministratore del 2014, con esempi su big blind corto e apertura all-in sotto il minimo.
- [Robert's Rules of Poker](https://www.pagat.com/docs/RobsPkrRulesHome.pdf), sezione 14: regole no-limit per cash e tornei; la regola 3 copre gli all-in incompleti dopo un check o un call.

TDA è un regolamento per tornei. Le regole del cash nei casinò italiani vanno verificate in F3.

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
