import test from 'node:test'
import assert from 'node:assert/strict'
import { advise } from '../src/coach/advise.ts'
import { judge } from '../src/coach/judge.ts'
import { solution, type Exercise, type GridView } from '../src/course/exercises.ts'
import { TORNEI } from '../src/course/tornei.ts'
import type { Action } from '../src/engine/hand.ts'
import type { Combo } from '../src/math/equity.ts'
import { callRange, pushRange } from '../src/strategy/push.ts'
import { handName, parseRange, percentOf } from '../src/strategy/ranges.ts'
import { positionName } from '../src/table/facts.ts'
import { LEVELS, PRIZES } from '../src/table/tournament.ts'

const exercises: Exercise[] = [...TORNEI.steps.map((s) => s.exercise), ...TORNEI.quiz]

/** Risposte trovate a mano. */
const BY_HAND: Record<string, string> = {
  'tor-es-premi': '243 €', // 90 × 9 × 0,3
  'tor-es-livelli': '20 big blind', // quinto livello, 200/400: 8.000 / 400
  'tor-es-stack': '8 big blind',
  'tor-es-ante': '500 fiches', // 1.500 − 1.000
  'tor-es-profondita': 'Fold', // 3 × 0,882 / 0,118 − 5,5 = 17 su 27
  'tor-es-push': 'Fold',
  'tor-es-chiamare': 'Fold',
  'tor-es-bolla': 'Fold',
  'tor-es-icm': '57%', // (33,3 − 20) / (43,3 − 20)
  'tor-es-eliminazioni': 'Ada', // TDA 22
  'tor-es-cash': 'Niente: conta solo il piazzamento',
  'tor-q-montepremi': '450 €', // 50 × 9
  'tor-q-a-vuoto': '67%', // 6 / 9
  'tor-q-quanti-bb': '9 big blind',
  'tor-q-bui': 'Perché i bui salgono e le stesse fiches valgono sempre meno big blind',
  'tor-q-giro': '2500 fiches', // 500 + 1.000 + 1.000
  'tor-q-ante': '1.000',
  'tor-q-a9-btn': 'All-in',
  'tor-q-k8-co': 'Fold',
  'tor-q-qj-utg': 'All-in',
  'tor-q-kj-bb': 'Fold',
  'tor-q-kt-bb': 'Call 8.000',
  'tor-q-prezzo': '41%', // 8.000 / (9.000 + 500 + 1.000 + 1.000 + 8.000)
  'tor-q-spingere': 'Perché chi spinge vince anche quando foldano tutti',
  'tor-q-bolla-a2': 'Fold',
  'tor-q-bolla-88': 'Call 8.000',
  'tor-q-capo': 'Gli altri: se perdono sono fuori senza premio',
  'tor-q-limiti': 'Chi sta per pagare i bui',
  'tor-q-bb-uscito': 'Nessuno lo small blind, big blind Carla', // TDA 34 e 36-B
  'tor-q-sb-uscito': 'Small blind Bruno, big blind Carla',
  'tor-q-in-due': 'Ada', // TDA 36-C
}

test('ogni risposta torna con quella trovata a mano', () => {
  assert.deepEqual(Object.fromEntries(exercises.map((e) => [e.id, solution(e)])), BY_HAND)
})

/** La mossa scritta in un'opzione; un all-in mette tutto. */
const MOVES: Record<string, 'fold' | 'call' | 'raise'> = { Fold: 'fold', Call: 'call', 'All-in': 'raise' }

test('dove si sceglie una mossa risponde il coach con i premi, e le altre sono errori', () => {
  const asked: Record<string, string> = {}
  for (const exercise of exercises) {
    if (exercise.kind !== 'choice' || !exercise.scene || !('view' in exercise.scene)) continue
    const { view } = exercise.scene
    const advice = advise(view, view.seats.map(() => null), PRIZES)
    assert.equal(advice.best.length, 1, `${exercise.id}: al limite`)
    exercise.options.forEach((label, i) => {
      const type = MOVES[label.split(' ')[0]]
      assert.ok(type, `${exercise.id}: ${label}`)
      const played: Action = type === 'raise' ? { type, to: view.legal!.raise!.max } : { type }
      assert.equal(judge(advice, played, 0).grade, i === exercise.answer ? 'buona' : 'errore', `${exercise.id}: ${label}`)
    })
    if (view.legal!.callAmount && exercise.options.some((label) => label.startsWith('Call '))) {
      assert.ok(exercise.options.includes(`Call ${view.legal!.callAmount.toLocaleString('it-IT', { useGrouping: 'always' })}`), exercise.id)
    }
    asked[exercise.id] = `${handName(view.seats[0].hole as Combo)} ${advice.topic}`
  }
  // Le carte mostrate sono quelle di cui parla la domanda.
  assert.deepEqual(asked, {
    'tor-es-profondita': '44 preflop-risposta', 'tor-es-push': 'A9o push-fold', 'tor-es-chiamare': 'ATo push-fold', 'tor-es-bolla': 'AKo push-fold',
    'tor-q-a9-btn': 'A9o push-fold', 'tor-q-k8-co': 'K8o push-fold', 'tor-q-qj-utg': 'QJs push-fold', 'tor-q-kj-bb': 'KJo push-fold',
    'tor-q-kt-bb': 'KTo push-fold', 'tor-q-bolla-a2': 'A2o push-fold', 'tor-q-bolla-88': '88 push-fold',
  })
})

test('chi apre o va all-in nel testo è chi lo fa al tavolo, dallo stesso posto', () => {
  const scenes = [
    ...exercises.flatMap((e) => (e.scene && 'view' in e.scene ? [{ id: e.id, text: e.prompt, view: e.scene.view }] : [])),
    ...TORNEI.steps.flatMap((s) => s.body.flatMap((b) => ('view' in b ? [{ id: s.id, text: b.caption!, view: b.view }] : []))),
  ]
  let checked = 0
  for (const { id, text, view } of scenes) {
    const raise = view.log.findLast((e) => e.type === 'action' && e.action === 'raise')
    if (raise?.type !== 'action') continue
    const [, name, where] = /(\p{L}+)(?:, (?:allo )?(UTG|small blind),|, che ne ha più di tutti,)? (?:apre(?: da (?:UTG))?|va all-in|è andato all-in)/u.exec(text) ?? assert.fail(id)
    const place = positionName(raise.seat, view.button, view.seats.length)
    if (name === 'bottone') assert.equal(place, 'BTN', id)
    else assert.equal(name, view.seats[raise.seat].id, id)
    if (where || text.includes('apre da UTG')) assert.equal(place, where === 'small blind' ? 'SB' : 'UTG', id)
    checked++
  }
  assert.equal(checked, 9)
})

test('a 100 big blind 4-4 contro UTG è davvero un call, come dice la spiegazione', () => {
  const { scene } = exercises.find((e) => e.id === 'tor-es-profondita')!
  assert.ok(scene && 'view' in scene)
  const deep = { ...scene.view, seats: scene.view.seats.map((seat) => ({ ...seat, stack: seat.stack + 70_000 })) }
  assert.deepEqual(advise(deep, deep.seats.map(() => null), PRIZES).best, ['call'])
})

const bodies = Object.fromEntries(TORNEI.steps.map((s) => [s.id, s.body.map((b) =>
  'p' in b ? b.p : 'list' in b ? b.list.join('\n') : 'steps' in b ? b.steps.join('\n') : 'grids' in b ? b.grids.map((g) => g.caption).join('\n') : 'caption' in b ? b.caption ?? '' : '').join('\n')]))

/** I numeri scritti nelle spiegazioni, rifatti a mano o presi dalle fonti. */
const IN_THE_TEXT: Record<string, string[]> = {
  'tor-premi': ['**50%** al primo, **30%** al secondo, **20%** al terzo', '140 / 1.100 = 12,7%', '1.100 − 140 = 960 $', '22 ottobre 2026'],
  'tor-livelli': ['40 minuti', 'mano 1: bui 50/100, hai 100', 'mano 21: bui 100/200, hai 50', 'mano 41: bui 200/400, hai 25', 'mano 51: bui 300/600, hai 16,7', 'mano 71: bui 500/1.000, hai 10', 'mano 91: bui 1.000/2.000, hai 5', 'almeno 98 mani', 'tra 73 e 115'],
  'tor-stack': ['Con bui 50/100 sono 100 big blind', 'con bui 500/1.000 sono 10', '18.000 / 800 = 22,5', '**9 big blind, non 40**'],
  'tor-ante': ['già 2.500 fiches: 500 di Ada, 1.000 di Bruno come big blind e altre 1.000', 'senza ante ti serve il 22%', 'con l’ante il 18%', '0,5 + 1 + 1 = 2,5'], // 1 / 4,5 e 1 / 5,5
  'tor-profondita': ['In tutto 7,5', '3,75 + 7,50 + 15,00 = 26,25', 'Te ne restavano 27', 'l’11,8%', 'altri 17', 'ci sono 16,5 big blind, te ne servono altri 9', '9 / 25,5 = 35%'], // 12 + 3 + 0,5 + 1
  'tor-push': ['sono 2,5 big blind, e se ne hai 10 il tuo stack cresce del 25%', 'dal 15% da UTG al 44% dal bottone', 'dal 15% con 10 al 23% con 5', 'circa il 38% di equity, quasi come con A-7 suited (39%)'],
  'tor-chiamare': ['In tutto 11.500', '8.000 / 19.500 = 41%', 'con il 13% delle mani, contro il bottone con il 39%'],
  'tor-bolla': ['8.000 / 19.000 = 42%', 'hai il 46%', 'vale 21,6, se vinci 37,2', '21,6 / 37,2 = 58%', 'stack uguali, è 1,9', 'bubble factor è 1,3', 'contro di lui è 2,1'],
  'tor-icm': ['5.000 / 7.000 = 71,4%', '5.000 / 8.000 = 62,5%', '30% × 71,4% + 20% × 62,5% = 33,9%', 'quello che resta, 16,1%', '50,0% × 50 + 33,9% × 30 + 16,1% × 20 = 38,4', 'non vali 50 ma 38,3', '25 / 38,3 = 65%'],
  'tor-eliminazioni': ['il secondo prende 30 di sicuro, e vi giocate gli altri 20', 'con il 74% delle mani'],
  'tor-cash': ['6 volte su 9 torni a mani vuote, il 67%', 'ognuno perde 10 €'],
  'tor-es-chiamare': ['circa il 44%', 'te ne serve il 53%, di cui 3 punti per i sette'],
  'tor-es-bolla': ['il 41%, in premi serve il 71%', 'circa il 65%', 'tutte le 2.000 fiches'],
  'tor-es-icm': ['33,3 − 20 = 13,3', '43,3 − 20 = 23,3', '13,3 / 23,3 = 57,1%'],
  'tor-q-kj-bb': ['il 41%, in premi serve il 46%', 'circa il 41%'],
  'tor-q-kt-bb': ['circa il 51%', 'spinge il 44%'],
  'tor-q-bolla-a2': ['il 42%, in premi serve il 58%'],
  'tor-q-qj-utg': ['circa il 39%'],
}

test('i numeri nelle spiegazioni tornano con i conti fatti a mano', () => {
  for (const [id, wanted] of Object.entries(IN_THE_TEXT)) {
    const text = bodies[id] ?? exercises.find((e) => e.id === id)!.why
    for (const piece of wanted) assert.ok(text.includes(piece), `${id}: manca "${piece}"`)
  }
  const texts = [...Object.values(bodies), ...exercises.map((e) => `${e.prompt} ${e.why}`)]
  for (const text of texts) assert.ok(!/undefined|NaN|null|\d\.\d{1,2}(?!\d)|\d\.\d{4}|\bil (?:8|11)(?:\d(?!\d))?[,%]/.test(text), text)
})

const grids: GridView[] = TORNEI.steps.flatMap((s) => s.body.flatMap((b) => ('grids' in b ? b.grids : [])))

test('le griglie mostrano le tabelle che usa il codice, e dicono che cosa sono', () => {
  const same = (shown: GridView, range: Combo[]) => assert.deepEqual(new Set(parseRange(shown.range).map(String)), new Set(range.map(String)), shown.label)
  assert.equal(grids.length, 14)
  // Dopo UTG, LJ, HJ, CO, BTN restano 8, 5, 4, 3 e 2 giocatori; dallo small blind decide il conto in due, senza l'ante già pagato dal big blind.
  for (const [at, stack] of [[0, 10], [6, 5]]) {
    assert.deepEqual(grids.slice(at, at + 6).map(({ label }) => label), ['UTG', 'LJ', 'HJ', 'CO', 'BTN', 'SB'])
    ;[8, 5, 4, 3, 2].forEach((behind, i) => same(grids[at + i], pushRange(behind, stack)))
    same(grids[at + 5], pushRange(1, stack - 1))
  }
  same(grids[12], callRange(pushRange(8, 10), 8000 / 19_500))
  same(grids[13], callRange(pushRange(2, 10), 8000 / 19_500))
  for (const { label, caption } of grids) assert.match(caption, /Baseline(?:\]\])? semplificata.*le fiches e non i premi/, label)
  // PokerSkill, percentuali in docs/fonti.md: “vicine” vuol dire entro 3 punti.
  const source = [15.4, 24, 30.6, 34.2, 44.2, 71.9, 23.4, 33.3, 39.1, 43.6, 54.4, 83.1, 12.8]
  source.forEach((percent, i) => assert.ok(Math.abs(percentOf(parseRange(grids[i].range)) - percent) <= 3, `${grids[i].label} ${percent}`))
  for (const { label, caption } of grids.slice(0, 13)) assert.match(caption, /PokerSkill \(29\/12\/2026\)/, label)
})

test('al tavolo della lezione le fiches e i bui sono quelli dell’ottavo livello', () => {
  for (const { scene, id } of exercises) {
    if (!scene || !('view' in scene)) continue
    const { bigBlind, smallBlind, seats, rake } = scene.view
    assert.deepEqual([{ smallBlind, bigBlind }, rake], [LEVELS[7], null], id)
    assert.equal(seats.reduce((sum, { ante }) => sum + ante, 0), bigBlind, id)
  }
})

test('i limiti e le scelte nostre sono dichiarati', () => {
  assert.match(bodies['tor-icm'], /ugualmente bravi.*\n.*chi sta per pagare i bui/)
  assert.match(bodies['tor-bolla'], /solo il solido guarda i premi/)
  assert.match(bodies['tor-ante'], /prima il buio, poi l’ante.*Venetian.*TDA.*2019.*contrario/)
  assert.match(bodies['tor-ante'], /scelta nostra.*non abbiamo trovato una regola scritta/i)
  assert.match(bodies['tor-eliminazioni'], /regola 22 della TDA.*scelta nostra/)
  assert.match(bodies['tor-chiamare'], /È una regola nostra/)
})
