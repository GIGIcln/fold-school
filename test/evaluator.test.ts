import test from 'node:test'
import assert from 'node:assert/strict'
import { cardName, parseCards } from '../src/engine/cards.ts'
import { bestFive, categoryOf, describe, evaluate } from '../src/engine/evaluator.ts'
import { createRng, shuffledDeck } from '../src/engine/rng.ts'
import { naiveCompare } from './naive.ts'

const score = (text: string) => evaluate(parseCards(text))
const beats = (a: string, b: string) => assert.ok(score(a) > score(b), `${a} deve battere ${b}`)
const ties = (a: string, b: string) => assert.equal(score(a), score(b), `${a} pareggia ${b}`)

test('le categorie sono ordinate dalla carta alta alla scala colore', () => {
  const ladder = [
    'As Kd 9h 7c 2s', 'As Ad 9h 7c 2s', 'As Ad 9h 9c 2s', 'As Ad Ah 9c 2s', '9s 8d 7h 6c 5s',
    'As Js 9s 7s 2s', 'As Ad Ah 9c 9s', 'As Ad Ah Ac 2s', '9s 8s 7s 6s 5s',
  ]
  ladder.forEach((hand, i) => assert.equal(categoryOf(score(hand)), i))
  for (let i = 1; i < ladder.length; i++) beats(ladder[i], ladder[i - 1])
})

test('scala A-2-3-4-5: vale, ed è la più bassa', () => {
  assert.equal(categoryOf(score('As 2d 3h 4c 5s')), 4)
  beats('2s 3d 4h 5c 6s', 'As 2d 3h 4c 5s')
  beats('2s 3s 4s 5s 6s', 'As 2s 3s 4s 5s')
  assert.equal(categoryOf(score('As 2s 3s 4s 5s')), 8)
})

test("la scala non gira attorno all'asso", () => {
  assert.equal(categoryOf(score('Qs Kd Ah 2c 3s')), 0)
})

test('il kicker decide a parità di coppia', () => {
  beats('As Kd Ah 7c 4s 3d 2h', 'As Qd Ah 7c 4s 3d 2h')
})

test('il kicker non conta quando le 5 migliori sono le stesse', () => {
  ties('As 3d Ah Kc Qs Jd 9h', 'Ac 2d Ah Kc Qs Jd 9h')
})

test('il quarto kicker decide tra due carte alte', () => {
  beats('As Kd 9h 7c 4s', 'Ad Kh 9c 7s 3d')
})

test('con tre coppie contano le due più alte e il miglior kicker, anche se era una coppia', () => {
  ties('As Ad Ks Kd Qs Qd 2h', 'As Ad Ks Kd Qs 3d 2h')
})

test('con due tris si forma un full', () => {
  ties('As Ad Ah Ks Kd Kh 2c', 'As Ad Ah Ks Kd 3h 2c')
})

test('nel full conta prima il tris', () => {
  beats('3s 3d 3h 2c 2s', '2s 2d 2h Ac As')
})

test('il kicker decide un poker sul board', () => {
  beats('8s 8d 8h 8c As', '8s 8d 8h 8c Ks')
})

test('se il board è la mano migliore, tutti pareggiano', () => {
  ties('2c 3d Ts Js Qs Ks As', '4h 4d Ts Js Qs Ks As')
})

test('il colore si confronta carta per carta e il seme non conta', () => {
  beats('As Js 9s 7s 3s', 'Ah Jh 9h 7h 2h')
  ties('As Js 9s 7s 3s', 'Ah Jh 9h 7h 3h')
})

test('bestFive restituisce le cinque carte che fanno il punto', () => {
  const names = (text: string) => bestFive(parseCards(text)).map(cardName).sort().join(' ')
  assert.equal(names('As 2d 3h 4c 5s Kd Kh'), '2d 3h 4c 5s As')
  assert.equal(names('As Ad Ks Kd Qs Qd 2h').split(' ').length, 5)
})

test('bestFive mette prima le carte più importanti', () => {
  const names = (text: string) => bestFive(parseCards(text)).map(cardName).join(' ')
  assert.equal(names('9c Kd 2s Ah 2h 5h 3c'), '2s 2h Ah Kd 9c')
  assert.equal(names('5s Kd As 2d 3h 4c Kh'), '5s 4c 3h 2d As')
  assert.equal(names('2c 2s Kd Ks Kh 7d 8d'), 'Kd Ks Kh 2c 2s')
})

test('la descrizione in italiano nomina punto e carte', () => {
  assert.equal(describe(score('As Ks Qs Js Ts')), 'scala reale')
  assert.equal(describe(score('As 2d 3h 4c 5s')), 'scala al 5')
  assert.equal(describe(score('8s Qd Jh Tc 9s')), 'scala alla Q')
  assert.equal(describe(score('8s 7d 6h 5c 4s')), "scala all'8")
  assert.equal(describe(score('Ks Kd Kh 2c 2s')), 'full di K con 2')
  assert.equal(describe(score('Ks Kd 4h 4c 2s')), 'doppia coppia, K e 4')
  assert.equal(describe(score('7s 7d 7h Ac 2s')), 'tris di 7')
  assert.equal(describe(score('Ks Kd 9h 4c 2s')), 'coppia di K')
  assert.equal(describe(score('As Kd 9h 4c 2s')), 'carta alta A')
})

test('coincide con un valutatore indipendente su 20.000 confronti casuali', () => {
  const rng = createRng('confronto')
  for (let i = 0; i < 20_000; i++) {
    const deck = shuffledDeck(`c${i}`)
    const size = 5 + rng.int(3)
    const a = deck.slice(0, size)
    // metà delle volte le due mani condividono il board, come in una mano vera
    const b = i % 2 ? deck.slice(10, 10 + size) : [...deck.slice(10, 12), ...a.slice(2)]
    assert.equal(Math.sign(evaluate(a) - evaluate(b)), naiveCompare(a, b), `${a.map(cardName)} / ${b.map(cardName)}`)
  }
})
