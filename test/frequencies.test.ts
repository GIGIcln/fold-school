import test from 'node:test'
import assert from 'node:assert/strict'
import { categoryOf, evaluate } from '../src/engine/evaluator.ts'

// Fonte: https://en.wikipedia.org/wiki/Poker_probability
// Dalla carta alta alla scala colore; l'ultima voce include la scala reale.
const FIVE = [1_302_540, 1_098_240, 123_552, 54_912, 10_200, 5_108, 3_744, 624, 36 + 4]
const SEVEN = [23_294_460, 58_627_800, 31_433_400, 6_461_620, 6_180_020, 4_047_644, 3_473_184, 224_848, 37_260 + 4_324]

test('frequenze di tutte le 2.598.960 mani da 5 carte', () => {
  const counts = new Array(9).fill(0)
  const scores = new Set<number>()
  for (let a = 0; a < 48; a++) for (let b = a + 1; b < 49; b++) for (let c = b + 1; c < 50; c++)
    for (let d = c + 1; d < 51; d++) for (let e = d + 1; e < 52; e++) {
      const score = evaluate([a, b, c, d, e])
      counts[categoryOf(score)]++
      scores.add(score)
    }
  assert.deepEqual(counts, FIVE)
  assert.equal(scores.size, 7462)
})

test('frequenze di tutte le 133.784.560 mani da 7 carte', () => {
  const counts = new Array(9).fill(0)
  const h = [0, 0, 0, 0, 0, 0, 0]
  for (h[0] = 0; h[0] < 46; h[0]++) for (h[1] = h[0] + 1; h[1] < 47; h[1]++) for (h[2] = h[1] + 1; h[2] < 48; h[2]++)
    for (h[3] = h[2] + 1; h[3] < 49; h[3]++) for (h[4] = h[3] + 1; h[4] < 50; h[4]++)
      for (h[5] = h[4] + 1; h[5] < 51; h[5]++) for (h[6] = h[5] + 1; h[6] < 52; h[6]++) counts[categoryOf(evaluate(h))]++
  assert.deepEqual(counts, SEVEN)
})
