# LearnPoker

App per Mac che insegna il Texas Hold'em No-Limit da zero. Funziona offline, solo con fiches finte.

**Stato:** F2. Ci sono le lezioni "Basi" e "La mano", il glossario, il ripasso degli errori e un tavolo cash da 2 a 9 posti contro bot semplici. Coach, statistiche e altre lezioni arrivano con F3.

## Installazione

Serve un Mac con Apple Silicon e macOS 15 o successivo. È provata solo su macOS 27.3.

1. Apri il file `.dmg` e trascina LearnPoker su "Applications".
2. Apri LearnPoker da Applicazioni. La prima volta macOS la blocca, perché l'app non è registrata presso Apple. Chiudi l'avviso senza spostarla nel Cestino.
3. Vai in Impostazioni di Sistema → "Privacy e sicurezza", scorri in fondo e premi "Apri comunque".
4. Conferma con la password del Mac.

Dalla volta dopo si apre normalmente.

## Dati

Progressi e mani giocate stanno in `~/Library/Application Support/LearnPoker/`, nei file `progressi.json` e `mani.json`. Dalla pagina Progressi si esportano in un file solo. Cancellare l'app non cancella questa cartella.

Per usare un'altra cartella, apri l'app dal terminale:

```bash
open --env LEARNPOKER_DATI=/percorso/cartella /Applications/LearnPoker.app
```

## Tastiera al tavolo

`F` fold, `C` check o call, `R` va all'importo (`Invio` conferma), `N` prossima mano. Negli esercizi: numeri per scegliere, `Invio` per controllare e proseguire.

## Compilare da sorgente

Servono Node 24 o successivo, [Rust](https://www.rust-lang.org/tools/install) e gli strumenti da riga di comando di Xcode (`xcode-select --install`).

```bash
npm ci
npm run app:build
```

App e `.dmg` finiscono in `src-tauri/target/release/bundle/`. L'app compilata sul proprio Mac si apre senza il blocco della prima volta.

## Sviluppo

- `npm run app` apre l'app e la aggiorna a ogni modifica dell'interfaccia.
- `npm run verifica` controlla i tipi, esegue i test e compila l'interfaccia.
- `npm run test:rust` prova lettura e scrittura dei file.
- `npm run gioca` apre la partita da terminale di F1.

Il codice: `src/engine` regole, `src/table` tavolo, `src/course` lezioni, `src/data` progressi e mani, `src/web` interfaccia, `src-tauri` finestra e file.

- Piani: [F1](docs/plans/2026-12-23-f1-motore.md), [F2](docs/plans/2026-12-23-f2-lezioni-e-tavolo.md), [app Mac](docs/plans/2026-12-23-app-mac-tauri.md)
- Fonti di regole e probabilità: [docs/fonti.md](docs/fonti.md)
