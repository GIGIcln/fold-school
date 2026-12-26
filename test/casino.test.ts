import test from 'node:test'
import assert from 'node:assert/strict'
import { CASINO, halfRule } from '../src/course/casino.ts'
import { solution, type Exercise } from '../src/course/exercises.ts'
import { findTerm } from '../src/course/glossary.ts'

const exercises: Exercise[] = [...CASINO.steps.map((s) => s.exercise), ...CASINO.quiz]

/** Risposte trovate a mano, con il regolamento di Sanremo del 2020 davanti. */
const BY_HAND: Record<string, string> = {
  'cas-es-sedersi': 'Chiedi quali tavoli cash ci sono, Ti fai mettere in lista, Ti siedi quando chiamano il tuo nome, Giochi quando arriva il tuo big blind',
  'cas-es-buy-in': '300 €', // 100 × 3
  'cas-es-dealer': 'Lo dico subito e, se serve, chiedo il floor',
  'cas-es-rake': '16 €', // 16,5 per difetto
  'cas-es-puntare': 'Call 10',
  'cas-es-meta': 'Devi arrivare a 50',
  'cas-es-etichetta': 'Glielo dico a mano finita',
  'cas-es-showdown': 'Giro tutte e due le carte e faccio leggere il dealer',
  'cas-es-domande': '60 big blind', // 300 / 5
  'cas-q-profondita': '80 big blind', // 240 / 3
  'cas-q-rake': '4 €', // 4,5 per difetto
  'cas-q-cap': '25 €',
  'cas-q-prima-fiche': 'Un bet di 25',
  'cas-q-vedo-e': 'Il call',
  'cas-q-meta': '80 fiches', // minimo 50 + 30, confine 65
  'cas-q-due-tempi': 'String bet',
  'cas-q-turno': 'Il tuo raise a 40 vale',
  'cas-q-showdown': 'Il full',
  'cas-q-carte': 'Dopo averle mostrate, quando il piatto è davanti a me',
  'cas-q-aggiungere': 'No: posso aggiungerli solo prima della prossima mano',
  'cas-q-tasca': 'No: o gioco con tutto, o mi alzo',
  'cas-q-errore': 'Subito',
  'cas-q-ultimate': 'No: si gioca contro il banco',
  'cas-q-online': 'No: i consigli in tempo reale sono vietati',
  'cas-q-domanda': 'Quanto è il rake, e con quale cap?',
}

test('ogni risposta torna con quella trovata a mano', () => {
  assert.deepEqual(Object.fromEntries(exercises.map((e) => [e.id, solution(e)])), BY_HAND)
})

test('la regola del 50% dà i risultati degli esempi di Sanremo', () => {
  // Bet 200, raise a 1.000: il raise minimo è 1.800.
  assert.equal(halfRule(1000, 1800, 1300), 1000)
  assert.equal(halfRule(1000, 1800, 1399), 1000)
  assert.equal(halfRule(1000, 1800, 1400), 1800)
  assert.equal(halfRule(1000, 1800, 1795), 1800)
})

/** I numeri scritti nelle domande: se ne cambia uno, la risposta trovata a mano va rifatta. */
const IN_THE_PROMPT: Record<string, string> = {
  'cas-es-buy-in': '1/3 100',
  'cas-es-rake': '5 30 330',
  'cas-es-domande': '2/5 200 1.000 5 25 300',
  'cas-q-profondita': '1/3 240',
  'cas-q-rake': '5 25 90',
  'cas-q-cap': '5 25 700',
  'cas-q-meta': '20 50 70 50', // l’ultimo è il nome della regola
  'cas-es-puntare': '10 50 50 2020',
  'cas-es-meta': '30 50 36 2020',
  'cas-es-etichetta': '7',
  'cas-q-prima-fiche': '25 2020',
  'cas-q-vedo-e': '20 60 2020',
  'cas-q-turno': '40 2020',
  'cas-q-aggiungere': '80 200 200',
  'cas-q-tasca': '300 900 600 2020',
}

const numbers = (text: string) => (text.match(/\d+(?:[.,/]\d+)*/g) ?? []).join(' ')

test('i dati nelle domande sono quelli usati per la risposta trovata a mano', () => {
  assert.deepEqual(Object.fromEntries(exercises.filter((e) => /\d/.test(e.prompt)).map((e) => [e.id, numbers(e.prompt)])), IN_THE_PROMPT)
})

const bodies = Object.fromEntries(CASINO.steps.map((s) => [s.id, s.body.map((b) =>
  'p' in b ? b.p : 'list' in b ? b.list.join('\n') : 'steps' in b ? b.steps.join('\n') : 'caption' in b ? b.caption ?? '' : '').join('\n')]))

/** I numeri scritti nelle spiegazioni degli esercizi. */
const IN_THE_WHY: Record<string, string> = {
  'cas-es-buy-in': '3 100 3 300',
  'cas-es-dealer': '2020',
  'cas-es-rake': '5 330 16,5 16',
  'cas-es-puntare': '50',
  'cas-es-meta': '36',
  'cas-es-etichetta': '2020',
  'cas-es-domande': '300 5 60 100',
  'cas-q-profondita': '240 3 80',
  'cas-q-rake': '5 90 4,5 4',
  'cas-q-cap': '5 35',
  'cas-q-meta': '80 30 15 65 70',
  'cas-q-tasca': '900',
  'cas-q-errore': '2020',
}

test('i conti nelle spiegazioni sono quelli controllati', () => {
  assert.deepEqual(Object.fromEntries(exercises.filter((e) => /\d/.test(e.why)).map((e) => [e.id, numbers(e.why)])), IN_THE_WHY)
})

/** Il testo di un passo, o la domanda e la spiegazione di un esercizio. */
const written = (id: string) => {
  const exercise = exercises.find((e) => e.id === id)
  return bodies[id] ?? `${exercise!.prompt} ${exercise!.why}`
}

/** I numeri di ogni passo, nell’ordine in cui si leggono. Se ne cambia uno, va ricontrollato con docs/fonti.md o con un conto. */
const NUMBERS: Record<string, string> = {
  'cas-sedersi': '2020',
  'cas-buy-in': '2/5 2 5 200 2 100 2/5 100 5 500 2023 2/5 200 1.000 40 200 2026 2020',
  'cas-dealer': '2020',
  'cas-rake': '5 10 2020 5 60 30 50 60 0 190 5 9,5 9 1.300 5 65 30 30 1/2 2026 5,5 3,50 100 3,50 5 0,01/0,02 100 10',
  'cas-puntare': '30 2020 30 20',
  'cas-meta': '10 30 30 50 30 50 20 10 30 10 40 36 30 45 50 2020',
  'cas-etichetta': '2020',
  'cas-showdown': '2020',
}

test('ogni numero nei passi è quello controllato', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(bodies).filter(([, text]) => /\d/.test(text)).map(([id, text]) => [id, numbers(text)])), NUMBERS)
})

const IN_THE_TEXT: Record<string, string[]> = {
  'cas-buy-in': ['ti siedi con 200 fiches e il big blind è 2, quindi hai 100 big blind', '100 × 5 = 500 €', 'tra 200 e 1.000 €, cioè tra 40 e 200 big blind'],
  'cas-rake': ['è il 5%, al massimo 10 fiches', '“solitamente” del 5%, arrotondato per difetto all’euro', 'hai 10 secondi per decidere', 'Piatto di 50 €: sotto i 60 € non si paga. Rake: 0 €', 'Piatto di 190 €: il 5% è 9,5 €, arrotondato per difetto. Rake: 9 €', 'Piatto di 1.300 €: il 5% sarebbe 65 €, ma il cap è 30. Rake: 30 €',
    '5,5%, con un massimo di 3,50 €', 'Su un piatto da 100 € paghi 3,50 €; al tavolo di questa app sarebbero 5 fiches', 'a 0,01/0,02 € è di 100 big blind',
    'ammessa solo una semplice tabella delle mani da giocare quando nessuno, prima di te, ha fatto call o raise', 'tieni chiusa questa app'],
  'cas-puntare': ['Una fiche sola, senza parlare, è un call**', 'chi punta per primo dal flop in poi: lì vale per intero. Preflop no', 'davanti a te**, non nel mucchio al centro', 'resta un call'],
  'cas-dealer': ['prima che il dealer cominci a mescolare'],
  'cas-etichetta': ['hai un minuto, poi la mano è persa'],
  'cas-es-rake': ['arrotondato per difetto'],
  'cas-q-rake': ['arrotondato per difetto'],
  'cas-meta': ['almeno metà dell’aumento', 'fa raise a 30. Per te il call è 30 e il raise minimo 50', 'l’aumento è di 20. La metà è 10', '30 + 10 = 40', 'Metti 36 senza parlare: è sotto. Diventa un call da 30', 'Metti 45 senza parlare: è sopra. Devi completare il raise a 50'],
  'cas-q-meta': ['minimo è 80: 30 più del call. La metà è 15, quindi il confine è 65'],
}

test('i numeri nelle spiegazioni tornano', () => {
  for (const [id, wanted] of Object.entries(IN_THE_TEXT)) {
    for (const piece of wanted) assert.ok(written(id).includes(piece), `${id}: manca "${piece}"`)
  }
  const texts = [...Object.values(bodies), ...exercises.map((e) => `${e.prompt} ${e.why}`)]
  assert.ok(!texts.some((text) => /undefined|NaN|Infinity|\d\.\d{1,2}(?!\d)|\d\.\d{4}|\bil (?:1|8|11|8\d)%/.test(text)))
})

/** Le frasi che dicono una regola o i fatti di una domanda, controllate su docs/fonti.md. Chi ne cambia una la ricontrolla lì, poi la aggiorna qui. */
const RULES: Record<string, string[]> = {
  'cas-sedersi': [
    '**Ogni sala ha il suo**, e può cambiarlo',
    'il nome è simile, ma è un altro gioco, contro il banco',
    'Il posto lo assegna il responsabile dei tavoli, il [[floor]]',
    'se ti chiamano e non rispondi, finisci in fondo alla lista',
    'al tavolo o alla cassa: dipende dalla sala. Le banconote non si giocano',
    'puoi anche entrare subito, pagando una cifra pari al big blind, ma non se ti siedi tra il bottone e il big blind',
  ],
  'cas-buy-in': [
    '“2/5” vuol dire small blind 2 e big blind 5',
    'un [[buy-in]] minimo e spesso uno massimo',
    'giochi solo con le fiches che avevi davanti all’inizio della mano. Puoi aggiungerne **tra una mano e l’altra**',
    'in vista, con quelle di valore più alto davanti',
    'non puoi metterne via una parte per proteggere una vincita. Se vuoi tenerla, ti alzi con tutto',
    'A fine novembre 2026 ha chiuso',
  ],
  'cas-dealer': [
    'Non gioca contro di te e non ha interesse a farti perdere',
    'Se c’è un dubbio o una lite, decide il floor. Chiamarlo è normale, non è un’accusa',
    'una decisione su un piatto si può chiedere solo prima che inizi la mano dopo',
    'in [[no-limit]], il dealer non è tenuto a dirtelo durante la mano',
    'Se finiscono tra gli scarti, di solito la mano è persa',
  ],
  'cas-es-dealer': [
    'Il dealer dà il piatto a un altro',
    'il risultato è definitivo appena il dealer comincia a mescolare per la mano dopo',
    'Le fiches degli altri non si toccano mai',
  ],
  'cas-rake': [
    'Non si prende se la mano finisce prima del flop, se il piatto si divide o se è sotto i 60 €',
    'Il cap non è scritto; da un esempio si ricava che era di 30 €',
    'La sala può cambiare percentuale e cap quando vuole. Altrove la percentuale può essere più alta, oppure si paga a tempo',
    'se nella mano entrano almeno cinque giocatori',
    'il massimo è molto più alto in proporzione',
    'Le regole del gioco sono le stesse',
    'sono problemi del tavolo vero',
    'Consigli in tempo reale e raccolte di tabelle più complete sono vietati, anche senza tavoli aperti: **finché il programma di PokerStars è acceso',
  ],
  'cas-puntare': [
    '**di’ che cosa fai prima di muovere le fiches.**',
    'Se dici “call” hai chiamato, anche se ci ripensi',
    'Mettere il call e poi tornare allo stack per il raise è una [[string bet]]',
    'anche se vale molto di più',
    '**Battere la mano sul tavolo è un check.**',
    'Anche una dichiarazione fatta prima del tempo ti impegna, a meno che nel frattempo qualcuno prima di te punti o rilanci',
    '“raise a 30”, non “raise di 20”',
  ],
  'cas-es-puntare': [
    'Ada punta 10. Vuoi fare raise a 50: senza dire niente metti davanti a te una sola fiche da 50',
    'Una fiche sola senza annuncio è un call, e il dealer ti dà il resto',
  ],
  'cas-meta': [
    'Se senza parlare metti più del call, ma meno del raise minimo, la puntata è sbagliata e va corretta',
    'almeno due fiches: una sola è un call',
    'Se invece avevi detto “raise”, con le regole di Sanremo del 2020 lo completi al minimo in ogni caso',
    '**Con un annuncio chiaro non entra mai in gioco.**',
  ],
  'cas-es-meta': [
    'Il call è 30, il raise minimo 50. Dici “raise” e metti 36',
    'la parola conta più delle fiches: si completa al minimo. Senza la parola, 36 sarebbe stato un call',
  ],
  'cas-etichetta': [
    '**Non parlare della mano mentre si gioca**, neanche se hai foldato',
    'Non chiedere consigli e non darne',
    '**Se mostri le carte a uno, le mostri a tutti.**',
    'quando tocca a te. Mai lanciare le carte o le fiches',
    'se però un altro chiede il tempo',
    '**Niente telefono né auricolari**, e solo italiano o inglese',
    '**Non commentare come giocano gli altri.**',
  ],
  'cas-es-etichetta': [
    'Hai foldato A-7. Al flop escono due assi, e due giocatori sono ancora in gioco',
    'saprebbe che un asso non c’è più',
    'è vietato anche se chi chiede è fuori dalla mano',
  ],
  'cas-showdown': [
    'mostra per primo chi ha fatto l’ultimo bet o raise al river. Se nessuno ha puntato, il primo dopo il bottone',
    'per vincere anche solo una parte del piatto devi mostrare **tutte e due le carte**',
    '**contano le carte, non quello che dici.**',
    '**gira sempre tutte e due le carte e lascia leggere il dealer.**',
    'una mano finita nel [[muck]] di solito non torna indietro',
    'non lasciare le carte finché il piatto non è davanti a te',
  ],
  'cas-es-showdown': [
    'Bruno mostra una doppia coppia. Tu hai una coppia, ma sul board ci sono quattro carte vicine',
    'Mostrare non costa niente, buttare una scala costa il piatto',
  ],
  'cas-q-profondita': [
    'Lo small blind non conta',
  ],
  'cas-q-cap': [
    'oltre il cap non si va',
  ],
  'cas-q-prima-fiche': [
    'Al flop sei il primo a parlare. Metti una sola fiche da 25, senza dire niente',
    'Dal flop in poi, se nessuno ha ancora puntato, la fiche vale per intero. È un call quando c’è già una puntata, e preflop i bui lo sono',
  ],
  'cas-q-vedo-e': [
    'Bruno punta 20. Tu dici: “Call… anzi, raise a 60”',
    'La prima dichiarazione ti impegna',
  ],
  'cas-q-due-tempi': [
    'Senza parlare metti davanti a te le fiches del call, poi torni al tuo stack',
    'di solito resta un call',
  ],
  'cas-q-turno': [
    'Dici “raise a 40” quando toccava ancora ad Ada. Lei fa call',
    'Una dichiarazione fuori turno ti impegna. Ti liberava solo una nuova puntata o un raise di chi doveva parlare prima di te',
  ],
  'cas-q-showdown': [
    'annunci “doppia coppia”, ma le tue carte sul tavolo formano un full',
    'Allo showdown le carte parlano da sole',
  ],
  'cas-q-carte': [
    'Al river Dino ha chiamato e dice: “Hai vinto tu”',
    'Per vincere il piatto le tue due carte vanno scoperte. Le parole di Dino non sono un fold',
  ],
  'cas-q-aggiungere': [
    'Hai 80 € di fiches davanti e 200 € in banconote nel portafoglio. Ti arrivano due assi',
    'Vale quello che avevi davanti all’inizio della mano',
    'solo entro il limite che avevi deciso prima di uscire',
  ],
  'cas-q-tasca': [
    'Ti sei seduto con 300 € e ora ne hai 900. Vuoi metterne via 600 e continuare',
    'Chi ha perso quelle fiches deve poterle rivincere',
  ],
  'cas-q-errore': [
    'il dealer ha contato male il piatto',
    'quando il dealer comincia a mescolare per la mano dopo, non si torna più indietro',
  ],
  'cas-q-ultimate': [
    '“Niente cash game, ma abbiamo l’Ultimate Texas Hold’em”',
    'non ci sono avversari da leggere né da far foldare',
    'È un gioco da casinò con regole e premi suoi',
  ],
  'cas-q-online': [
    'ammessa solo una semplice tabella delle mani da giocare quando nessuno, prima di te, ha fatto call o raise',
    'Uno strumento che ti dice che cosa fare è vietato',
    'non mentre giochi',
  ],
  'cas-q-domanda': [
    'Il rake esce dai piatti, chiunque vinca. A parità di percentuale, un cap più basso ti costa meno',
  ],
}

test('le regole scritte sono quelle controllate sulle fonti', () => {
  for (const [id, wanted] of Object.entries(RULES)) {
    for (const piece of wanted) assert.ok(written(id).includes(piece), `${id}: manca "${piece}"`)
  }
})

test('le voci di glossario usate qui dicono la cosa giusta', () => {
  assert.match(findTerm('cap')!.meaning, /^Il massimo che la sala può trattenere/)
  assert.match(findTerm('floor')!.meaning, /assegna i posti e decide quando c’è un dubbio/)
  assert.match(findTerm('dealer')!.meaning, /non gioca/)
  assert.match(findTerm('string bet')!.meaning, /in più movimenti senza averla annunciata.*resta un call/)
  assert.match(findTerm('muck')!.meaning, /senza mostrarle/)
  assert.match(findTerm('Ultimate Texas Hold’em')!.meaning, /contro il banco.*Non è il \[\[cash game\]\]/)
})

test('le regole di una sala portano il nome e l’anno, e la lezione invita a chiedere', () => {
  assert.match(bodies['cas-sedersi'], /Casinò di Sanremo del febbraio 2020/)
  for (const text of [...Object.values(bodies), ...exercises.map((e) => `${e.prompt} ${e.why}`)]) {
    if (text.includes('Sanremo')) assert.match(text, /Sanremo del (?:febbraio )?2020/)
  }
  assert.match(bodies['cas-sedersi'], /prima di giocare, chiedi come funziona/)
  assert.match(bodies['cas-buy-in'], /nel 2023.*Mendrisio.*sigla di un’altra variante.*ha chiuso la sala da poker, non il casinò/)
  assert.match(bodies['cas-rake'], /PokerStars\.it, tavoli 1\/2 €, dicembre 2026/)
  for (const word of ['Bui', 'Buy-in', 'Rake', 'Valuta', 'cap', 'ora', 'documento']) assert.ok(bodies['cas-domande'].includes(word), word)
})

test('ogni domanda si capisce da sola: verifica e ripasso le mescolano', () => {
  for (const e of exercises) assert.doesNotMatch(e.prompt, /\b(?:stess[ao] (?:sala|situazione|mano)|come prima|di prima)\b/i, e.id)
})
