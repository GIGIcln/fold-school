import test from 'node:test'
import assert from 'node:assert/strict'
import { createRng } from '../src/engine/rng.ts'
import { combinations } from '../src/math/odds.ts'
import { playHundreds, repeatCall } from '../src/math/variance.ts'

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

/** Area sotto la curva normale, a sinistra di z: formula 26.2.17 di Abramowitz e Stegun. */
function normal(z: number): number {
  if (z < 0) return 1 - normal(-z)
  const t = 1 / (1 + 0.2316419 * z)
  const tail = t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
  return 1 - (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) * tail
}

test('serate da cento mani: chi è in perdita torna con il conto esatto', () => {
  const players = 20_000
  for (const mean of [-28, 0, 28]) {
    for (const times of [1, 10, 100]) {
      const exact = normal((-mean * times) / (260 * Math.sqrt(times)))
      const { losing, low } = playHundreds({ mean, deviation: 260 }, times, players, createRng(`serate/${mean}/${times}`))
      assert.ok(Math.abs(losing - exact) < 4 * Math.sqrt((exact * (1 - exact)) / players), `${mean}, ${times}: ${losing} invece di ${exact}`)
      // Anche la forma della curva: un giocatore su venti sta sotto la media di 1,645 scarti. Con una curva piatta sarebbero 1,56.
      assert.ok(Math.abs((low - mean * times) / (260 * Math.sqrt(times)) + 1.645) < 0.05, `${mean}, ${times}: ${low}`)
    }
  }
})

test('chi finisce le fiches si ferma: la quota torna con la formula, corretta perché si guarda solo ogni cento mani', () => {
  const players = 20_000
  for (const [mean, bankroll] of [[-28, 2000], [0, 1000], [0, 4000], [28, 2000]]) {
    const [times, deviation] = [100, 260]
    const wall = bankroll + 0.5826 * deviation // Broadie, Glasserman e Kou, 1997
    const spread = deviation * Math.sqrt(times)
    const exact = normal((-wall - mean * times) / spread) + Math.exp((-2 * mean * wall) / deviation ** 2) * normal((-wall + mean * times) / spread)
    const { broke, losing, low } = playHundreds({ mean, deviation, bankroll }, times, players, createRng(`fine/${mean}/${bankroll}`))
    assert.ok(Math.abs(broke - exact) < 0.015, `${mean}, ${bankroll}: ${broke} invece di ${exact}`)
    assert.ok(broke <= losing && low >= -bankroll)
  }
})
