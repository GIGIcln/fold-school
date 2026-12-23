# App Mac con Tauri: migrazione

> Scritto quando l'app si chiamava LearnPoker. Dal 23/12/2026 si chiama Fold School: cambiano l'identificatore (`io.github.gigicln.foldschool`), la cartella dei dati (`Fold School`) e la variabile `FOLDSCHOOL_DATI`.

**Stato:** approvato dall'utente il 23/12/2026, con tutte le proposte della tabella delle decisioni. Passi 1-10 eseguiti lo stesso giorno: vedi "Esito della migrazione" in fondo.

**Obiettivo:** LearnPoker gira in una finestra propria, senza Node, server o porte. Salva negli stessi file di prima e con le stesse garanzie. Regole, lezioni e grafica non cambiano.

**Metodo:** TDD. Un commit locale per passo, su un branch `app-mac` che parte da `prova-tauri`. Il merge su `main` lo decide l'utente. Passi eseguiti in sequenza, senza sub-agent, perché ognuno dipende dal precedente.

## Esito della prova minima (23/12/2026, commit `af79997`)

| Misura | Valore |
|---|---|
| `LearnPoker.app` / `.dmg` | 3,3 MB / 1,2 MB |
| RAM pagina Corso: app con i suoi 3 processi WebKit | 80 MB |
| RAM pagina Corso: server Node + Safari con una scheda | 173 MB (32 + 141) |
| Server Node + la sola scheda, se Safari è già aperto per altro | circa 61 MB |
| App al tavolo a 6 posti | 80-100 MB |

Finestre diverse: app 1280×860, Safari 574×405. Memoria letta con `top` (mediana di 5 letture), processi attribuiti con `launchctl print pid/…`. Il tavolo in Safari non è stato misurato.

Primo avvio su macOS 27.3, `.dmg` scaricato con Safari: l'app viene bloccata; in Impostazioni di Sistema → Privacy e sicurezza compare "Apri comunque"; serve la password; poi si apre. Riferito dall'utente. Il testo esatto dell'avviso non è stato annotato: va letto nella prova della fase 2.

## Decisioni dell'utente

| Tema | Decisione | Perché |
|---|---|---|
| Identificatore | `io.github.gigicln.learnpoker` | Deve essere unico e stabile. Usa il nome GitHub, che sarà pubblico con la repo. I progressi non dipendono da questo nome: stanno in una cartella a parte |
| Andare avanti con Tauri | Sì | L'app usa meno RAM se Safari si apre solo per LearnPoker, circa 20 MB in più se è già aperto per altro. Resta il vantaggio di non avere Node né terminale |
| Mano finita, con il suo mazzo, nella memoria della pagina | Accettarlo | Oggi la tiene il server. Non entra nello stato di React e la mano è già conclusa. L'alternativa è far tenere e rigiocare le mani a Rust, cioè riscrivere il motore |
| Una sola copia aperta alla volta | Aggiungere un blocco sulla cartella dei dati | Oggi lo garantisce la porta occupata. È l'unica funzione nuova del piano |
| macOS minimo | 15 | L'interfaccia chiederebbe meno, ma con la 15 il README può descrivere una sola procedura di sblocco ("Apri comunque"; da confermare sulle versioni intermedie). Qui si può provare solo la 27.3, e il README lo dirà |

## Vincoli

- Rust fa solo finestra, menu, file ed esportazione. Controlli, ripasso e mani rigiocate restano in TypeScript.
- Stessa cartella `~/Library/Application Support/LearnPoker/`, stessi `progressi.json` e `mani.json`, stesso formato. `LEARNPOKER_DATI` la cambia.
- Dipendenze nuove: `tauri`, `tauri-build`, `tauri-plugin-dialog` (finestra "Salva"), `serde` (già usata da Tauri), `@tauri-apps/api`, `@tauri-apps/cli` (sviluppo). Nient'altro.
- `src/table/controller.ts` non si tocca. React riceve solo `PlayerView`.
- Prove sempre con `LEARNPOKER_DATI` su una cartella a parte, passata come al passo 10.

## Fatti che guidano il progetto

Letti nei sorgenti di Tauri 2.13.1 e nella sua documentazione, poi provati in esecuzione i primi due: nel worker `__TAURI_INTERNALS__` non esiste, e la voce "Quit" predefinita fa scattare solo `RunEvent::Exit`.

- **I comandi Tauri non si chiamano dal worker.** Lo script che li abilita è un `WKUserScript`, che gira nella pagina e non nei worker, e la chiave che li autorizza resta lì dentro (`scripts/ipc-protocol.js`). Il worker passa quindi la mano finita alla pagina, che la salva.
- **⌘Q non avvisa la pagina.** La voce "Esci" predefinita chiama `terminate:`, che porta a `RunEvent::Exit` senza passare da `CloseRequested`. Serve una voce nostra, che chiuda la finestra per la via normale.
- **"Esci" dal Dock e lo spegnimento del Mac terminano l'app allo stesso modo** e non si possono intercettare da qui. I file restano integri grazie al `rename`. Si può perdere ciò che la pagina non ha ancora consegnato a Rust: una mano che i bot stanno finendo o una risposta data in quell'istante.
- **I comandi sincroni girano sul thread principale, quelli `async` no.** Lettura e scrittura sono sincrone: i file sono piccoli e le scritture restano in fila. La finestra "Salva" bloccherebbe il thread principale, quindi l'esportazione è `async` con `blocking_save_file`, come nell'esempio del plugin.

Misurato: una mano a 9 posti occupa circa 760 byte; rigiocarne 100 per la Revisione richiede circa 46 ms (Node, su questo Mac).

## Architettura

```
worker (partita) ──mano finita──▶ pagina: archive.ts ──invoke──▶ Rust: files.rs ──▶ disco
                 ◀──accettata?──        ▲
                              useProgress, Revisione, Esporta
```

| File | Ruolo |
|---|---|
| `src/data/progress.ts`, `replies.ts` | Spostati da `src/server/`, invariati |
| `src/data/store.ts` | `openStore` di oggi, ma riceve un `Disk` al posto di `node:fs` |
| `src/data/archive.ts` | Le regole di `server.ts` senza HTTP |
| `src/table/relay.ts` | Dal lato worker: chiede il salvataggio e aspetta la risposta |
| `src/web/archive.ts` | `Disk` fatto con `invoke`, archivio aperto una volta sola |
| `src-tauri/src/files.rs` | Lettura, scrittura atomica, file messo da parte, blocco della cartella |
| `src-tauri/src/main.rs` | Comandi, menu in italiano, esportazione |

Interfacce:

```ts
// src/data/store.ts
export interface Disk {
  /** Cartella dei dati, da mostrare all'utente. */
  readonly dir: string
  read(file: string): Promise<string | null>   // null se il file non c'è
  write(file: string, text: string): Promise<void>   // tutto o niente
  setAside(file: string): Promise<string>      // rinomina e restituisce il nome nuovo
}
export function openStore<T>(disk: Disk, file: string, isValid: (v: unknown) => v is T, empty: T): Promise<Store<T>>

// src/data/archive.ts
export class Invalid extends Error {}
export interface Archive {
  progress(): ProgressReply
  update(value: unknown): Promise<ProgressReply>   // Invalid se non valido; altri errori: si può riprovare
  hands(): HandsReply
  addHand(value: unknown): Promise<boolean>        // false se il motore non la rigioca; errore: si può riprovare
  exportText(): string
}
export function openArchive(disk: Disk, known: Known, now?: () => Date): Promise<Archive>

// src/table/relay.ts
export function createRelay(ask: (record: HandRecord) => void): {
  save(record: HandRecord): Promise<boolean>
  saved(id: string, accepted: boolean | null): void   // null: scrittura fallita, save() va in errore
}
```

```rust
// src-tauri/src/files.rs — solo questi due nomi: la pagina non può indicare altri percorsi
#[derive(Clone, Copy, serde::Deserialize)]
pub enum DataFile {
    #[serde(rename = "progressi.json")] Progress,
    #[serde(rename = "mani.json")] Hands,
}
pub fn data_dir() -> PathBuf                                   // LEARNPOKER_DATI o la cartella standard
pub fn read(dir: &Path, file: DataFile) -> io::Result<Option<String>>
pub fn write(dir: &Path, file: DataFile, text: &str) -> io::Result<()>
pub fn set_aside(dir: &Path, file: DataFile) -> io::Result<String>
pub fn lock(dir: &Path) -> io::Result<File>                    // errore se un'altra copia è aperta
```

`write` crea `<nome>.tmp` con permessi `0600`, scrive, chiama `sync_all`, poi `rename`. `lock` usa `File::try_lock` della libreria standard: senza, due copie aperte dell'app si cancellerebbero i progressi a vicenda. Prima lo impediva la porta occupata.

## Che fine fanno i test di oggi

| Test attuale | Dopo |
|---|---|
| `store.test.ts` (4 test) | Stessi casi con un disco in memoria; atomicità e file veri in `files.rs` |
| Salva e ritrova dopo il riavvio; dati non validi rifiutati; mano salvata una volta e senza mazzo; mano non rigiocabile rifiutata; esportazione; esercizio sparito; avviso di file illeggibile | `archive.test.ts`, stessi casi senza HTTP |
| Pagina e file statici, uscita dalla cartella, Host e Origin, indirizzo malformato, richiesta troppo grande | Tolti: non c'è più un server. Al loro posto: CSP, nomi di file chiusi in un `enum`, e `lsof` che conferma nessuna porta aperta |

## Passi

Ognuno: test che fallisce, codice minimo, verifica, commit.

1. **Documenti.** Commit di `SPEC.md`, `PROMPT.md`, `docs/prompt-f3.md` e di questo piano, oggi non ancora in git. `.claude/`, `tmp/` e `skills-lock.json` restano fuori.
2. **Archivio senza HTTP.** `git mv` di `progress.ts`, `replies.ts` e `store.ts` in `src/data/`, con gli import aggiornati. Poi `Disk` in `store.ts` e nuovo `archive.ts`. `test/disk.ts` è un disco in memoria che può fallire a comando. Casi nuovi in `archive.test.ts`:
   - se la scrittura fallisce, `update` va in errore, il valore resta quello di prima e un secondo tentativo riesce;
   - 50 `addHand` contemporanei con id diversi danno 50 mani; con lo stesso id, una;
   - `addHand` restituisce `false` per una mano non valida, e va in errore solo se fallisce il disco.

   In questo passo il server resta in piedi e usa l'archivio tramite un piccolo `Disk` su `node:fs`: `server.test.ts` deve passare senza modifiche ai casi.
3. **File in Rust.** `files.rs` con `cargo test`, su cartelle temporanee: file assente dà `None`; cartella mancante creata; dopo `write` c'è solo il file finale, con permessi `0600`; se `rename` non può riuscire il file di prima è intatto; `set_aside` conserva il contenuto; un secondo `lock` fallisce; un nome diverso dai due previsti non si deserializza.
4. **Collegamento.** Comandi `data_dir`, `read_file`, `write_file`, `set_aside`, sincroni. `src/web/archive.ts` apre l'archivio una volta; se l'apertura fallisce, "Riprova" la ritenta. `useProgress` mantiene la coda e sostituisce solo `call`; la Revisione legge da `archive.hands()`. Via il codice `MODE === 'prova'`. Se `lock` fallisce, un avviso dice che LearnPoker è già aperto e l'app si chiude.
5. **Mani dal worker.** Prima una prova: il worker vede `__TAURI_INTERNALS__`? Poi `relay.ts` con i suoi test (accettata, rifiutata, fallita, due richieste in volo). Messaggi nuovi: `{ type: 'save', record }` dal worker, `{ type: 'saved', id, accepted }` dalla pagina. `useTable` li inoltra all'archivio prima di ogni `setState`.
6. **Chiusura.** Prima una prova: con il menu predefinito, ⌘Q fa scattare `CloseRequested`? Poi menu in italiano: LearnPoker (Informazioni, Nascondi, Esci ⌘Q), Modifica (Annulla, Taglia, Copia, Incolla, Seleziona tutto), Finestra (Contrai, Chiudi ⌘W). "Esci" chiama `window.close()`, quindi passa dallo stesso controllo del pulsante rosso. Alla richiesta di chiusura la pagina manda `close` al worker, svuota la coda dei progressi e poi lascia chiudere. Se dopo 5 secondi resta qualcosa di non salvato, la finestra resta aperta con un avviso e due pulsanti: "Riprova" ed "Esci lo stesso". Permessi: `core:event:default`, `core:window:allow-destroy`.
7. **Esportazione.** Un pulsante al posto del link. Il comando `async` `export_data` apre la finestra "Salva" (`set_file_name`, `blocking_save_file`) con nome `learnpoker.json` e scrive. Annullare non è un errore; un errore di scrittura si vede nella pagina.
8. **Configurazione.** Identificatore e macOS minimo decisi sopra, `build.target: 'safari18'` in Vite, CSP `default-src 'self'; connect-src ipc: http://ipc.localhost`. Script: `npm run app` (sviluppo), `npm run app:build` (`.app` e `.dmg`), `npm run test:rust`.
9. **Pulizia.** Solo con i passi 2-8 verdi: via `server.ts`, `server.test.ts`, il `Disk` di Node, `scripts/avvia.mjs` e `npm start`. Messaggi di `App.tsx` e `PlayPage.tsx` senza terminale: dicono cosa non è stato salvato e di controllare lo spazio sul disco. README: installazione, primo avvio, dati, compilazione da sorgente. `npm run gioca` resta.
10. **Prova nell'app vera.** Un'app aperta dal Finder non riceve le variabili del terminale, quindi si apre così, e prima di ogni altro clic si controlla la cartella mostrata in Progressi:

    ```bash
    open --env LEARNPOKER_DATI=/percorso/di/prova /Applications/LearnPoker.app
    ```

    Lo stesso comando va nel README. Poi `PROMPT.md` riscritto per la fase 2 e stop.

## Rischi

- **`removeUnusedCommands`** potrebbe togliere comandi usati: la prova finale si fa sempre sulla build release, mai solo in sviluppo.
- **La firma ad hoc cambia a ogni build:** dopo un aggiornamento macOS può richiedere di nuovo "Apri comunque". Da verificare nella fase 2 e scrivere nel README.
- **Un file dei dati di una versione futura** verrebbe messo da parte come illeggibile. È il comportamento di oggi e non cambia.

## Criteri di chiusura

- `npm run verifica` e `npm run test:rust` senza errori.
- Nell'app in release installata da `.dmg`: lezioni 1-2 complete, ripasso, mani a 2, 6 e 9 posti, revisione, esportazione aperta e riletta, riavvio con i dati presenti, uso con la rete spenta.
- Chiusura con ⌘Q, ⌘W e pulsante rosso subito dopo una risposta e mentre i bot finiscono una mano: niente perso. "Esci" dal Dock: file integri.
- Cartella dei dati non scrivibile: avvisi visibili, nessuna perdita dopo "Riprova".
- `lsof` mostra che l'app non apre porte. Una seconda copia non parte.
- Tabella dei pesi aggiornata con l'app finale, sotto i 15 MB.
- La cartella dei progressi veri è rimasta come prima delle prove.

## Esito della migrazione (23/12/2026, codice al commit `9bbd445`)

| Misura (app finale presa dal `.dmg`) | Valore |
|---|---|
| `LearnPoker.app` / `.dmg` | 3,3 MB / 1,2 MB |
| RAM al tavolo a 6 posti, con i 3 processi WebKit | 88 MB (prova minima: 80-100) |
| RAM pagina Corso, 5 secondi dopo un avvio in secondo piano | 66 MB; non confrontabile con gli 80 della prova minima, presi dopo più uso |
| Porte o connessioni aperte (`lsof`) | nessuna |

`npm run verifica`: 209 test su 209. `npm run test:rust`: 8 su 8. I test sono meno dei 220 di prima della pulizia perché quelli del server sono andati via con lui.

**Provato nell'app finale:** una risposta sbagliata in lezione e il suo ripasso, una mano a 2 posti e una a 9, Revisione, "Esci" dal menu, riavvio con i dati presenti, esportazione riletta e identica ai file, finestra "Salva" in italiano, pulsante rosso mentre i bot finiscono la mano (mano salvata), uscita con l'evento di "Esci" del Dock (file integri), file dei progressi rovinato (messo da parte, mani intatte).

**Provato in release prima dell'ultima build** (differenze: lingua dichiarata, commenti, server tolto): "Esci" durante un all-in, "Chiudi" con la cartella non scrivibile e "Riprova a uscire", seconda copia.

**Provato in una build di debug, con uno script che clicca i comandi veri:** lezioni 1-2 complete con verifica superata, ripasso, 15 mani a 6 posti, 5 a 2 e 5 a 9, tutte rigiocate dal motore; Revisione; chiusura subito dopo una risposta.

**Diverso dal piano:** se LearnPoker è già aperto, la seconda copia non si chiude da sola: mostra un avviso e non carica né salva niente. Chiusa la prima, "Riprova" funziona. Da confermare con l'utente.

**Non verificato:** le due lezioni per intero nella build finale (lo sono in quella di debug, con la stessa interfaccia); uso con la rete spenta davvero (l'interfaccia è dentro l'app e non apre connessioni); macOS dalla 15 alla 27.2; primo avvio della build finale scaricata da un browser (fatto solo con la prova minima); "Esci" con la scorciatoia ⌘Q e ⌘W dalla tastiera (provate le voci di menu).
