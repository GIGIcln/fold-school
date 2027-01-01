import test from 'node:test'
import assert from 'node:assert/strict'
import type { Combo } from '../src/math/equity.ts'
import { callRange, headsUp, pushRange, versus } from '../src/strategy/push.ts'
import { GRID, handName, parseRange, percentOf } from '../src/strategy/ranges.ts'

const names = (range: Combo[]) => new Set(range.map(handName))

test('l’equity tra due mani è quella dell’enumerazione di Geoffrey Irving', () => {
  // https://raw.githubusercontent.com/girving/poker/master/exact.txt: vittorie, sconfitte, pareggi. Gli stessi conteggi di exact-equity.test.ts.
  const counts: [string, string, number, number, number][] = [
    ['33', '22', 16015296, 3510204, 1022148], ['66', '22', 16549500, 3581172, 416976], ['32o', '22', 3119882, 6526000, 627942],
    ['64o', '32o', 11465487, 6336675, 2745486], ['52o', '43s', 2507862, 2970952, 1370402], ['32s', '22', 3524982, 6153270, 595572],
    ['43s', '22', 9821178, 9930426, 796044], ['62s', '66', 1134822, 8644614, 494388], ['32s', '32o', 732888, 215940, 9324996],
    ['65s', '65o', 735090, 222294, 9316440], ['42o', '32s', 1428297, 1373065, 2335550],
  ]
  for (const [mine, theirs, win, lose, tie] of counts) {
    assert.ok(Math.abs(versus(mine, theirs) - (win + tie / 2) / (win + lose + tie)) <= 0.00005 + 1e-9, `${mine} contro ${theirs}`)
  }
})

test('l’equity di A contro B più quella di B contro A fa 1, e una mano contro sé stessa vale metà', () => {
  for (const a of GRID.flat()) for (const b of GRID.flat()) {
    assert.ok(Math.abs(versus(a, b) + versus(b, a) - 1) < 1e-9)
    assert.ok(versus(a, b) > 0.05 && versus(a, b) < 0.95, `${a} ${b}`)
  }
  assert.equal(versus('JTs', 'JTs'), 0.5)
})

test('in due, senza ante, si spinge e si chiama fin dove dice HoldemResources, entro mezzo big blind', () => {
  // https://www.holdemresources.net/hune: fino a quanti big blind. 54s: la pagina scrive "20+", quindi si guarda solo sotto.
  const shoves = { K2o: 11.6, Q2o: 7, J5o: 6, T7o: 9, '92s': 3.7, '72o': 1.6, '54s': 20, '32s': 1.7, Q8o: 13, J2s: 8.5 }
  const calls = { K2o: 8.1, Q5o: 6.8, J9o: 9.5, T9s: 11.5, 22: 15, A2o: 15.8, Q2s: 7.2, '87s': 6.5 }
  for (const [side, limits] of [['push', shoves], ['call', calls]] as const) {
    for (const [hand, limit] of Object.entries(limits)) {
      assert.ok(names(headsUp(limit - 0.5, 0)[side]).has(hand), `${side} ${hand} a ${limit - 0.5}`)
      if (hand !== '54s') assert.ok(!names(headsUp(limit + 0.5, 0)[side]).has(hand), `${side} ${hand} a ${limit + 0.5}`)
    }
  }
})

test('in due con un big blind o meno non c’è niente da foldare', () => {
  for (const stack of [0.3, 0.5, 1]) for (const range of Object.values(headsUp(stack, 1))) assert.equal(range.length, 1326, String(stack))
})

/** PokerSkill, 29 dicembre 2026 (docs/fonti.md): dal primo a parlare in nove fino allo small blind. Solo un controllo. */
const SOURCE: Record<number, number[]> = {
  5: [23.4, 27.0, 30.6, 33.3, 39.1, 43.6, 54.4, 83.1], 10: [15.4, 17.2, 20.4, 24.0, 30.6, 34.2, 44.2, 71.9],
  15: [10.9, 12.8, 15.1, 17.8, 21.3, 29.7, 36.7, 61.7], 20: [7.8, 8.9, 12.1, 14.0, 18.9, 23.7, 33.0, 54.4],
}

test('ogni all-in sta entro 3 punti da PokerSkill, da 5 a 20 big blind', () => {
  for (const [stack, row] of Object.entries(SOURCE)) row.forEach((declared, i) => {
    const ours = percentOf(pushRange(8 - i, Number(stack)))
    assert.ok(Math.abs(ours - declared) <= 3, `${stack} big blind, ${8 - i} dietro: ${ours.toFixed(1)} contro ${declared}`)
  })
})

test('più giocatori dietro o più fiches: meno mani, mai altre', () => {
  const inside = (few: Combo[], many: Combo[], label: string) => {
    const wide = names(many)
    assert.ok([...names(few)].every((hand) => wide.has(hand)), label)
  }
  for (const stack of [2, 5, 8, 10, 12, 16, 20]) for (let behind = 8; behind > 1; behind--) inside(pushRange(behind, stack), pushRange(behind - 1, stack), `${behind} dietro, ${stack}`)
  for (let behind = 2; behind <= 8; behind++) for (let stack = 2; stack < 20; stack++) inside(pushRange(behind, stack + 1), pushRange(behind, stack), `${behind} dietro, ${stack}`)
})

test('un range di call ha le mani che valgono il prezzo, e nessun’altra', () => {
  // Contro soli assi: 72o ha l'11,8%, KK il 18,05%.
  const aces = parseRange('AA')
  assert.deepEqual(names(callRange(aces, 0.5)), new Set(['AA']))
  assert.ok(!names(callRange(aces, 0.181)).has('KK') && names(callRange(aces, 0.18)).has('KK'))
  assert.equal(callRange(aces, 0).length, 1326)
  // Contro AA e AK, con in mano KK restano 6 AA, 2 AKs e 6 AKo: conta anche che due re li ho io.
  const mine = (6 * versus('KK', 'AA') + 2 * versus('KK', 'AKs') + 6 * versus('KK', 'AKo')) / 14
  const range = parseRange('AA, AKs, AKo')
  assert.ok(names(callRange(range, mine - 1e-6)).has('KK') && !names(callRange(range, mine + 1e-6)).has('KK'))
})

test('in due il range di call è lo stesso che dà il prezzo contro chi spinge', () => {
  const { push, call } = headsUp(10, 1)
  const [mine, same] = [callRange(push, 9 / 21), call].map(names)
  const differ = [...new Set([...mine, ...same])].filter((hand) => mine.has(hand) !== same.has(hand))
  assert.ok(differ.length <= 2, `mani diverse: ${differ}`)
})
