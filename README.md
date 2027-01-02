# Fold School

App per Mac, in italiano, che insegna il Texas Hold'em No-Limit da zero. Funziona offline, solo con fiches finte.

Ci sono:

- nove lezioni, da "Basi" a "Tornei", con esercizi, una verifica e il ripasso degli errori;
- un tavolo cash da 2 a 9 posti contro bot con quattro modi di giocare, da vedere o da indovinare;
- un torneo in nove contro gli stessi bot, con bui che salgono, ante e premi ai primi tre. Si può sospendere e riprendere dall'ultima mano finita;
- un coach che consiglia prima della mossa, la commenta dopo o tace fino alla fine. Mostra i numeri, le mani che suppone e se decide un conto o una regola pratica;
- serie da 10 mani sulla difesa del big blind e sui draw al flop;
- la revisione delle mani giocate e le statistiche: risultato con il suo margine, piazzamenti nei tornei, errori per argomento, lezione da rivedere.

I consigli del coach sono semplificati, non le soluzioni di un solver.

## Installazione

Serve un Mac con Apple Silicon e macOS 15 o successivo. È provata solo su macOS 27.3.

1. Scarica il file `.dmg` dall'[ultima versione](https://github.com/GIGIcln/fold-school/releases/latest).
2. Aprilo e trascina Fold School su "Applications".
3. Apri Fold School da Applicazioni. La prima volta macOS mostra "Fold School.app non è stata aperta", perché l'app non è registrata presso Apple. Premi "Fine", non "Sposta nel Cestino".
4. Vai in Impostazioni di Sistema → "Privacy e sicurezza", scorri in fondo e premi "Apri comunque".
5. Conferma con la password del Mac.

Dalla volta dopo si apre normalmente.

## Dati

Progressi e mani giocate stanno in `~/Library/Application Support/Fold School/`, nei file `progressi.json` e `mani.json`. Dalla pagina Progressi si esportano in un file solo. Cancellare l'app non cancella questa cartella.

Per usare un'altra cartella, apri l'app dal terminale:

```bash
open --env FOLDSCHOOL_DATI=/percorso/cartella "/Applications/Fold School.app"
```

## Tastiera al tavolo

`F` fold, `C` check o call, `R` va all'importo (`Invio` conferma), `N` prossima mano. Negli esercizi: numeri per scegliere, `Invio` per controllare e proseguire.

## Compilare da sorgente

Servono Node 24 o successivo, [Rust](https://www.rust-lang.org/tools/install) e gli strumenti da riga di comando di Xcode (`xcode-select --install`).

```bash
git clone https://github.com/GIGIcln/fold-school.git
cd fold-school
npm ci
npm run app:build
```

App e `.dmg` finiscono in `src-tauri/target/release/bundle/`. L'app compilata sul proprio Mac si apre senza il blocco della prima volta.

## Sviluppo

- `npm run app` apre l'app e la aggiorna a ogni modifica dell'interfaccia.
- `npm run verifica` controlla i tipi, esegue i test e compila l'interfaccia.
- `npm run test:rust` prova lettura e scrittura dei file.
- `npm run gioca` apre una partita nel terminale.
- `npm run licenze` aggiorna `LICENZE-TERZI.txt`: va lanciato quando cambiano le dipendenze.

Il codice: `src/engine` regole, `src/table` tavolo, `src/bots` bot, `src/strategy` range, `src/coach` coach, `src/course` lezioni, `src/training` situazioni, `src/stats` statistiche, `src/data` progressi e mani, `src/web` interfaccia, `src-tauri` finestra e file.

- Piani: [F1](docs/plans/2026-12-23-f1-motore.md), [F2](docs/plans/2026-12-23-f2-lezioni-e-tavolo.md), [app Mac](docs/plans/2026-12-23-app-mac-tauri.md), [F3](docs/plans/2026-12-25-f3-lezioni-coach-bot.md), [F4](docs/plans/2027-01-01-f4-tornei.md)
- Fonti di regole, probabilità e strategia: [docs/fonti.md](docs/fonti.md)

Errori e proposte: apri una [segnalazione](https://github.com/GIGIcln/fold-school/issues).

## Licenza

[MIT](LICENSE). I componenti di altri autori e le loro licenze sono in [LICENZE-TERZI.txt](LICENZE-TERZI.txt), che si trova anche dentro l'app.
