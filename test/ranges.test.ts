import test from 'node:test'
import assert from 'node:assert/strict'
import { pushRange } from '../src/strategy/push.ts'
import { BB_VS_BUTTON, GRID, handName, openRange, parseRange, percentOf, rangeText } from '../src/strategy/ranges.ts'

/**
 * Percentuali e liste dichiarate da PokerSkill (100 big blind, raise a 2,5, 3 dallo small blind), consultate il 25/12/2026.
 * Servono solo da controllo: l'app usa le tabelle nostre.
 */
const SOURCE = {
  EP: [10.6, '77+, ATs+, A5s-A3s, KTs+, QJs, AJo+, KQo'],
  MP: [14.8, '55+, A9s+, A5s-A2s, KTs+, QTs+, JTs, T9s, ATo+, KJo+'],
  UTG: [16.4, '44+, A3s+, K7s+, Q9s+, J9s+, T8s+, 98s, 76s, AJo+, KQo'],
  HJ: [22.3, '33+, A2s+, K5s+, Q8s+, J8s+, T8s+, 97s+, 87s, 76s, 65s, 54s, ATo+, KJo+, QJo'],
  CO: [28.2, '22+, A2s+, K4s+, Q6s+, J8s+, T7s+, 97s+, 86s+, 75s+, 65s, 54s, A9o+, KTo+, QTo+, JTo'],
  BTN: [42.4, '22+, A2s+, K2s+, Q2s+, J4s+, T6s+, 96s+, 85s+, 74s+, 64s+, 53s+, 43s, A5o+, K8o+, Q9o+, J9o+, T9o, 98o'],
  SB: [33.0, '22+, A2s+, K4s+, Q6s+, J7s+, T7s+, 96s+, 86s+, 76s, 65s, 54s, A5o+, K9o+, QTo+, JTo'],
  BB: [52.3, '22+, A2s+, K2s+, Q2s+, J2s+, T6s+, 95s+, 85s+, 74s+, 63s+, 52s+, 42s+, A2o+, K6o+, Q8o+, J8o+, T8o+, 98o, 87o'],
} as const

const names = (text: string) => [...new Set(parseRange(text).map(handName))].sort()

test('la notazione si legge come al tavolo', () => {
  assert.deepEqual(names('QQ+'), ['AA', 'KK', 'QQ'])
  assert.deepEqual(names('ATs+'), ['AJs', 'AKs', 'AQs', 'ATs'])
  assert.deepEqual(names('A5s-A3s'), ['A3s', 'A4s', 'A5s'])
  assert.deepEqual(names('KQo, 98s'), ['98s', 'KQo'])
  assert.equal(parseRange('AA').length, 6)
  assert.equal(parseRange('AKs').length, 4)
  assert.equal(parseRange('AKo').length, 12)
  assert.equal(parseRange('QQ+, KK').length, 18, 'una mano ripetuta conta una volta')
  for (const wrong of ['', 'AK', 'KAs', 'AAs', 'A5s-K3s', 'A5s-A3o', '77-55', '1Ks', 'AKs AQs']) assert.throws(() => parseRange(wrong), wrong)
})

test('la griglia ha le 169 mani, una volta ciascuna, e insieme fanno tutte le combinazioni', () => {
  const cells = GRID.flat()
  assert.equal(cells.length, 169)
  assert.equal(parseRange(cells.join(', ')).length, 1326)
  assert.deepEqual([GRID[0][0], GRID[0][1], GRID[1][0], GRID[12][12]], ['AA', 'AKs', 'AKo', '22'])
})

test('le liste della fonte danno le percentuali che dichiara', () => {
  for (const [name, [declared, list]] of Object.entries(SOURCE)) {
    assert.ok(Math.abs(percentOf(parseRange(list)) - declared) <= 0.1, name)
  }
})

const seat = (seats: number, behind: number) => (seats * 2 - (behind - 2)) % seats // bottone al posto 0
const open = (seats: number, behind: number) => openRange(seat(seats, behind), 0, seats)!

test('ogni tabella nostra sta entro 3 punti dalla fonte', () => {
  // behind: quanti parlano ancora dopo di me, bui compresi.
  const ours: [string, number][] = [
    ['EP', percentOf(open(9, 8).range)], ['MP', percentOf(open(9, 6).range)], ['UTG', percentOf(open(6, 5).range)],
    ['HJ', percentOf(open(6, 4).range)], ['CO', percentOf(open(6, 3).range)], ['BTN', percentOf(open(6, 2).range)],
    ['SB', percentOf(open(6, 1).range)], ['BB', percentOf(parseRange(BB_VS_BUTTON))],
  ]
  for (const [name, percent] of ours) {
    const declared = SOURCE[name as keyof typeof SOURCE][0]
    assert.ok(Math.abs(percent - declared) <= 3, `${name}: ${percent.toFixed(1)} contro ${declared}`)
  }
})

test('più ci si avvicina al bottone più mani si aprono, senza perderne nessuna', () => {
  for (let seats = 3; seats <= 9; seats++) {
    for (let behind = seats - 1; behind > 2; behind--) {
      const [tight, wide] = [open(seats, behind).range, open(seats, behind - 1).range].map((r) => new Set(r.map(handName)))
      assert.ok(wide.size >= tight.size && [...tight].every((hand) => wide.has(hand)), `${seats} posti, ${behind} dietro`)
    }
  }
})

test('lo small blind apre meno del bottone, e niente che il bottone non apra', () => {
  const button = new Set(open(6, 2).range.map(handName))
  assert.ok(open(6, 1).range.every((combo) => button.has(handName(combo))))
})

/** Le tabelle, riscritte: cambiarne una per sbaglio, anche a parità di combinazioni, deve far fallire il test. */
const OURS: Record<number, string> = {
  8: '77+, ATs+, KTs+, QTs+, JTs, AJo+, KQo',
  7: '77+, ATs+, KTs+, QTs+, JTs, AJo+, KQo',
  6: '55+, A2s+, KTs+, QTs+, JTs, T9s, 98s, AJo+, KQo',
  5: '44+, A2s+, K9s+, Q9s+, J9s+, T8s+, 98s, 87s, 76s, AJo+, KQo',
  4: '33+, A2s+, K6s+, Q8s+, J8s+, T8s+, 97s+, 87s, 76s, 65s, ATo+, KJo+, QJo',
  3: '22+, A2s+, K4s+, Q6s+, J7s+, T7s+, 97s+, 86s+, 75s+, 65s, 54s, A9o+, KTo+, QTo+, JTo',
  2: '22+, A2s+, K2s+, Q2s+, J5s+, T6s+, 96s+, 85s+, 75s+, 64s+, 53s+, A5o+, K8o+, Q9o+, J9o+, T9o, 98o',
  1: '22+, A2s+, K5s+, Q7s+, J7s+, T7s+, 97s+, 86s+, 76s, 65s, 54s, A5o+, K9o+, QTo+, JTo',
}

test('le tabelle sono quelle approvate, mano per mano', () => {
  for (const [behind, text] of Object.entries(OURS)) assert.equal(open(9, Number(behind)).text, text, `${behind} dietro`)
  assert.equal(BB_VS_BUTTON, '22+, A2s+, K2s+, Q2s+, J4s+, T6s+, 95s+, 85s+, 74s+, 63s+, 53s+, 43s, A2o+, K7o+, Q8o+, J8o+, T8o+, 98o, 87o')
})

test('conta chi deve ancora parlare, non il nome del posto', () => {
  assert.equal(open(9, 5).text, open(6, 5).text)
  assert.equal(openRange(3, 0, 4)!.text, open(6, 3).text, 'in quattro, UTG ha dietro bottone e bui come il cutoff')
  assert.equal(openRange(5, 2, 6)!.text, openRange(3, 0, 6)!.text, 'il bottone si sposta')
})

test('niente tabella al big blind, che non apre, né in due, dove manca una fonte', () => {
  assert.equal(openRange(2, 0, 6), null)
  assert.equal(openRange(0, 0, 2), null)
  assert.equal(openRange(1, 0, 2), null)
})

test('un range calcolato si scrive e si rilegge uguale', () => {
  for (const text of ['22+, A2s+, KTs+, QJs, AJo+', '77+, 55, 44, A5s-A2s, T9s, 98s, K9o', 'AA', 'AKs, AKo', BB_VS_BUTTON]) {
    assert.deepEqual(parseRange(rangeText(parseRange(text))), parseRange(text), text)
  }
  assert.equal(rangeText(parseRange('ATs, AJs, AQs, AKs, 99, TT, JJ, QQ, KK, AA, A5s, A4s, 76o')), '99+, ATs+, A5s-A4s, 76o')
  for (const behind of [1, 2, 5, 8]) for (const stack of [4, 7, 10]) {
    const range = pushRange(behind, stack)
    assert.deepEqual(new Set(parseRange(rangeText(range)).map(String)), new Set(range.map(String)))
  }
})
