import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCards } from '../src/engine/cards.ts'
import { createRng } from '../src/engine/rng.ts'
import { viewFor } from '../src/engine/view.ts'
import { grade, pickQuiz, shuffled, solution, whoWins, type Exercise } from '../src/course/exercises.ts'
import { setup } from './helpers.ts'

const base = { id: 'x', prompt: '?', why: '' }

test('scelta, numero e posto: giusto solo il valore giusto', () => {
  const choice: Exercise = { ...base, kind: 'choice', options: ['a', 'b'], answer: 1 }
  assert.deepEqual([grade(choice, 1), grade(choice, 0), solution(choice)], [true, false, 'b'])
  const number: Exercise = { ...base, kind: 'number', answer: 50, unit: 'fiches' }
  assert.deepEqual([grade(number, 50), grade(number, 5), solution(number)], [true, false, '50 fiches'])
  const view = viewFor(setup({ stacks: [100, 100, 100], names: ['Tu', 'Ada', 'Bruno'] }), 0)
  const seat: Exercise = { ...base, kind: 'seat', view, answer: 2 }
  assert.deepEqual([grade(seat, 2), grade(seat, 0), solution(seat)], [true, false, 'Bruno'])
})

test('ordina: solo la sequenza esatta', () => {
  const order: Exercise = { ...base, kind: 'order', items: ['full', 'colore', 'scala'] }
  assert.deepEqual([grade(order, [0, 1, 2]), grade(order, [1, 0, 2]), grade(order, [0, 1])], [true, false, false])
  assert.equal(solution(order), 'full, colore, scala')
})

test('cinque carte migliori: vale ogni scelta con lo stesso punto', () => {
  const cards = parseCards('Kc Kd 8h 8s 3c 3d Ah')
  const five: Exercise = { ...base, kind: 'best-five', cards }
  assert.ok(grade(five, parseCards('Ah Kc Kd 8h 8s')))
  assert.ok(!grade(five, parseCards('3c Kc Kd 8h 8s')))
  assert.ok(!grade(five, parseCards('Ah Kc Kd 8h')), 'ne servono cinque')
  assert.ok(!grade(five, parseCards('Ah Kc Kd Ks Kh')), 'solo carte sul tavolo')
  assert.ok(!grade(five, [cards[0], cards[0], cards[1], cards[2], cards[3]]))
  assert.equal(solution(five), 'K♣ K♦ 8♥ 8♠ A♥: doppia coppia, K e 8')
  // Due carte dello stesso valore: una vale l'altra.
  const pair: Exercise = { ...base, kind: 'best-five', cards: parseCards('Ac Kd Qh Js 9c 9d 9h') }
  assert.ok(grade(pair, parseCards('9c 9d 9h Ac Kd')))
})

test('chi vince lo decide il motore', () => {
  const ask = (mine: string, his: string, board: string) => (whoWins('x', mine, his, board, '') as { answer: number }).answer
  assert.equal(ask('As Kd', 'Ah 9c', 'Ad 8s 5h 3c 2d'), 0)
  assert.equal(ask('Ah 9c', 'As Kd', 'Ad 8s 5h 3c 2d'), 1)
  assert.equal(ask('As 4d', 'Ah 3c', 'Ad Ks Qh 9c 8d'), 2)
})

test('la verifica pesca dieci domande diverse, in ordine variabile', () => {
  const pool = Array.from({ length: 16 }, (_, i): Exercise => ({ ...base, id: `e${i}`, kind: 'number', answer: i, unit: '' }))
  const ids = (seed: string) => pickQuiz(pool, createRng(seed)).map((e) => e.id)
  assert.equal(new Set(ids('a')).size, 10)
  assert.notDeepEqual(ids('a'), ids('b'))
})

test('le voci da ordinare non arrivano mai già in ordine', () => {
  for (let i = 0; i < 200; i++) {
    const order = shuffled(3, createRng(String(i)))
    assert.deepEqual([...order].sort(), [0, 1, 2])
    assert.notDeepEqual(order, [0, 1, 2])
  }
})
