# LearnPoker

App locale per imparare il Texas Hold'em No-Limit da zero. Solo fiches finte.

**Stato:** F1, motore di gioco. L'interfaccia nel browser arriva con F2.

Serve Node 24 o successivo.

## Provare il motore

```bash
npm run gioca
```

Apre una partita da terminale contro 5 bot elementari. Opzioni: `npm run gioca -- --posti 2 --seed prova`. Con lo stesso seed e le stesse mosse la partita è identica.

## Test

```bash
npm install
npm run verifica
```

- Piano della fase: [docs/plans/2026-12-23-f1-motore.md](docs/plans/2026-12-23-f1-motore.md)
- Fonti di regole e probabilità: [docs/fonti.md](docs/fonti.md)
