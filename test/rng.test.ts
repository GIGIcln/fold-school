import test from 'node:test'
import assert from 'node:assert/strict'
import { createRng, shuffledDeck } from '../src/engine/rng.ts'

test('lo stesso seed produce lo stesso mazzo', () => {
  assert.deepEqual(shuffledDeck('mano-1'), shuffledDeck('mano-1'))
})

test('seed diversi producono mazzi diversi', () => {
  assert.notDeepEqual(shuffledDeck('mano-1'), shuffledDeck('mano-2'))
})

test('il mazzo mescolato contiene tutte le 52 carte', () => {
  assert.equal(new Set(shuffledDeck('x')).size, 52)
})

test('ogni carta finisce in cima con frequenza uniforme', () => {
  const counts = new Array(52).fill(0)
  const n = 52_000
  for (let i = 0; i < n; i++) counts[shuffledDeck(`u${i}`)[0]]++
  const chi2 = counts.reduce((sum, c) => sum + (c - 1000) ** 2 / 1000, 0)
  // 51 gradi di libertà: sopra 87,97 la probabilità è sotto lo 0,1%
  assert.ok(chi2 < 87.97, `chi quadro ${chi2}`)
})

test('int resta nei limiti', () => {
  const rng = createRng('i')
  const seen = new Set<number>()
  for (let i = 0; i < 1000; i++) seen.add(rng.int(6))
  assert.deepEqual([...seen].sort(), [0, 1, 2, 3, 4, 5])
})
