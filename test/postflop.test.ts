import test from 'node:test'
import assert from 'node:assert/strict'
import { advise } from '../src/coach/advise.ts'
import { POSTFLOP } from '../src/course/postflop.ts'
import { solution, type Exercise } from '../src/course/exercises.ts'

const exercises: Exercise[] = [...POSTFLOP.steps.map((s) => s.exercise), ...POSTFLOP.quiz]

/** Risposte trovate a mano. */
const BY_HAND: Record<string, string> = {
  'post-es-board': 'K♦ 8♠ 3♣, K♥ 8♥ 3♣, 9♥ 8♥ 6♣',
  'post-es-set': '6 combinazioni', // 3 + 3
  'post-es-cbet': '40%', // 8 / 20
  'post-es-valore': 'Bet 24', // metà di 47
  'post-es-semibluff': 'Q♥ J♥',
  'post-es-piatto': '80 fiches', // 10 × 2 × 2 × 2
  'post-es-quanto': 'Metà piatto', // 25% contro 9 / 46 = 19,6%
  'post-es-difesa': 'Call 24',
  'post-q-asciutto': 'Flop C',
  'post-q-scala': 'Chi ha 10-7',
  'post-q-tris': '8 combinazioni', // 2 × 4
  'post-q-linea': 'Check al flop, Punta al flop, Punta al flop e al turn, Punta su tutte le street',
  'post-q-bluff-piatto': '50%', // 20 / 40
  'post-q-bluff-piccolo': '25%', // 10 / 40
  'post-q-due-avversari': '36%', // 0,6 × 0,6
  'post-q-tre': 'Check',
  'post-q-valore': 'Quando possono chiamarti abbastanza mani peggiori della tua',
  'post-q-river': 'Bet 24',
  'post-q-showdown': 'Perché se punti foldano le mani che batti e chiamano quelle che ti battono',
  'post-q-river-mancato': '33%', // 20 / 60
  'post-q-semibluff': 'Puoi vincere anche se ti chiamano',
  'post-q-cresce': '90 fiches', // 10 × 3 × 3
  'post-q-importo': 'Ti chiama quando bluffi e folda quando sei forte',
  'post-q-jj': 'Fold',
  'post-q-9': 'Call 6',
  'post-q-investito': 'Niente: conta solo quanto costa il call e quante volte vinci',
}

test('ogni risposta torna con il conto fatto a mano', () => {
  assert.deepEqual(Object.fromEntries(exercises.map((e) => [e.id, solution(e)])), BY_HAND)
})

const bodies = Object.fromEntries(POSTFLOP.steps.map((s) => [s.id, s.body.map((b) =>
  'p' in b ? b.p : 'list' in b ? b.list.join('\n') : 'steps' in b ? b.steps.join('\n') : 'caption' in b ? b.caption ?? '' : '').join('\n')]))

/** I numeri scritti nelle spiegazioni. Quelli del coach sono stati letti nei suoi consigli, gli altri rifatti a mano. */
const IN_THE_TEXT: Record<string, string[]> = {
  'post-board': ['da almeno 8 outs, il 25% delle volte', 'neanche una coppia, il 57% delle volte', 'oltre alla coppia del board il 73% delle volte'],
  'post-range': [
    'il 70% se uno chiama, il 50% se punta, il 25% se rilancia',
    'fa check: 504 combinazioni. La tua equity: 73%', 'al flop: 258 combinazioni. La tua equity: 60%', 'al turn: 134 combinazioni. La tua equity: 36%', 'al river: 73 combinazioni. La tua equity: 0%',
  ],
  'post-cbet': ['ci sono 11 fiches e ne punti 6', '6 / (11 + 6) = 35%'], // 5 + 5 + 1
  'post-valore': ['l’87% di equity', 'almeno il 60%'],
  'post-bluff': ['flush draw: 9 outs', '19,1% × 23 − 6 = −1,6 fiches', '1,6 / (11 + 1,6) = 13%', 'servirebbe il 35%'],
  'post-controllo': ['12 + 6 + 6 = 24', '24 + 12 + 12 = 48', '48 + 24 + 24 = 96, otto volte', 'è ancora il 57%', 'a circa il 43%'],
  'post-quanto': [
    'Un terzo del piatto:** a chi chiama serve il 20% di equity, un bluff deve riuscire il 25%', // (1/3) / (5/3); (1/3) / (4/3)
    'Metà piatto:** a chi chiama serve il 25% di equity, un bluff deve riuscire il 33%',
    'Due terzi:** a chi chiama serve il 29% di equity, un bluff deve riuscire il 40%',
    'Tutto il piatto:** a chi chiama serve il 33% di equity, un bluff deve riuscire il 50%',
    'il 19,6% delle volte, e a metà piatto gli serve il 25%',
  ],
  'post-es-quanto': ['chiede solo il 14%', 'gli chiede il 25%'], // 0,2 / 1,4
  'post-es-difesa': ['costa 24', 'serve il 26%', 'hai il 44%'], // 24 / (71 + 24 − 4)
  'post-q-river': ['hai l’87%'],
  'post-q-jj': ['serve il 26%'],
  'post-q-9': ['serve il 27%', 'hai il 60%'], // 6 / (17 + 6 − 1)
}

test('i numeri nelle spiegazioni tornano', () => {
  for (const [id, wanted] of Object.entries(IN_THE_TEXT)) {
    const text = bodies[id] ?? exercises.find((e) => e.id === id)!.why
    for (const piece of wanted) assert.ok(text.includes(piece), `${id}: manca "${piece}"`)
  }
  const texts = [...Object.values(bodies), ...exercises.map((e) => `${e.prompt} ${e.why}`)]
  assert.ok(!texts.some((text) => /undefined|NaN|\d\.\d{1,2}(?!\d)|\d\.\d{4}|\bil (?:1|8|11|8\d)%/.test(text)))
})

test('dove si decide al tavolo, la risposta è quella del coach e nessun’altra scelta offerta gli andrebbe bene', () => {
  let checked = 0
  for (const e of exercises) {
    if (e.kind !== 'choice' || !e.scene || !('view' in e.scene)) continue
    const { best, okay, to } = advise(e.scene.view, new Array(6).fill(null))
    assert.equal(best.length, 1, e.id)
    const offered = e.options.map((option) => option.split(' ')[0].toLowerCase())
    assert.equal(offered[e.answer], best[0], e.id)
    if (best[0] === 'bet') assert.equal(e.options[e.answer], `Bet ${to}`, e.id)
    assert.ok(!offered.some((move) => (okay as string[]).includes(move)), `${e.id}: ${okay}`)
    checked++
  }
  assert.equal(checked, 6)
})

test('gli esempi al tavolo dicono quello che direbbe il coach', () => {
  const shown = (id: string) => POSTFLOP.steps.find((s) => s.id === id)!.body.flatMap((b) => ('view' in b ? [advise(b.view, new Array(6).fill(null))] : []))[0]
  assert.deepEqual([shown('post-cbet').best, shown('post-cbet').okay], [['check'], ['bet']])
  assert.deepEqual(shown('post-bluff').best.toSorted(), ['bet', 'check'])
  assert.deepEqual(shown('post-controllo').best, ['check'])
})

test('dove il rake cambierebbe la risposta, la domanda dice di ignorarlo', () => {
  for (const id of ['post-es-cbet', 'post-q-bluff-piatto', 'post-q-bluff-piccolo', 'post-q-river-mancato']) {
    assert.match(exercises.find((e) => e.id === id)!.prompt, /Ignora il rake/, id)
  }
})
