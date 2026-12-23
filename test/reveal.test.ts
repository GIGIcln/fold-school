import test from 'node:test'
import assert from 'node:assert/strict'
import { viewFor } from '../src/engine/view.ts'
import { revealSteps } from '../src/table/reveal.ts'
import { play, setup } from './helpers.ts'

const steps = (state: ReturnType<typeof setup>, script: string) => revealSteps(viewFor(state, 0), viewFor(play(state, script), 0))

test('una mossa che non chiude la street è un solo passo', () => {
  assert.equal(steps(setup({ stacks: [1000, 1000, 1000] }), 'c').length, 1)
})

test('prima del flop si vede ancora la puntata che ha chiuso il giro', () => {
  const state = play(setup({ stacks: [1000, 1000, 1000] }), 'c c')
  const [bets, flop, ...rest] = steps(state, 'k')
  assert.equal(rest.length, 0)
  assert.deepEqual(bets.seats.map((s) => s.committed), [100, 100, 100])
  assert.deepEqual([bets.street, bets.board.length, bets.toAct, bets.legal], ['preflop', 0, null, null])
  assert.deepEqual([flop.street, flop.board.length], ['flop', 3])
})

test('con tutti all-in le carte comuni escono una street alla volta e il risultato arriva alla fine', () => {
  const state = play(setup({ stacks: [1000, 1000] }), 'r1000')
  const views = steps(state, 'c')
  assert.deepEqual(views.map((v) => v.board.length), [0, 3, 4, 5, 5])
  assert.deepEqual(views.map((v) => v.result !== null), [false, false, false, false, true])
  for (const view of views.slice(0, -1)) {
    assert.equal(view.pot, 2000)
    assert.deepEqual(view.seats.map((s) => s.stack), [0, 0], 'il vincitore non riceve le fiches in anticipo')
    assert.equal(view.seats[1].hole, null, 'le carte altrui restano coperte fino allo showdown')
  }
  assert.deepEqual(views[0].seats.map((s) => [s.committed, s.allIn]), [[1000, true], [1000, true]])
  assert.deepEqual(views[1].seats.map((s) => s.committed), [0, 0])
})

test('un fold che chiude la mano porta subito al risultato', () => {
  const views = steps(play(setup({ stacks: [1000, 1000] }), 'r300'), 'f')
  assert.equal(views.length, 1)
  assert.ok(views[0].result)
})

test('il call al river si vede prima dello showdown', () => {
  const state = play(setup({ stacks: [1000, 1000] }), 'c k k k k k b200')
  const views = steps(state, 'c')
  assert.equal(views.length, 2)
  assert.deepEqual([views[0].result, views[0].pot, views[0].seats[0].committed], [null, 600, 200])
})
