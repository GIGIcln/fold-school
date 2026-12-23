import test from 'node:test'
import assert from 'node:assert/strict'
import { cardName, parseCards } from '../src/engine/cards.ts'
import { CATEGORY } from '../src/engine/evaluator.ts'
import { improvingOuts, outsAgainst } from '../src/math/outs.ts'

const count = (hole: string, board: string) => {
  const outs = improvingOuts(parseCards(hole), parseCards(board))
  return Object.fromEntries([...outs].map(([category, cards]) => [category, cards.length]))
}

test('progetto di colore con due overcard: 9 outs per il colore, 6 per la coppia', () => {
  assert.deepEqual(count('Ah Kh', 'Qh 7h 2c'), { [CATEGORY.flush]: 9, [CATEGORY.pair]: 6 })
})

test('scala bilaterale 8 outs, a incastro 4', () => {
  assert.equal(count('9h 8c', '7d 6s 2c')[CATEGORY.straight], 8)
  assert.equal(count('9h 8c', '7d 5s 2c')[CATEGORY.straight], 4)
})

test('coppia servita: 2 outs per il set', () => {
  assert.deepEqual(count('8h 8c', 'Kd 6s 2c'), { [CATEGORY.trips]: 2 })
})

test('set: full o poker', () => {
  assert.deepEqual(count('8h 8c', '8d 6s 2c'), { [CATEGORY.fullHouse]: 6, [CATEGORY.quads]: 1 })
})

test('una carta che accoppia solo il board non è un out', () => {
  const outs = improvingOuts(parseCards('Ah Ac'), parseCards('Kd 7s 2c'))
  assert.deepEqual([...outs.values()].flat().map(cardName).sort(), ['Ad', 'As'])
})

test('contro una mano nota contano solo le carte che portano in testa', () => {
  // Il colore di cuori batte il set, ma il 2h accoppia il board e dà full all'avversario.
  const { win } = outsAgainst(parseCards('Ah 9h'), parseCards('7d 7c'), parseCards('Kh 7h 2c'))
  assert.equal(win.length, 8)
  assert.ok(!win.map(cardName).includes('2h'))
})

test('outs per il pareggio separati da quelli per la vittoria', () => {
  // Il board ha già quattro carte a scala colore: un asso o una picca danno a tutti la stessa mano.
  const { win, tie } = outsAgainst(parseCards('3h 4c'), parseCards('Ad Ac'), parseCards('Ks Qs Js Ts'))
  assert.deepEqual(win, [])
  assert.deepEqual(tie.map(cardName).sort(), ['2s', '3s', '4s', '5s', '6s', '7s', '8s', '9s', 'Ah', 'As'])
})
