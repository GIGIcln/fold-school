import test from 'node:test'
import assert from 'node:assert/strict'
import { cardName, fullDeck, parseCards, rankOf, suitOf } from '../src/engine/cards.ts'

test('il mazzo ha 52 carte diverse', () => {
  assert.equal(new Set(fullDeck()).size, 52)
})

test('ogni carta sopravvive al giro nome -> carta', () => {
  for (const card of fullDeck()) assert.deepEqual(parseCards(cardName(card)), [card])
})

test('valore e seme sono leggibili', () => {
  const [ace, two] = parseCards('As 2c')
  assert.equal(rankOf(ace), 14)
  assert.equal(rankOf(two), 2)
  assert.notEqual(suitOf(ace), suitOf(two))
})

test('rifiuta carte inesistenti o ripetute', () => {
  assert.throws(() => parseCards('1s'))
  assert.throws(() => parseCards('Ax'))
  assert.throws(() => parseCards('As As'))
})
