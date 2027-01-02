import test from 'node:test'
import assert from 'node:assert/strict'
import { TABLE_PER_100 } from '../src/bots/profiles.ts'
import { TOPICS, type Topic } from '../src/coach/advise.ts'
import type { Verdict } from '../src/coach/judge.ts'
import { LESSONS } from '../src/course/index.ts'
import { openArchive } from '../src/data/archive.ts'
import { ENOUGH_DECISIONS, ENOUGH_TOURNAMENTS, EVEN_PRIZE, factsOf, stats, TOPIC_INFO, tournamentStats, WEAK_PERCENT, weakPoints, type HandFacts } from '../src/stats/stats.ts'
import { act, createSession, nextHand, record, type HandRecord } from '../src/table/session.ts'
import { viewFor } from '../src/engine/view.ts'
import { play, setup } from './helpers.ts'
import { memoryDisk } from './disk.ts'

const verdict = (topic: Topic, grade: Verdict['grade'], cost: number | null = 0): Verdict => ({ action: 0, topic, grade, cost, best: ['call'] })
const hand = (more: Partial<HandFacts> = {}): HandFacts => ({ net: 0, rake: 0, entered: false, raised: false, verdicts: [], ...more })
const times = <T>(count: number, value: T): T[] => Array.from({ length: count }, () => value)

test('senza mani non c’è niente da contare', () => {
  assert.deepEqual(stats([]), { net: 0, rake: 0, margin: 0, seen: { hands: 0, entered: 0, raised: 0 }, topics: [] })
})

test('di una mano conta le mie fiches, il rake dei piatti che ho vinto e le mie mosse prima del flop', () => {
  // Bottone al posto 0. Chiamano in due, punto al flop e chiamano: piatto di 6 + 40, rake 2.
  const state = setup({ stacks: [200, 200, 200], blinds: [1, 2], holes: ['As Ah', 'Kd Qd', '7c 2h'], board: 'Ad 8c 3s 4h 9d', rake: { percent: 5, cap: 10 } })
  const won = play(state, 'r6 c f k b20 c k k k k')
  const view = viewFor(won, 0)
  const facts = factsOf(view, view.seats[0].stack - 200, [])
  assert.deepEqual(facts, { net: 26, rake: 2, entered: true, raised: true, verdicts: [] })
  // Lo stesso piatto visto da chi l'ha perso: il rake lo paga chi vince.
  const lost = play(setup({ stacks: [200, 200, 200], blinds: [1, 2], holes: ['Kd Qd', 'As Ah', '7c 2h'], board: 'Ad 8c 3s 4h 9d', rake: { percent: 5, cap: 10 } }), 'c r6 f c b20 c k k k k')
  assert.deepEqual(factsOf(viewFor(lost, 0), -26, []), { net: -26, rake: 0, entered: true, raised: false, verdicts: [] })
})

test('somma risultato, rake e quanto spesso entro e rilancio', () => {
  const { net, rake, seen } = stats([hand({ net: 30, rake: 2, entered: true, raised: true }), hand({ net: -50, entered: true }), hand({ net: -1 })])
  assert.deepEqual([net, rake, seen], [-21, 2, { hands: 3, entered: 2, raised: 1 }])
})

test('il margine cresce con la radice delle mani, e con risultati piccoli non scende sotto quello misurato al tavolo', () => {
  const perHand = TABLE_PER_100.deviation / 10
  const folds = (count: number) => stats(times(count, hand({ net: -1 }))).margin
  assert.equal(folds(1), 2 * perHand)
  assert.equal(folds(100), 2 * perHand * 10)
  assert.equal(folds(400), folds(100) * 2)
  // Chi vince o perde 100 a ogni mano oscilla di più: vale il suo scarto.
  const wild = stats([...times(50, hand({ net: 100 })), ...times(50, hand({ net: -100 }))]).margin
  assert.ok(Math.abs(wild - 2 * 100 * 10) < 15, String(wild))
})

test('le decisioni si dividono per argomento, con gli errori, il costo e quanti non si possono calcolare', () => {
  const { topics } = stats([
    hand({ verdicts: [verdict('prezzo', 'errore', 4.5), verdict('prezzo', 'buona')] }),
    hand({ verdicts: [verdict('prezzo', 'errore', null), verdict('difesa-bb', 'al limite')] }),
    hand({ verdicts: [verdict('prezzo', 'errore', 2)] }),
  ])
  assert.deepEqual(topics, [
    { topic: 'difesa-bb', decisions: 1, errors: 0, cost: 0, uncosted: 0 },
    { topic: 'prezzo', decisions: 4, errors: 3, cost: 6.5, uncosted: 1 },
  ], 'nell’ordine degli argomenti, solo quelli incontrati')
})

test('un punto debole vuole almeno 10 decisioni e il 30% di errori, dal più grave', () => {
  assert.deepEqual([ENOUGH_DECISIONS, WEAK_PERCENT], [10, 30])
  const row = (topic: Topic, decisions: number, errors: number) => ({ topic, decisions, errors, cost: 0, uncosted: 0 })
  assert.deepEqual(weakPoints([row('prezzo', 9, 9)]), [])
  assert.deepEqual(weakPoints([row('prezzo', 10, 2)]), [])
  assert.deepEqual(weakPoints([row('prezzo', 10, 3), row('draw', 100, 29), row('bluff', 20, 12)]).map((t) => t.topic), ['bluff', 'prezzo'])
})

test('ogni argomento ha un nome e porta alla lezione decisa nel piano', () => {
  assert.deepEqual(Object.fromEntries(TOPICS.map((topic) => [topic, TOPIC_INFO[topic].lesson])), {
    'preflop-apertura': 'preflop', 'preflop-risposta': 'preflop', 'difesa-bb': 'preflop', prezzo: 'matematica', draw: 'matematica', valore: 'postflop', bluff: 'postflop', 'push-fold': 'tornei',
  })
  for (const { lesson } of Object.values(TOPIC_INFO)) assert.ok(LESSONS.some(({ id }) => id === lesson), lesson)
  assert.equal(new Set(Object.values(TOPIC_INFO).map(({ name }) => name)).size, TOPICS.length)
})

const known = { exercises: new Set<string>(), steps: {} }
function finished(id: string): HandRecord {
  let session = nextHand(createSession(id, 2))
  while (session.hand!.toAct !== null) session = act(session, { type: 'fold' })
  return record(session, id, '2026-12-26T10:00:00.000Z')
}

test('l’archivio conta tutte le mani, anche oltre quelle mostrate in Revisione e quelle appena aggiunte', async () => {
  const archive = await openArchive(memoryDisk({ 'mani.json': JSON.stringify(Array.from({ length: 130 }, (_, i) => finished(`m${i}`))) }), known)
  const all = archive.hands()
  assert.deepEqual([all.total, all.hands.length], [130, 100])
  const first = await archive.stats()
  assert.equal(first.seen.hands, 130)
  const more = { ...finished('nuova'), verdicts: [verdict('prezzo', 'errore', 3)] }
  assert.equal(await archive.addHand(more), true)
  const second = await archive.stats()
  assert.equal(second.net, first.net + archive.hands().hands[0].net)
  assert.deepEqual([second.seen.hands, second.topics], [131, [{ topic: 'prezzo', decisions: 1, errors: 1, cost: 3, uncosted: 0 }]])
})

test('le mani che non si rigiocano e i giudizi che non si riconoscono non entrano nei conti', async () => {
  const strange = { ...finished('strana'), verdicts: [{ ...verdict('prezzo', 'errore', 3), topic: 'boh' }] }
  const archive = await openArchive(memoryDisk({ 'mani.json': JSON.stringify([{ ...finished('rotta'), actions: [] }, strange]) }), known)
  const { seen, topics } = await archive.stats()
  assert.deepEqual([seen.hands, topics], [1, []])
})

/** Una mano di torneo: `place` solo se il torneo finisce lì. */
const event = (id: string, number: number, { place = null, bigBlind = 100, verdicts = [] }: { place?: number | null; bigBlind?: number; verdicts?: Verdict[] } = {}) =>
  hand({ verdicts, tournament: { id, hand: number, level: 1, out: 0, bigBlind, place: place === null ? null : { from: place, to: place } } })

test('dei tornei conta piazzamenti, premi e abbandonati; quello in sospeso e il cash no', () => {
  const hands = [event('a', 1), event('a', 2, { place: 1 }), hand({ net: 50 }), event('b', 1, { place: 7 }), event('c', 1), event('d', 1), event('d', 2)]
  const { places, abandoned, prize } = tournamentStats(hands, { id: 'd', handNumber: 2 })
  assert.deepEqual([places.map(({ from }) => from), abandoned, prize], [[1, 7], 1, 25])
  assert.equal(tournamentStats(hands, null).abandoned, 2)
  // Salvata la mano in cui esco ma non lo stato: il torneo si riprende da prima, quindi non è finito.
  assert.deepEqual(tournamentStats([event('e', 1), event('e', 2, { place: 3 })], { id: 'e', handNumber: 1 }).places, [])
  assert.deepEqual(tournamentStats([], null), { places: [], abandoned: 0, prize: 0, margin: 0, topics: [] })
})

test('punti di montepremi e fiches restano separati, e le fiches si contano in big blind', () => {
  const prize = (cost: number): Verdict => ({ ...verdict('push-fold', 'errore', cost), unit: 'premio' })
  const { topics } = tournamentStats([
    event('a', 1, { bigBlind: 100, verdicts: [verdict('prezzo', 'errore', 300), verdict('prezzo', 'errore', null)] }),
    event('a', 80, { bigBlind: 1000, verdicts: [verdict('prezzo', 'errore', 300), { ...verdict('prezzo', 'errore', 1.5), unit: 'premio' }, prize(2), prize(0.5), verdict('push-fold', 'buona')] }),
  ], null)
  assert.deepEqual(topics, [
    { topic: 'prezzo', decisions: 4, errors: 4, points: 1.5, bigBlinds: 3.3, uncosted: 1 },
    { topic: 'push-fold', decisions: 3, errors: 2, points: 2.5, bigBlinds: 0, uncosted: 0 },
  ])
  assert.deepEqual(weakPoints([{ topic: 'push-fold' as const, decisions: 10, errors: 3 }]).map(({ topic }) => TOPIC_INFO[topic].lesson), ['tornei'])
})

test('quanto pesa la fortuna sul premio medio si ricava dai premi', () => {
  // Nove piazzamenti ugualmente probabili: media 100 / 9, scarto 17,28.
  assert.ok(Math.abs(EVEN_PRIZE - 11.11) < 0.01)
  const margin = (count: number) => tournamentStats(times(count, 0).map((_, i) => event(`t${i}`, 1, { place: 5 })), null).margin
  assert.ok(Math.abs(margin(1) - 34.56) < 0.01, String(margin(1)))
  assert.ok(Math.abs(margin(ENOUGH_TOURNAMENTS) - 4.89) < 0.01)
})
