import test from 'node:test'
import assert from 'node:assert/strict'
import { createRng } from '../src/engine/rng.ts'
import { bubbleFactor, icm } from '../src/math/icm.ts'

const PRIZES = [50, 30, 20]
const close = (actual: number[], expected: number[], within = 0.005) =>
  assert.ok(actual.length === expected.length && actual.every((x, i) => Math.abs(x - expected[i]) <= within), `${actual} invece di ${expected}`)

test('ICM: gli esempi di Wikipedia', () => {
  // https://en.wikipedia.org/wiki/Independent_Chip_Model, revisione del 29 ottobre 2026.
  close(icm([50, 30, 20], [70, 30]), [45.18, 32.25, 22.57])
  close([icm([25, 87, 88], PRIZES)[0], icm([21, 89, 90], PRIZES)[0]], [25.69, 24.85])
})

test('ICM: due giocatori e tre giocatori rifatti a mano', () => {
  // In due: 30 sicuri, più la mia parte di fiches dei 20 che mancano al primo premio.
  close(icm([75, 25], [50, 30]), [45, 35], 1e-9)
  // Chi ha metà delle fiches: primo 1/2; secondo 1/4 × 2/3 per ciascuno degli altri due, cioè 1/3; terzo 1/6.
  close(icm([200, 100, 100], PRIZES), [50 / 2 + 30 / 3 + 20 / 6, 185 / 6, 185 / 6], 1e-9)
})

test('ICM: la somma è sempre il montepremi, a stack uguali premi uguali, e con più fiches il premio sale', () => {
  const rng = createRng('icm')
  for (let i = 0; i < 300; i++) {
    const stacks = Array.from({ length: 3 + rng.int(7) }, () => 1 + rng.int(20_000))
    const value = icm(stacks, PRIZES)
    assert.ok(Math.abs(value.reduce((a, b) => a + b) - 100) < 1e-9)
    const order = stacks.map((_, seat) => seat).sort((a, b) => stacks[a] - stacks[b])
    order.slice(1).forEach((seat, at) => assert.ok(value[seat] >= value[order[at]] - 1e-9))
  }
  for (let n = 3; n <= 9; n++) close(icm(Array(n).fill(700), PRIZES), Array(n).fill(100 / n), 1e-9)
  close(icm([900], [100]), [100], 1e-9)
})

test('ICM: chi è a zero prende i premi rimasti in fondo, divisi se sono in più', () => {
  close(icm([600, 400, 0], PRIZES), [42, 38, 20], 1e-9)
  close(icm([1000, 0, 0], PRIZES), [50, 25, 25], 1e-9)
  close(icm([600, 200, 200, 0], PRIZES).slice(3), [0], 1e-9)
})

test('bubble factor: gli esempi di PokerStrategy', () => {
  // https://www.pokerstrategy.com/strategy/sit-and-go/1496/: quattro giocatori, premi 50/30/20.
  const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 0.05, `${actual} invece di ${expected}`)
  const even = [1000, 1000, 1000, 1000]
  close([icm(even, PRIZES)[0], icm([2000, 1000, 1000, 0], PRIZES)[0]], [25, 38.33], 0.2)
  near(bubbleFactor(even, PRIZES, 0, 1), 1.9)
  const leader = [2000, 1000, 1000, 1000]
  near(bubbleFactor(leader, PRIZES, 0, 1), 1.3)
  near(bubbleFactor(leader, PRIZES, 1, 0), 2.1)
})

test('bubble factor: in due è sempre 1, e non scende mai sotto', () => {
  for (const stacks of [[500, 500], [100, 900], [900, 100]]) assert.ok(Math.abs(bubbleFactor(stacks, [50, 30], 0, 1) - 1) < 1e-9)
  const rng = createRng('bolla')
  for (let i = 0; i < 300; i++) {
    const stacks = Array.from({ length: 3 + rng.int(7) }, () => 1 + rng.int(20_000))
    assert.ok(bubbleFactor(stacks, PRIZES, 0, 1) >= 1 - 1e-9, String(stacks))
  }
})
