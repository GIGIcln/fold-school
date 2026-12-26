import test from 'node:test'
import assert from 'node:assert/strict'
import { solution, type Exercise } from '../src/course/exercises.ts'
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

/** I numeri scritti in ogni domanda con un conto: se ne cambia uno, la risposta trovata a mano va rifatta. */
const IN_THE_PROMPT: Record<string, string> = {
  'soldi-es-realta': '32 37,5 200',
  'soldi-es-rake': '240', // in sei, scritto a parole
  'soldi-es-bankroll': '3.000 2/5 100',
  'soldi-q-costo': '28 300',
  'soldi-q-buy-in': '2.400 1/3 100',
  'soldi-q-ore': '25 1.000',
}

test('i dati nelle domande sono quelli usati per la risposta trovata a mano', () => {
  const numbers = (text: string) => (text.match(/\d+(?:[.,/]\d+)*/g) ?? []).join(' ')
  assert.deepEqual(Object.fromEntries(exercises.filter((e) => e.kind === 'number').map((e) => [e.id, numbers(e.prompt)])), IN_THE_PROMPT)
})

const bodies = Object.fromEntries(SOLDI.steps.map((s) => [s.id, s.body.map((b) => ('p' in b ? b.p : 'list' in b ? b.list.join('\n') : '')).join('\n')]))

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
    const exercise = exercises.find((e) => e.id === id)
    const text = bodies[id] ?? `${exercise!.prompt} ${exercise!.why}`
    for (const piece of wanted) assert.ok(text.includes(piece), `${id}: manca "${piece}"`)
  }
  const texts = [...Object.values(bodies), ...exercises.map((e) => `${e.prompt} ${e.why}`)]
  assert.ok(!texts.some((text) => /undefined|NaN|Infinity|\d\.\d{1,2}(?!\d)|\d\.\d{4}|\bil (?:1|8|11|8\d)%/.test(text)))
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
