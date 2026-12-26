import test from 'node:test'
import assert from 'node:assert/strict'
import { solution, type Exercise } from '../src/course/exercises.ts'
import { findTerm } from '../src/course/glossary.ts'
import { SOLDI } from '../src/course/soldi.ts'
import { handName, openRange } from '../src/strategy/ranges.ts'

const exercises: Exercise[] = [...SOLDI.steps.map((s) => s.exercise), ...SOLDI.quiz]

/** Risposte trovate a mano. */
const BY_HAND: Record<string, string> = {
  'soldi-es-realta': '11 giocatori', // 75 − 64
  'soldi-es-rake': '40 fiches', // 240 / 6
  'soldi-es-serata': 'Quasi niente: sono troppo poche mani',
  'soldi-es-bankroll': '6 buy-in', // 3.000 / 500
  'soldi-es-limite': 'Mi alzo: il limite era 300',
  'soldi-es-tilt': 'Fold, e mi prendo una pausa',
  'soldi-es-alzarsi': 'Nessuna di queste',
  'soldi-es-aiuto': 'Parlargliene, e chiamare insieme un numero di aiuto',
  'soldi-q-studio': 'Circa uno su tre',
  'soldi-q-limiti': 'Non si può dire: dal vivo mancano dati simili',
  'soldi-q-pari': 'Perdono tutti',
  'soldi-q-costo': '84 fiches', // 28 × 3
  'soldi-q-buy-in': '8 buy-in', // 2.400 / 300
  'soldi-q-ore': '40 ore', // 1.000 / 25
  'soldi-q-che-cosa': 'Quelli che posso perdere tutti senza conseguenze',
  'soldi-q-grande': 'Gli dura di più, ma in media perde lo stesso',
  'soldi-q-perse': 'Il risultato dice poco: riguardo le mie decisioni',
  'soldi-q-quando': 'Prima di uscire di casa',
  'soldi-q-rispettare': 'Portare solo quei soldi, senza bancomat né carta di credito',
  'soldi-q-segnale': 'Chiami con mani deboli per rifarti di un piatto perso',
  'soldi-q-vincendo': 'È tilt anche questo',
  'soldi-q-recuperare': 'Se arrivassi adesso, mi siederei a questo tavolo?',
  'soldi-q-chiamare': 'Anche per un dubbio, o per una persona vicina',
}

test('ogni risposta torna con quella trovata a mano', () => {
  assert.deepEqual(Object.fromEntries(exercises.map((e) => [e.id, solution(e)])), BY_HAND)
})

/** I numeri scritti nelle domande: se ne cambia uno, la risposta trovata a mano va rifatta. */
const IN_THE_PROMPT: Record<string, string> = {
  'soldi-es-realta': '32 37,5 200',
  'soldi-es-rake': '240', // in sei, scritto a parole
  'soldi-es-bankroll': '3.000 2/5 100',
  'soldi-q-costo': '28 300',
  'soldi-q-buy-in': '2.400 1/3 100',
  'soldi-q-ore': '25 1.000',
  'soldi-es-limite': '300 200',
  'soldi-es-tilt': '7 2 4',
  'soldi-es-alzarsi': '150',
  'soldi-q-recuperare': '200',
}

const numbers = (text: string) => (text.match(/\d+(?:[.,/]\d+)*/g) ?? []).join(' ')

test('i dati nelle domande sono quelli usati per la risposta trovata a mano', () => {
  assert.deepEqual(Object.fromEntries(exercises.filter((e) => /\d/.test(e.prompt)).map((e) => [e.id, numbers(e.prompt)])), IN_THE_PROMPT)
})

const bodies = Object.fromEntries(SOLDI.steps.map((s) => [s.id, s.body.map((b) => ('p' in b ? b.p : 'list' in b ? b.list.join('\n') : '')).join('\n')]))

/** I numeri scritti nelle spiegazioni degli esercizi. */
const IN_THE_WHY: Record<string, string> = {
  'soldi-es-realta': '37,5 32 5,5 200 11',
  'soldi-es-rake': '240 6 40',
  'soldi-es-serata': '10 100 28',
  'soldi-es-bankroll': '100 5 500 3.000 500 6',
  'soldi-es-tilt': '4',
  'soldi-q-studio': '32 37,5',
  'soldi-q-costo': '28 3 84',
  'soldi-q-buy-in': '100 3 300 2.400 300 8',
  'soldi-q-ore': '1.000 25 40',
}

test('i conti nelle spiegazioni sono quelli controllati', () => {
  assert.deepEqual(Object.fromEntries(exercises.filter((e) => /\d/.test(e.why)).map((e) => [e.id, numbers(e.why)])), IN_THE_WHY)
})

/** Il testo di un passo, o la domanda e la spiegazione di un esercizio. */
const written = (id: string) => {
  const exercise = exercises.find((e) => e.id === id)
  return bodies[id] ?? `${exercise!.prompt} ${exercise!.why}`
}

/** I numeri di ogni passo, nell’ordine in cui si leggono, senza le righe delle simulazioni: quelle hanno un controllo loro. */
const NUMBERS: Record<string, string> = {
  'soldi-realta': '2015 600.000 2009 2010 32 37,5',
  'soldi-rake': '6 28 28 6 168 6,6 28 14',
  'soldi-serata': '260 28 28 20 30 10.000 400',
  'soldi-bankroll': '10.000',
  'soldi-limite': '300',
  'soldi-aiuto': '800 558822 10 16 0800 040 080 24 24 26 2026',
}

test('ogni numero nei passi è quello controllato', () => {
  const fixed = (text: string) => text.split('\n').filter((line) => !/^\*\*(?:dopo|con) /.test(line)).join('\n')
  assert.deepEqual(Object.fromEntries(Object.entries(bodies).filter(([, text]) => /\d/.test(fixed(text))).map(([id, text]) => [id, numbers(fixed(text))])), NUMBERS)
})

const IN_THE_TEXT: Record<string, string[]> = {
  'soldi-realta': ['PLOS ONE nel 2015', 'oltre 600.000 giocatori', 'il 32%', 'il 37,5%'],
  'soldi-rake': ['circa **28 fiches a testa ogni cento mani**', '28 × 6 = 168 fiches', 'in media 6,6 [[big blind]] ogni cento mani', 'Qui 28 fiches sono 14 big blind, circa il doppio'],
  'soldi-serata': ['entro 260 fiches dalla sua media circa sette volte su dieci', 'perde in media 28 fiches', 'da 20 a 30 all’ora. È una stima', 'ne servono 10.000, cioè circa 400 ore'],
  'soldi-es-serata': ['circa 10 volte su 100'], // (1 − 0,543)³ = 0,096
  'soldi-es-rake': ['Siete in sei'],
  'soldi-limite': ['al massimo un buy-in', 'Bancomat e carta di credito restano a casa'],
  'soldi-bankroll': ['con 5 buy-in**, 1.000 fiches', 'con 10 buy-in**, 2.000 fiches', 'con 20 buy-in**, 4.000 fiches'],
  'soldi-es-realta': ['37,5% − 32% = 5,5%'],
}

test('i numeri nelle spiegazioni tornano', () => {
  for (const [id, wanted] of Object.entries(IN_THE_TEXT)) {
    for (const piece of wanted) assert.ok(written(id).includes(piece), `${id}: manca "${piece}"`)
  }
  const texts = [...Object.values(bodies), ...exercises.map((e) => `${e.prompt} ${e.why}`)]
  assert.ok(!texts.some((text) => /undefined|NaN|Infinity|\d\.\d{1,2}(?!\d)|\d\.\d{4}|\bil (?:1|8|11|8\d)%/.test(text)))
})

/** Le frasi che dicono un fatto, un consiglio o i dati di una domanda. Chi ne cambia una la ricontrolla su docs/fonti.md, poi la aggiorna qui. */
const RULES: Record<string, string[]> = {
  'soldi-realta': [
    '**La maggior parte dei giocatori di poker perde.**',
    'le fiches che uno vince le perde un altro, e da molti piatti la sala toglie il rake. Tutti insieme, i giocatori possono solo perdere',
    'tra il 2009 e il 2010. Dopo il rake era in attivo **il 32%**. Senza rake sarebbe stato il 37,5%',
    'Dal vivo non abbiamo trovato dati simili',
    'Essere in attivo in quel periodo non vuol dire vincere a lungo andare',
    'Non ti promette di finire tra quelli in attivo, e nessuno può farlo',
  ],
  'soldi-rake': [
    'lo paga chi ha appena vinto un piatto',
    'sono quelli usciti dal tavolo con il rake',
    'per andare in pari non basta giocare bene quanto gli altri: **devi giocare meglio, abbastanza da coprire il rake.**',
  ],
  'soldi-es-rake': [
    'giocate tutti ugualmente bene',
    'in media siete tutti sotto',
  ],
  'soldi-serata': [
    'Quasi niente, per via della [[varianza]]',
    'oscillazioni molto più grandi di quello che si vince o si perde in media',
    'nessuno ha giocato davvero quelle mani',
    'a tutti e tre diamo le oscillazioni del bot solido',
    'supera il rake di altrettanto, 28 fiches',
    'Ecco quanti si trovano in perdita',
    'secondo una guida, dal vivo',
    'In quel tempo i tre si distinguono appena',
    'E se vinci le prime serate, non sai ancora quale dei tre sei. **La cosa più probabile, per chi comincia, è essere il primo o stare peggio.** Non è una misura, è una nostra deduzione: la maggior parte dei giocatori perde, e chi comincia ha ancora molto da imparare.',
  ],
  'soldi-es-serata': [
    'Le tue prime tre serate al casinò finiscono tutte in attivo',
    'anche a chi in media perde 28 fiches ogni cento mani',
  ],
  'soldi-bankroll': [
    'messi da parte **solo** per giocare',
    'se li perdi tutti, nella tua vita non cambia niente',
    'Affitto, bollette, risparmi e soldi degli altri non ne fanno parte. Mai giocare con soldi presi in prestito',
    'anche chi gioca bene ne perde diversi di fila',
    'Quanti lo finiscono entro 10.000 mani',
    'contando anche quelle in mezzo, i numeri sarebbero un po’ più alti',
    '**Un bankroll grande non fa vincere chi in media perde:** gli allunga i tempi e basta',
    'scendi di bui o smetti per un po’. Non si ricarica per rifarsi',
  ],
  'soldi-limite': [
    'Prima di uscire di casa',
    '**Parti da quanto puoi perdere senza conseguenze.**',
    'Se è troppo, quel tavolo non fa per te. È un consiglio nostro, non una regola',
    '**Porta solo quei soldi.**',
    '**Il limite non si alza.**',
    'Un limite non ti fa vincere di più',
  ],
  'soldi-es-limite': [
    'Il tuo limite era 300 € e li hai persi',
    'un amico ti offre altri 200 €',
    'i soldi prestati non sono mai nel bankroll',
  ],
  'soldi-tilt': [
    'quando le emozioni decidono al posto tuo',
    'anche la noia, la stanchezza, l’alcol o una grossa vincita fanno lo stesso effetto',
    'Chi è in tilt spesso non se ne accorge',
    'punti di più per recuperare in fretta',
    'chiami quando sai di essere battuto',
    'Se quando torni ci pensi ancora, la serata è finita',
    'Saltare una mano costa al massimo i bui, giocarla in tilt può costare lo stack',
  ],
  'soldi-es-tilt': [
    'Due mani dopo hai J-4 da UTG',
    'J-4 da UTG è un fold ogni volta',
  ],
  'soldi-alzarsi': [
    'puoi andartene quando vuoi',
    'hai raggiunto il limite di soldi o di tempo',
    'sei stanco, arrabbiato, o hai bevuto',
    'sono rimasti solo giocatori più bravi di te',
    '“Sono sotto” non è un motivo per restare',
    'la prossima mano non ti deve niente',
    'Se la risposta è no, alzati',
    'riguarda le decisioni e non il risultato',
  ],
  'soldi-es-alzarsi': [
    'È l’una, avevi deciso di smettere a mezzanotte e sei sotto di 150 €',
    'Essere sotto non cambia le prossime mani, e le carte non ricordano le precedenti',
  ],
  'soldi-aiuto': [
    'Il poker dal vivo è gioco d’azzardo, e a qualcuno rovina la vita',
    'L’Istituto Superiore di Sanità descrive il disturbo da gioco come un bisogno di giocare difficile da controllare, che può portare a debiti, a bugie, a problemi con il lavoro e la famiglia',
    'se giochi soldi che ti servono, se torni per rifarti, se nascondi a qualcuno quanto perdi. **Anche un solo sì è un buon motivo per parlarne**',
    'Chiamare serve anche solo per un dubbio, tuo o su una persona vicina',
    'Se un numero non è più attivo, cerca su quei siti quello aggiornato',
    'Risponde 24 ore su 24, è anonimo, anche in italiano',
    '**In Ticino, di persona:** i consultori di Ingrado (GAT-P) seguono chi gioca e i familiari',
    'sui siti di Istituto Superiore di Sanità, Gespa e Ingrado',
  ],
  'soldi-es-aiuto': [
    'Un amico ha perso i soldi dell’affitto, non l’ha detto a casa e vuole tornare al casinò per recuperarli',
    'Rincorrere le perdite e nasconderle sono due segnali seri',
  ],
  'soldi-q-studio': [
    'quanti erano in attivo dopo il rake',
    'Il 32%. Senza rake sarebbero stati il 37,5%: comunque meno della metà',
  ],
  'soldi-q-limiti': [
    'giocatori di cash game online',
    'Misure fatte dal vivo non ne abbiamo trovate',
  ],
  'soldi-q-pari': [
    'Sei giocatori ugualmente bravi giocano insieme per anni, in una sala che prende il rake',
    'Il rake invece esce dal tavolo e non torna',
  ],
  'soldi-q-costo': [
    'Devi vincerne altrettante agli altri solo per andare in pari',
  ],
  'soldi-q-ore': [
    'E mille mani sono ancora poche per capire se sei in attivo',
  ],
  'soldi-q-che-cosa': [
    'Se perderli cambia qualcosa nella tua vita, non sono bankroll',
  ],
  'soldi-q-grande': [
    'Uno che in media perde raddoppia il suo bankroll',
    'assorbe la sfortuna, non gli errori né il rake. Con una media negativa allunga solo i tempi',
  ],
  'soldi-q-perse': [
    'Hai perso quattro serate di fila',
    'Quattro serate sono poche mani',
  ],
  'soldi-q-quando': [
    'Al tavolo stanchezza e perdite spingono a spostarlo',
  ],
  'soldi-q-segnale': [
    'A decidere è il piatto di prima, non la mano che hai',
  ],
  'soldi-q-vincendo': [
    'Quelle fiches sono tue come le altre. L’euforia peggiora le decisioni',
  ],
  'soldi-q-recuperare': [
    'Quello che hai perso non cambia le mani che verranno',
  ],
  'soldi-q-chiamare': [
    'Prima se ne parla, meglio è. Anche il poker dal vivo è gioco d’azzardo',
  ],
}

test('le regole scritte sono quelle controllate sulle fonti', () => {
  for (const [id, wanted] of Object.entries(RULES)) {
    for (const piece of wanted) assert.ok(written(id).includes(piece), `${id}: manca "${piece}"`)
  }
})

test('nessuna frase promette guadagni', () => {
  const texts = [SOLDI.summary, ...Object.values(bodies), ...exercises.map((e) => `${e.prompt} ${e.why}`)]
  for (const text of texts) {
    assert.doesNotMatch(text, /\b(?:finirai|vincerai|guadagnerai|diventerai|ti garanti\w*|garantit\w*|sicuramente|di sicuro)\b/i)
  }
})

test('le voci di glossario usate qui dicono la cosa giusta', () => {
  assert.match(findTerm('bankroll')!.meaning, /solo per giocare.*si possono perdere tutti senza conseguenze/)
  assert.match(findTerm('tilt')!.meaning, /giochi peggio di come sai\. La cura è alzarsi/)
  assert.match(findTerm('varianza')!.meaning, /chi gioca bene può perdere a lungo, e chi gioca male vincere/)
  assert.match(findTerm('rake')!.meaning, /è il 5%, al massimo 10 fiches: si arrotonda per difetto e non si paga se la mano finisce prima del \[\[flop\]\] o se il \[\[piatto\]\] si divide/)
})

/** Le tre quote di ogni riga: chi paga il rake, chi va in pari, chi vince un po'. */
const rows = (id: string, start: string) => bodies[id].split('\n').filter((line) => line.startsWith(start))
  .map((line) => /:(?:\*\*)? (\d+) su 100 .*?, (\d+) tra .*?, (\d+) tra /.exec(line)!.slice(1).map(Number))

test('le simulazioni mostrate sono tipiche: tornano con il conto esatto, fatto fuori dall’app', () => {
  // Curva normale, scarto 260: media / scarto vale 0,108 per cento mani, 0,341 per mille, 1,077 per diecimila.
  const losing = [[54.3, 50, 45.7], [63.3, 50, 36.7], [85.9, 50, 14.1]]
  // Formula della rovina per un moto con deriva, con la barriera corretta perché si guarda ogni cento mani.
  const broke = [[90.4, 65.8, 34.8], [76.7, 40.8, 12.9], [41.8, 11.0, 1.3]]
  // Scarto normale del sorteggio: 0,25 punti con 40.000 giocatori, 1,1 con 2.000. Il resto è arrotondamento.
  for (const [shown, exact, tolerance] of [[rows('soldi-serata', '**dopo'), losing, 1], [rows('soldi-bankroll', '**con'), broke, 3]] as const) {
    assert.equal(shown.length, 3)
    shown.forEach((row, i) => row.forEach((value, j) => assert.ok(Math.abs(value - exact[i][j]) <= tolerance, `${value} invece di ${exact[i][j]}`)))
  }
})

test('J-4 da UTG è davvero fuori dalla tabella', () => {
  const names = new Set(openRange(3, 0, 6)!.range.map(handName))
  assert.ok(names.has('AA'))
  assert.ok(!names.has('J4s') && !names.has('J4o'))
})

test('il dato dello studio porta i suoi limiti, e le medie simulate sono dette ipotesi', () => {
  assert.match(bodies['soldi-realta'], /partite \*\*online\*\*, non dal vivo/)
  assert.match(bodies['soldi-realta'], /non comprende i bonus/)
  assert.match(bodies['soldi-serata'], /ipotesi nostre\*\*, non previsioni/)
  assert.match(bodies['soldi-rake'], /non vale per tutte le sale/)
})

test('i numeri di aiuto sono quelli controllati, con la data del controllo', () => {
  assert.match(bodies['soldi-aiuto'], /Italia: 800 558822\.\*\*.*Istituto Superiore di Sanità\. Dal lunedì al venerdì, dalle 10 alle 16/)
  assert.match(bodies['soldi-aiuto'], /Svizzera: 0800 040 080\.\*\*.*Risponde 24 ore su 24/)
  assert.match(bodies['soldi-aiuto'], /La sera e nel fine settimana il numero italiano è chiuso/)
  assert.match(bodies['soldi-aiuto'], /controllati il 26 dicembre 2026/)
})
