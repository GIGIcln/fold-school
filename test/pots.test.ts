import test from 'node:test'
import assert from 'node:assert/strict'
import { buildPots, refundUncalled, splitPot } from '../src/engine/pots.ts'

const live = (amount: number) => ({ amount, folded: false })
const folded = (amount: number) => ({ amount, folded: true })

test('tre all-in diversi creano un main pot e un side pot', () => {
  assert.deepEqual(buildPots([live(100), live(300), live(300)]), [
    { amount: 300, eligible: [0, 1, 2] },
    { amount: 400, eligible: [1, 2] },
  ])
})

test('quattro stack diversi creano tre piatti', () => {
  assert.deepEqual(buildPots([live(50), live(120), live(200), live(200)]), [
    { amount: 200, eligible: [0, 1, 2, 3] },
    { amount: 210, eligible: [1, 2, 3] },
    { amount: 160, eligible: [2, 3] },
  ])
})

test('le fiches di chi ha foldato restano nel piatto senza creare piatti in più', () => {
  assert.deepEqual(buildPots([live(200), folded(80), live(200)]), [{ amount: 480, eligible: [0, 2] }])
})

test('la parte non chiamata torna a chi ha puntato', () => {
  assert.deepEqual(refundUncalled([500, 200, 100]), { seat: 0, amount: 300 })
  assert.equal(refundUncalled([200, 200, 100]), null)
})

test('le fiches dispari vanno una alla volta da sinistra del bottone', () => {
  assert.deepEqual(splitPot(101, [0, 2], 0, 3), [{ seat: 2, amount: 51 }, { seat: 0, amount: 50 }])
  assert.deepEqual(splitPot(101, [0, 2], 2, 3), [{ seat: 0, amount: 51 }, { seat: 2, amount: 50 }])
  assert.deepEqual(splitPot(11, [0, 1, 3], 1, 4), [
    { seat: 3, amount: 4 }, { seat: 0, amount: 4 }, { seat: 1, amount: 3 },
  ])
})
