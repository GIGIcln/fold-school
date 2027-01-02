import test from 'node:test'
import assert from 'node:assert/strict'
import { TABLE_PER_100 } from '../src/bots/profiles.ts'
import { TOPICS, type Topic } from '../src/coach/advise.ts'
import type { Verdict } from '../src/coach/judge.ts'
import { LESSONS } from '../src/course/index.ts'
import { openArchive } from '../src/data/archive.ts'
import { ENOUGH_DECISIONS, factsOf, stats, TOPIC_INFO, WEAK_PERCENT, weakPoints, type HandFacts } from '../src/stats/stats.ts'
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
  // La lezione sui tornei arriva con la consegna 6 di F4: fino ad allora nessuna mano salvata ha questo argomento.
  const written = Object.values(TOPIC_INFO).filter(({ lesson }) => lesson !== 'tornei')
  for (const { lesson } of written) assert.ok(LESSONS.some(({ id }) => id === lesson), lesson)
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
