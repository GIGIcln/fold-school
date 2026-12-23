import test from 'node:test'
import assert from 'node:assert/strict'
import { viewFor } from '../src/engine/view.ts'
import { play, setup } from './helpers.ts'

const stacks = [5000, 5000, 5000]
const a = setup({ stacks, holes: ['As Ad', '2h 3h', '4h 5h'], board: '2c 7d 9h Js 3c' })
const b = setup({ stacks, holes: ['As Ad', 'Kh Qh', 'Jh Th'], board: '2c 7d 9h 8s 6c' })

test('due mani che differiscono solo nelle carte nascoste danno la stessa vista', () => {
  assert.deepEqual(viewFor(a, 0), viewFor(b, 0))
  const script = 'c c k k k'
  assert.deepEqual(viewFor(play(a, script), 0), viewFor(play(b, script), 0))
  assert.notDeepEqual(viewFor(a, 1), viewFor(b, 1))
})

test('la vista mostra le mie carte e non quelle altrui', () => {
  const view = viewFor(a, 0)
  assert.equal(view.seats[0].hole!.length, 2)
  assert.equal(view.seats[1].hole, null)
  assert.ok(!('deck' in view))
})

test('le azioni legali compaiono solo nel mio turno', () => {
  assert.ok(viewFor(a, 0).legal)
  assert.equal(viewFor(a, 1).legal, null)
})

test('a fine mano si vedono solo le carte mostrate', () => {
  const folded = viewFor(play(a, 'r300 c f k b300 f'), 2)
  assert.deepEqual(folded.seats.map((s) => s.hole === null), [true, true, false])
  const oneFolded = viewFor(play(a, 'c f k k k k k k k'), 0)
  assert.equal(oneFolded.seats[1].hole, null)
  const shown = viewFor(play(a, 'r5000 c f'), 2)
  assert.deepEqual(shown.seats.map((s) => s.hole === null), [false, false, false])
})

test('il piatto comprende le puntate della street in corso', () => {
  assert.equal(viewFor(a, 0).pot, 150)
  assert.equal(viewFor(play(a, 'r300 c c b500'), 0).pot, 1400)
})
