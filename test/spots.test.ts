import test from 'node:test'
import assert from 'node:assert/strict'
import { PROFILE_IDS } from '../src/bots/profiles.ts'
import { advise } from '../src/coach/advise.ts'
import { judge } from '../src/coach/judge.ts'
import type { Action } from '../src/engine/hand.ts'
import { positionName } from '../src/table/facts.ts'
import { answerSpot, findSpot, SPOTS } from '../src/training/spots.ts'

const NONE = new Array(6).fill(null)
const many = Object.fromEntries(SPOTS.map((spot) => [spot, Array.from({ length: 40 }, (_, i) => findSpot(spot, `prova/${i}`))]))
const all = Object.values(many).flat()

test('la situazione è quella chiesta, e tocca a me', () => {
  for (const view of many['difesa-bb']) {
    assert.deepEqual([view.toAct, view.street, positionName(0, view.button, 6)], [0, 'preflop', 'BB'])
    assert.equal(view.log.filter((e) => e.type === 'action' && e.action === 'raise').length, 1)
    assert.ok(!view.log.some((e) => e.type === 'action' && e.seat === 0))
  }
  for (const view of many.draw) {
    assert.deepEqual([view.toAct, view.street, view.board.length], [0, 'flop', 3])
    assert.ok(!view.legal!.canCheck && view.legal!.callAmount > 0)
  }
  for (const spot of SPOTS) for (const view of many[spot]) assert.equal(advise(view, NONE).topic, spot)
})

test('c’è sempre almeno una mossa sbagliata, e la risposta giusta non è sempre la stessa', () => {
  for (const spot of SPOTS) {
    const best = many[spot].map((view) => advise(view, NONE).best[0])
    for (const move of ['fold', 'call']) assert.ok(best.filter((b) => b === move).length >= 4, `${spot}: ${best}`)
  }
  const forgiving = all.filter((view) => {
    const { best, okay } = advise(view, NONE)
    return ['fold', 'call', ...(view.legal!.raise ? ['raise'] : [])].every((move) => [...best, ...okay].includes(move as never))
  })
  assert.ok(forgiving.length <= all.length / 10, `${forgiving.length} su ${all.length}`)
})

test('lo stesso seed dà la stessa mano, uno diverso un’altra', () => {
  for (const spot of SPOTS) assert.deepEqual(findSpot(spot, 'prova/3'), many[spot][3])
  assert.equal(new Set(all.map((view) => JSON.stringify([view.seats[0].hole, view.log]))).size, all.length)
})

test('della mano arriva solo quello che vedo: né carte altrui, né mazzo, né profili', () => {
  for (const view of all) {
    assert.ok(view.seats.every(({ hole }, seat) => (hole === null) === (seat !== 0)))
    const sent = JSON.stringify(view)
    for (const word of ['deck', ...PROFILE_IDS]) assert.ok(!sent.includes(word), word)
  }
})

test('al draw si arriva senza mosse che il coach chiamerebbe errori', () => {
  // Al flop, se si parla per primi, si è fatto check: con un draw il coach non lo chiama mai errore.
  for (const { log } of many.draw) {
    const mine = log.filter((e) => e.type === 'action' && e.seat === 0)
    assert.ok(mine.length > 0 && mine.every((e) => e.type === 'action' && e.action !== 'fold' && (e.street === 'preflop' || e.action === 'check')))
  }
})

test('il giudizio è quello del tavolo a profili nascosti', () => {
  for (const view of all.slice(0, 50)) {
    const { raise } = view.legal!
    for (const action of [{ type: 'fold' }, { type: 'call' }, ...(raise ? [{ type: 'raise', to: raise.min }] : [])] as Action[]) {
      const { advice, verdict, played } = answerSpot(view, action)
      assert.deepEqual(advice, advise(view, NONE))
      assert.deepEqual(verdict, judge(advice, action, view.log.filter((e) => e.type === 'action').length))
      assert.equal(played, 'to' in action ? `raise a ${action.to}` : action.type)
    }
  }
})
