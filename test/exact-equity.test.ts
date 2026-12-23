import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCards, rankOf, suitOf } from '../src/engine/cards.ts'
import { createRng } from '../src/engine/rng.ts'
import { allCombos, equity, type Combo } from '../src/math/equity.ts'

// Fonte: https://raw.githubusercontent.com/girving/poker/master/exact.txt (Geoffrey Irving, enumerazione completa).
// Conteggi interi su tutte le combinazioni di semi: [mano, avversario, vittorie, sconfitte, pareggi].
const COUNTS: [string, string, number, number, number][] = [
  ['2h 2c', '22', 71336, 71336, 3281936],
  ['3h 3c', '22', 16015296, 3510204, 1022148],
  ['6h 6c', '22', 16549500, 3581172, 416976],
  ['3h 2c', '22', 3119882, 6526000, 627942],
  ['6h 4c', '32o', 11465487, 6336675, 2745486],
  ['5h 2c', '43s', 2507862, 2970952, 1370402],
  ['3h 2h', '22', 3524982, 6153270, 595572],
  ['4h 3h', '22', 9821178, 9930426, 796044],
  ['6h 2h', '66', 1134822, 8644614, 494388],
  ['3h 2h', '32o', 732888, 215940, 9324996],
  ['3h 2h', '32s', 366444, 366444, 4404024],
  ['6h 5h', '65o', 735090, 222294, 9316440],
  ['4h 2c', '32s', 1428297, 1373065, 2335550],
]

const inClass = (name: string) => ([a, b]: Combo) => {
  const ranks = [a, b].map(rankOf).sort((x, y) => y - x).join('')
  const suited = suitOf(a) === suitOf(b)
  return ranks === name[0] + name[1] && (name.length === 2 || suited === (name[2] === 's'))
}

for (const [hand, villain, win, lose, tie] of COUNTS) {
  test(`${hand} contro ${villain}: identico al conteggio della fonte`, () => {
    const hero = parseCards(hand) as Combo
    const range = allCombos(hero).filter(inClass(villain))
    const result = equity({ hero, opponents: [range], board: [] }, { rng: createRng('x'), exactLimit: 1e8 })
    assert.equal(result.method, 'exact')
    const total = win + lose + tie
    // Confronto tra interi: le combinazioni enumerate possono essere un multiplo di quelle della fonte.
    assert.equal(Math.round(result.win * result.samples) * total, win * result.samples)
    assert.equal(Math.round(result.tie * result.samples) * total, tie * result.samples)
  })
}
