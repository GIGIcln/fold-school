import test from 'node:test'
import assert from 'node:assert/strict'
import { callEv, callTerms, combinations, foldsNeeded, hitProbability, impliedOddsNeeded, requiredEquity, ruleOfTwoAndFour } from '../src/math/odds.ts'

const near = (actual: number, expected: number, tolerance = 5e-5) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} invece di ${expected}`)

test('combinazioni', () => {
  assert.equal(combinations(52, 2), 1326)
  assert.equal(combinations(48, 5), 1_712_304)
  assert.equal(combinations(3, 5), 0)
})

test('equity richiesta: chiamare 50 in un piatto da 150 chiede il 25%', () => {
  assert.equal(requiredEquity(150, 50), 0.25)
  assert.equal(requiredEquity(200, 100), 1 / 3)
})

test('EV del call: zero al pareggio, positivo sopra, negativo sotto', () => {
  near(callEv(0.25, 150, 50), 0)
  near(callEv(0.4, 150, 50), 30)
  near(callEv(0.1, 150, 50), -30)
})

test('probabilità esatta di centrare un out', () => {
  near(hitProbability(9, 47, 1), 9 / 47)
  near(hitProbability(9, 46, 1), 9 / 46)
  near(hitProbability(9, 47, 2), 1 - (38 / 47) * (37 / 46))
  assert.equal(hitProbability(0, 47, 2), 0)
})

test('la regola del 2 e del 4 è una stima: vicina con pochi outs, alta con tanti', () => {
  near(ruleOfTwoAndFour(9, 1), 0.18)
  near(ruleOfTwoAndFour(9, 2), 0.36)
  assert.ok(Math.abs(ruleOfTwoAndFour(9, 2) - hitProbability(9, 47, 2)) < 0.02)
  assert.ok(ruleOfTwoAndFour(15, 2) - hitProbability(15, 47, 2) > 0.05)
})

test('implied odds: vincite future necessarie per pareggiare', () => {
  // 20% di equity, 50 da chiamare in 100: servono altri 100.
  near(impliedOddsNeeded(0.2, 100, 50), 100)
  assert.equal(impliedOddsNeeded(0.5, 100, 50), 0)
  assert.equal(impliedOddsNeeded(0, 100, 50), Infinity)
})

const seat = (total: number, more = {}) => ({ total, folded: false, allIn: false, ...more })

test('call all-in per meno: conta solo il piatto che posso vincere', () => {
  // 50 a testa già nel piatto, l'avversario punta 500 e a me restano 100.
  assert.deepEqual(callTerms([seat(50), seat(550)], 0, 100), { pot: 200, call: 100 })
  const { pot, call } = callTerms([seat(50), seat(550)], 0, 100)
  assert.equal(requiredEquity(pot, call), 1 / 3)
})

test('call normale: il piatto è quello che si vede', () => {
  assert.deepEqual(callTerms([seat(50), seat(150), seat(20)], 0, 100), { pot: 220, call: 100 })
})

test('big blind corto: la parte che tornerebbe indietro non è rischiata', () => {
  // Chiamo 100, ma il big blind ha solo 30 e lo small blind ha foldato 20.
  const shortBlind = seat(30, { allIn: true })
  assert.deepEqual(callTerms([seat(0), seat(20, { folded: true }), shortBlind], 0, 100), { pot: 50, call: 30 })
  // Se invece lo small blind può ancora chiamare, rischio tutto il call.
  assert.deepEqual(callTerms([seat(0), seat(20), shortBlind], 0, 100), { pot: 50, call: 100 })
})

test('quante volte devono foldare perché un bluff vada in pari', () => {
  assert.equal(foldsNeeded(10, 5), 5 / 15)
  assert.equal(foldsNeeded(20, 20), 0.5)
  // Con 9 carte buone su 47 a mezzo piatto: 23 × 9/47 − 6 = −1,596 quando chiamano, 11 quando foldano.
  assert.ok(Math.abs(foldsNeeded(11, 6, 9 / 47) - 1.5957 / 12.5957) < 1e-4)
  // Se il conto è già in pari quando chiamano, non serve che foldi nessuno.
  assert.equal(foldsNeeded(10, 5, 0.5), 0)
})
