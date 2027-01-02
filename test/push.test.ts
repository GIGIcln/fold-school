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
  // Tutti gli stack da 1 a 20, a passi di mezzo: lontano dal limite non ci devono essere buchi.
  for (let stack = 1; stack <= 20; stack += 0.5) {
    const ours = headsUp(stack, 0)
    for (const [side, limits] of [['push', shoves], ['call', calls]] as const) {
      const range = names(ours[side])
      for (const [hand, limit] of Object.entries(limits)) {
        if (Math.abs(stack - limit) >= 0.5) assert.equal(range.has(hand), stack < limit, `${side} ${hand} a ${stack}`)
      }
    }
  }
})

test('in due il calcolo si assesta, e con l’ante le percentuali sono queste', () => {
  // T8o: la pagina dice 17,5. Con una media che pesa uguale tutti i giri restava dentro fino a 19,5.
  assert.ok(!names(headsUp(18.5, 0).push).has('T8o'))
  // E con l'ante, che HoldemResources qui non ha: percentuali nostre, fissate.
  const percents = [5, 10, 15].map((stack) => Object.values(headsUp(stack, 1)).map((range) => percentOf(range).toFixed(1)))
  assert.deepEqual(percents, [['82.2', '82.2'], ['71.0', '53.2'], ['61.7', '40.6']])
  assert.deepEqual(names(pushRange(1, 10)), names(headsUp(10, 1).push), 'con il solo big blind dietro l’ante è intero')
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

test('meno giocatori dietro: le stesse mani e altre in più', () => {
  for (const stack of [2, 3, 5, 6, 7, 8, 9, 10, 12, 16, 20]) for (let behind = 8; behind > 1; behind--) {
    const wide = names(pushRange(behind - 1, stack))
    const lost = [...names(pushRange(behind, stack))].filter((hand) => !wide.has(hand))
    assert.deepEqual(lost, [], `${behind} dietro, ${stack}`)
  }
})

test('più fiches: meno mani, ma non sempre le stesse', () => {
  for (let behind = 2; behind <= 8; behind++) for (let stack = 2; stack < 20; stack += 0.5) {
    assert.ok(pushRange(behind, stack + 0.5).length <= pushRange(behind, stack).length, `${behind} dietro, ${stack}`)
  }
  // Una mano che vive di chi folda, come 54s, a 10 big blind si spinge e a 5 no: a 5 i bui chiamano quasi con tutto.
  assert.ok(names(pushRange(2, 10)).has('54s') && !names(pushRange(2, 5)).has('54s'))
})

test('le mani che la verifica ha trovato sbagliate', () => {
  const button = names(pushRange(2, 5))
  for (const hand of ['53s', '84s', '74s', '76o']) assert.ok(!button.has(hand), `${hand} dal bottone a 5`)
  for (const hand of ['K4o', 'K3o', 'K2o', 'Q7o']) assert.ok(button.has(hand), `${hand} dal bottone a 5`)
  const weak: [number, string][] = [[8, 'A9o'], [7, 'A8o'], [6, 'A7o'], [5, 'A4o']]
  for (const [behind, hand] of weak) assert.ok(!names(pushRange(behind, 10)).has(hand), `${hand} con ${behind} dietro a 10`)
  for (const behind of [5, 6, 7, 8]) for (const hand of ['K9s', 'Q9s', 'T9s']) assert.ok(names(pushRange(behind, 10)).has(hand), `${hand} con ${behind} dietro a 10`)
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

test('chi ha ancora giocatori dietro chiama con più equity: un punto per ognuno a 10 big blind, due a 5, fino a tre giocatori e mai più di sei in tutto', () => {
  const push = pushRange(8, 10)
  for (const [behind, stack, points] of [[0, 5, 0], [1, 10, 1], [2, 10, 2], [3, 10, 3], [7, 10, 3], [1, 5, 2], [7, 5, 6], [7, 3, 6], [3, 0.5, 6], [1, 4, 2.5], [1, 1, 6]]) {
    assert.deepEqual(names(callRange(push, 0.45, { behind, stack })), names(callRange(push, 0.45 + points / 100)), `${behind} dietro, ${stack}`)
  }
  // Le mani trovate dalla verifica: subito dopo l'all-in del primo a parlare perdevano da 0,3 a 0,7 big blind.
  const short = names(callRange(pushRange(8, 5), 5 / 12.5, { behind: 7, stack: 5 }))
  for (const hand of ['A3o', 'A7o', 'A8o']) assert.ok(!short.has(hand), hand)
  assert.ok(short.has('ATo'))
})

test('senza small blind il bottone non ha niente nel piatto, e spinge meno', () => {
  const dead = (stack: number) => pushRange(1, stack, true)
  // Percentuali rifatte da una verifica indipendente: 73, 67 e 59.
  const percents = [3, 5, 10].map((stack) => percentOf(dead(stack)))
  percents.forEach((ours, i) => assert.ok(Math.abs(ours - [73, 67, 59][i]) < 1, String(ours)))
  for (const stack of [3, 5, 10]) assert.ok([...names(dead(stack))].every((hand) => names(pushRange(1, stack)).has(hand)), String(stack))
  assert.ok(names(pushRange(1, 5)).has('T2o') && !names(dead(5)).has('T2o'))
  // Con altri dietro la tabella resta quella.
  assert.deepEqual(names(pushRange(2, 5, true)), names(pushRange(2, 5)))
})

test('contro l’all-in di chi parla per primo in nove a 10 big blind', () => {
  // In palio 10 + bui + ante. Il big blind, pagato l'ante, ne gioca solo 9. PokerSkill: 7,5, 10,3 e 12,8 (docs/fonti.md).
  const push = pushRange(8, 10)
  const call = (toCall: number, pot: number, behind: number) => callRange(push, toCall / (pot + toCall), { behind, stack: 10 })
  const percents = [call(10, 12.5, 7), call(9.5, 12.5, 1), call(8, 11.5, 0)].map(percentOf)
  percents.forEach((ours, i) => assert.ok(Math.abs(ours - [7.5, 10.3, 12.8][i]) <= 3, `${ours}`))
  assert.deepEqual(percents.map((x) => x.toFixed(1)), ['7.5', '9.7', '13.1'])
  assert.ok(!names(call(10, 12.5, 7)).has('ATo') && !names(call(10, 12.5, 7)).has('55'))
})

/** Le tabelle, riscritte: cambiarne una per sbaglio, anche a parità di combinazioni, deve far fallire il test. */
const OURS: Record<number, Record<number, string>> = {
  10: {
    8: '33+, A7s+, K9s+, Q9s+, J9s+, T9s, ATo+, KQo',
    7: '22+, A4s+, K9s+, Q9s+, J9s+, T9s, 98s, ATo+, KJo+',
    6: '22+, A2s+, K9s+, Q9s+, J9s+, T8s+, 98s, A9o+, KJo+, QJo',
    5: '22+, A2s+, K8s+, Q9s+, J8s+, T8s+, 98s, 87s, A7o+, KTo+, QJo',
    4: '22+, A2s+, K6s+, Q8s+, J8s+, T8s+, 97s+, 87s, 76s, A4o+, KTo+, QTo+, JTo',
    3: '22+, A2s+, K4s+, Q8s+, J8s+, T7s+, 97s+, 86s+, 76s, 65s, A2o+, K9o+, QTo+, JTo',
    2: '22+, A2s+, K2s+, Q4s+, J7s+, T6s+, 96s+, 85s+, 75s+, 64s+, 54s, A2o+, K5o+, Q9o+, J9o+, T9o',
  },
  5: {
    8: '22+, A2s+, K8s+, Q9s+, J9s+, T9s, 98s, A7o+, KTo+, QJo',
    7: '22+, A2s+, K6s+, Q8s+, J9s+, T8s+, 98s, A5o+, KTo+, QTo+',
    6: '22+, A2s+, K5s+, Q8s+, J8s+, T8s+, 98s, A3o+, KTo+, QTo+, JTo',
    5: '22+, A2s+, K4s+, Q8s+, J8s+, T8s+, 97s+, 87s, 76s, A2o+, K9o+, QTo+, JTo',
    4: '22+, A2s+, K2s+, Q6s+, J7s+, T7s+, 97s+, 87s, 76s, A2o+, K8o+, Q9o+, JTo',
    3: '22+, A2s+, K2s+, Q3s+, J7s+, T7s+, 97s+, 86s+, 76s, A2o+, K5o+, Q8o+, J9o+, T9o',
    2: '22+, A2s+, K2s+, Q2s+, J4s+, T6s+, 96s+, 86s+, 76s, A2o+, K2o+, Q5o+, J8o+, T8o+, 98o',
  },
}

test('le tabelle a 10 e a 5 big blind, e come si passa dall’una all’altra, sono proprio queste', () => {
  for (const [stack, rows] of Object.entries(OURS)) for (const [behind, text] of Object.entries(rows)) {
    assert.deepEqual(names(pushRange(Number(behind), Number(stack))), names(parseRange(text)), `${behind} dietro, ${stack}`)
  }
  assert.deepEqual(names(pushRange(8, 12)), names(parseRange('55+, A9s+, KTs+, QTs+, JTs, ATo+, KQo')))
  assert.deepEqual(names(pushRange(2, 7)), names(parseRange('22+, A2s+, K2s+, Q2s+, J5s+, T6s+, 96s+, 86s+, 75s+, 65s, A2o+, K3o+, Q8o+, J8o+, T8o+')))
  // Appena sopra i 5 big blind qualcosa è già uscito.
  const near = names(pushRange(8, 6))
  assert.deepEqual(['22', 'K8s', '98s', 'QJo', 'A7o', 'KTo'].map((hand) => near.has(hand)), [false, false, false, false, true, true])
  assert.deepEqual(names(pushRange(8, 3)), names(parseRange('22+, A2s+, K5s+, Q8s+, J8s+, T8s+, 98s, A3o+, KTo+, QTo+, JTo')))
  assert.deepEqual(names(pushRange(8, 40)), new Set(['AA']), 'gli assi restano sempre')
})
