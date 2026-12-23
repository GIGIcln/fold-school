import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCards, type Card } from '../src/engine/cards.ts'
import { createRng } from '../src/engine/rng.ts'
import { allCombos, equity, type Combo } from '../src/math/equity.ts'

const combo = (text: string) => parseCards(text) as Combo
const known = (hero: string, villain: string, board = '') =>
  equity({ hero: combo(hero), opponents: [[combo(villain)]], board: parseCards(board) }, { rng: createRng('e') })

// Fonte: https://www.deucescracked.com/blog/preflop-poker-equity-matchups-exact-data
// Vittorie della prima mano, della seconda e pareggi, in percentuale.
const EXACT: [string, string, number, number, number][] = [
  ['Ah As', 'Kd Kc', 81.06, 18.55, 0.38],
  ['Ah As', 'Kh Ks', 82.36, 17.09, 0.54],
  ['Ah As', 'Ad Kd', 87.23, 11.51, 1.26],
  ['Ah Kc', 'Ad Qc', 72.35, 22.97, 4.68],
  ['Qh Qs', 'Ad Kd', 53.59, 46.02, 0.39],
  ['Qh Qs', 'Ad Kc', 56.99, 42.66, 0.34],
  ['2h 2s', 'Ad Kc', 52.75, 46.67, 0.58],
  ['2h 2s', 'Ad Kd', 49.6, 49.77, 0.63],
  ['Ah As', '7d 2c', 87.24, 12.4, 0.36],
  ['9h 8h', 'Ad Ac', 22.47, 77.22, 0.3],
  ['Ah Kc', '3d 2c', 65.68, 33.74, 0.58],
  ['Jh Th', 'Ad Kc', 40.97, 58.61, 0.42],
]

test('equity preflop esatta uguale alla tabella della fonte', () => {
  for (const [a, b, win, lose, tie] of EXACT) {
    const result = known(a, b)
    assert.equal(result.method, 'exact')
    assert.equal(result.samples, 1_712_304)
    const label = `${a} / ${b}`
    // La fonte arrotonda a due decimali.
    assert.ok(Math.abs(result.win * 100 - win) < 0.0051, `${label} vittorie ${result.win * 100}`)
    assert.ok(Math.abs(result.tie * 100 - tie) < 0.0051, `${label} pareggi ${result.tie * 100}`)
    assert.ok(Math.abs((1 - result.win - result.tie) * 100 - lose) < 0.0051, `${label} sconfitte`)
  }
})

// Fonte: https://www.deucescracked.com/blog/texas-holdem-equity-vs-random-opponents-by-hand-data
// Simulazione da 180.000 prove, un decimale: equity contro 1, 3 e 8 avversari con carte a caso.
const VS_RANDOM: [string, number, number, number][] = [
  ['Ah As', 85.3, 63.9, 34.5],
  ['Ah Kh', 67.2, 41.6, 22.7],
  ['7h 7s', 66.2, 34.3, 14.8],
  ['Jh Th', 57.7, 33.8, 17.8],
  ['7h 2s', 34.5, 14.1, 5.3],
]

test('equity simulata contro mani a caso vicina alla fonte', () => {
  for (const [hand, ...expected] of VS_RANDOM) {
    for (const [i, count] of [1, 3, 8].entries()) {
      const hero = combo(hand)
      const result = equity(
        { hero, opponents: new Array(count).fill(allCombos(hero)), board: [] },
        { rng: createRng(`${hand}${count}`), samples: 60_000 },
      )
      assert.equal(result.method, 'simulated')
      const diff = Math.abs(result.equity * 100 - expected[i])
      // Quattro errori standard nostri, più quattro della fonte (0,12) e il suo arrotondamento.
      assert.ok(diff < 400 * result.standardError + 0.53, `${hand} contro ${count}: ${result.equity} e non ${expected[i]}`)
    }
  }
})

test('al river il risultato è certo', () => {
  assert.deepEqual(known('As Ad', 'Ks Kd', '2c 7d 9h Js 3c'), {
    equity: 1, win: 1, tie: 0, method: 'exact', samples: 1, standardError: 0,
  })
})

test('al turn bastano le 44 carte possibili', () => {
  // Nove cuori, meno 2h e 3h che accoppiano il board e danno full al set.
  const result = known('Ah 9h', '7d 7c', 'Kh 7h 2c 3s')
  assert.equal(result.samples, 44)
  assert.ok(Math.abs(result.win - 7 / 44) < 1e-12)
})

test('contro un range conta ogni combinazione possibile e scarta quelle bloccate', () => {
  const hero = combo('As Ad')
  const board = parseCards('2c 7d 9h Js 3c')
  const range = [combo('Ah Ac'), combo('As Kd'), combo('9c 9d'), combo('Kh Kc')]
  const result = equity({ hero, opponents: [range], board }, { rng: createRng('r') })
  assert.equal(result.samples, 3)
  assert.equal(result.win, 1 / 3)
  assert.equal(result.tie, 1 / 3)
  assert.equal(result.equity, 1 / 2)
})

test('simulazione ed enumerazione concordano entro l’errore dichiarato', () => {
  const spot = { hero: combo('Ah Kh'), opponents: [[combo('Qs Qd')]], board: parseCards('Qh 7h 2c') }
  const exact = equity(spot, { rng: createRng('a') })
  const simulated = equity(spot, { rng: createRng('a'), exactLimit: 0, samples: 40_000 })
  assert.equal(exact.method, 'exact')
  assert.equal(simulated.method, 'simulated')
  assert.ok(simulated.standardError > 0 && simulated.standardError < 0.005)
  assert.ok(Math.abs(exact.equity - simulated.equity) < 4 * simulated.standardError)
})

test('un range senza combinazioni possibili è un errore, non un numero', () => {
  const spot = { hero: combo('As Ad'), opponents: [[combo('As Kd')]], board: [] as Card[] }
  assert.throws(() => equity(spot, { rng: createRng('x') }))
  const clash = { hero: combo('2s 2d'), opponents: [[combo('As Kd')], [combo('As Qd')]], board: [] as Card[] }
  assert.throws(() => equity(clash, { rng: createRng('x') }))
})

test('allCombos esclude le carte già viste', () => {
  assert.equal(allCombos([]).length, 1326)
  assert.equal(allCombos(parseCards('As Ad')).length, 1225)
})

test('una mano con due volte la stessa carta è un errore', () => {
  const spot = { hero: combo('2c 2d'), opponents: [[[2, 2] as Combo]], board: [] as Card[] }
  assert.throws(() => equity(spot, { rng: createRng('x') }))
})

test('un pareggio a tre vale un terzo del piatto', () => {
  const spot = { hero: combo('2c 3d'), opponents: [[combo('4h 4d')], [combo('5h 5d')]], board: parseCards('Ts Js Qs Ks As') }
  const result = equity(spot, { rng: createRng('x'), samples: 300 })
  assert.equal(result.tie, 1)
  assert.ok(Math.abs(result.equity - 1 / 3) < 1e-9)
})

test('un board di lunghezza impossibile è un errore', () => {
  for (const board of ['2h', '2h 3h', '2h 3h 4h 5h 6h 7h']) assert.throws(() => known('As Ad', 'Ks Kd', board), /board/)
})

test('con range sovrapposti ogni coppia di mani possibile pesa uguale', () => {
  // Il primo ha AA o JJ, il secondo AA o 99: AA contro AA è impossibile, restano tre casi e QQ ne vince uno.
  const spot = {
    hero: combo('Qh Qc'),
    opponents: [[combo('As Ad'), combo('Js Jd')], [combo('As Ad'), combo('9s 9d')]],
    board: parseCards('2c 3h 4s 7d 8c'),
  }
  const result = equity(spot, { rng: createRng('range'), samples: 60_000 })
  assert.ok(Math.abs(result.win - 1 / 3) < 0.01, `${result.win}`)
})
