import test from 'node:test'
import assert from 'node:assert/strict'
import { createRng } from '../src/engine/rng.ts'
import { combinations } from '../src/math/odds.ts'
import { repeatCall } from '../src/math/variance.ts'

const spot = { equity: 0.27, pot: 90, call: 30 }

test('ripetere lo stesso call: chi è in perdita torna con il conto esatto', () => {
  for (const times of [10, 40]) {
    let losing = 0
    for (let wins = 0; wins <= times; wins++) {
      if (wins * 90 - (times - wins) * 30 < 0) losing += combinations(times, wins) * 0.27 ** wins * 0.73 ** (times - wins)
    }
    const players = 20_000
    const { losing: simulated } = repeatCall(spot, times, players, createRng('varianza'))
    assert.ok(Math.abs(simulated - losing) < 4 * Math.sqrt((losing * (1 - losing)) / players), `${times}: ${simulated} invece di ${losing}`)
  }
})

test('i risultati estremi stanno ai lati e sono possibili', () => {
  const { low, high } = repeatCall(spot, 100, 1000, createRng('varianza'))
  assert.ok(low < 100 * 2.4 && high > 100 * 2.4)
  for (const result of [low, high]) assert.equal((result + 100 * 30) % 120, 0) // vittorie × 90 − sconfitte × 30
  assert.deepEqual(repeatCall({ equity: 1, pot: 90, call: 30 }, 5, 10, createRng('x')), { losing: 0, low: 450, high: 450 })
})
