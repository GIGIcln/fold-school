import test from 'node:test'
import assert from 'node:assert/strict'
import { CASINO, halfRule } from '../src/course/casino.ts'
import { solution, type Exercise } from '../src/course/exercises.ts'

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

/** I numeri scritti in ogni domanda con un conto: se ne cambia uno, la risposta trovata a mano va rifatta. */
const IN_THE_PROMPT: Record<string, string> = {
  'cas-es-buy-in': '1/3 100',
  'cas-es-rake': '5 30 330',
  'cas-es-domande': '2/5 200 1.000 5 25 300',
  'cas-q-profondita': '1/3 240',
  'cas-q-rake': '5 25 90',
  'cas-q-cap': '5 25 700',
  'cas-q-meta': '20 50 70 50', // l’ultimo è il nome della regola
}

test('i dati nelle domande sono quelli usati per la risposta trovata a mano', () => {
  const numbers = (text: string) => (text.match(/\d+(?:[.,/]\d+)*/g) ?? []).join(' ')
  assert.deepEqual(Object.fromEntries(exercises.filter((e) => e.kind === 'number').map((e) => [e.id, numbers(e.prompt)])), IN_THE_PROMPT)
})

const bodies = Object.fromEntries(CASINO.steps.map((s) => [s.id, s.body.map((b) =>
  'p' in b ? b.p : 'list' in b ? b.list.join('\n') : 'steps' in b ? b.steps.join('\n') : 'caption' in b ? b.caption ?? '' : '').join('\n')]))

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
    const exercise = exercises.find((e) => e.id === id)
    const text = bodies[id] ?? `${exercise!.prompt} ${exercise!.why}`
    for (const piece of wanted) assert.ok(text.includes(piece), `${id}: manca "${piece}"`)
  }
  const texts = [...Object.values(bodies), ...exercises.map((e) => `${e.prompt} ${e.why}`)]
  assert.ok(!texts.some((text) => /undefined|NaN|Infinity|\d\.\d{1,2}(?!\d)|\d\.\d{4}|\bil (?:1|8|11|8\d)%/.test(text)))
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
