import test from 'node:test'
import assert from 'node:assert/strict'
import { callHint } from '../src/cli/testo.ts'

test('call normale: mostra solo le pot odds', () => {
  assert.equal(callHint([50, 150, 20], 0, 100), 'pot odds: in pari col 31% di equity')
})

test('call all-in per meno: dice quanta parte del piatto è in palio', () => {
  assert.equal(callHint([50, 550], 0, 100), 'in palio per te 200 su 600, pot odds: in pari col 33% di equity')
})

test('call non coperto: dice quanto si rischia davvero', () => {
  assert.equal(callHint([0, 20, 30], 0, 100), 'rischi solo 30, il resto torna indietro, pot odds: in pari col 38% di equity')
})
