# LearnPoker

App locale per imparare il Texas Hold'em No-Limit da zero. Solo fiches finte.

**Stato:** F2. Ci sono le lezioni "Basi" e "La mano", il glossario, il ripasso degli errori e un tavolo cash da 2 a 9 posti contro bot semplici. Coach, statistiche e altre lezioni arrivano con F3.

## Avvio

Serve Node 24 o successivo.

```bash
npm start
```

La prima volta installa i componenti (serve Internet), poi compila e apre il browser su `http://127.0.0.1:4747`. Dalla seconda volta funziona anche offline. Per chiudere: `Ctrl+C` nel terminale.

## Dati

Progressi e mani giocate stanno in `~/Library/Application Support/LearnPoker/`, nei file `progressi.json` e `mani.json`. Dalla pagina Progressi si esportano in un file solo. Per usare un'altra cartella:

```bash
LEARNPOKER_DATI=/percorso/cartella npm start
```

Con `npm start -- --no-open` il browser non si apre da solo.

## Tastiera al tavolo

`F` fold, `C` check o call, `R` va all'importo (`Invio` conferma), `N` prossima mano. Negli esercizi: numeri per scegliere, `Invio` per controllare e proseguire.

## Sviluppo

```bash
npm run verifica
```

Controlla i tipi, esegue i test e compila l'interfaccia. `npm run gioca` apre la partita da terminale di F1.

- Piani: [F1](docs/plans/2026-12-23-f1-motore.md), [F2](docs/plans/2026-12-23-f2-lezioni-e-tavolo.md)
- Fonti di regole e probabilità: [docs/fonti.md](docs/fonti.md)
