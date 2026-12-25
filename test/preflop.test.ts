import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCards } from '../src/engine/cards.ts'
import { createRng } from '../src/engine/rng.ts'
import { equity, type Combo } from '../src/math/equity.ts'
import { PREFLOP } from '../src/course/preflop.ts'
import { solution, type Exercise, type GridView } from '../src/course/exercises.ts'
import { BB_VS_BUTTON, handName, openRange } from '../src/strategy/ranges.ts'

const exercises: Exercise[] = [...PREFLOP.steps.map((s) => s.exercise), ...PREFLOP.quiz]

/** Risposte trovate a mano, leggendo le tabelle e rifacendo i conti. */
const BY_HAND: Record<string, string> = {
  'pref-es-griglia': '34 combinazioni', // 18 + 4 + 12
  'pref-es-posizione': 'UTG, HJ, CO, BTN',
  'pref-es-tabelle': 'Da HJ, CO e BTN',
  'pref-es-limp': 'Raise a 6',
  'pref-es-quanto': '8 fiches', // 6 + 2
  'pref-es-risposta': 'Fold',
  'pref-es-3bet': '18 fiches', // 3 × 6
  'pref-es-bui': '31%', // 4 / 13
  'pref-es-limiti': 'Fold',
  'pref-q-notazione': 'KTs, KJs e KQs',
  'pref-q-combo-tt': '38 combinazioni', // 5 × 6 + 2 × 4
  'pref-q-casella': '72o',
  'pref-q-a9-utg': 'Fold',
  'pref-q-55-hj': 'Raise a 6',
  'pref-q-k4-btn': 'Raise a 6',
  'pref-q-j7-btn': 'Fold',
  'pref-q-k8-sb': 'Fold',
  'pref-q-posto': 'Carla',
  'pref-q-nove': 'Quella di UTG',
  'pref-q-due-limp': '10 fiches', // 6 + 2 × 2
  'pref-q-importo': 'L’importo racconta agli altri che mano hai',
  'pref-q-gratis': 'Check',
  'pref-q-qj-utg': 'Fold',
  'pref-q-3bet-bui': '20 fiches', // 4 × 5
  'pref-q-blocker': '12 combinazioni', // 3 assi × 4 re
  'pref-q-q8': 'Contro il bottone, non contro UTG',
  'pref-q-prezzo': '22%', // 2 / 9
  'pref-q-set': 'No: quando arriva il set c’è troppo poco da vincere', // servono 5 × 88,2 / 11,8 − 8 = 29,5
}

test('ogni risposta torna con il conto fatto a mano', () => {
  assert.deepEqual(Object.fromEntries(exercises.map((e) => [e.id, solution(e)])), BY_HAND)
})

const grids: GridView[] = PREFLOP.steps.flatMap((s) => s.body.flatMap((b) => ('grids' in b ? b.grids : [])))
const bodies = Object.fromEntries(PREFLOP.steps.map((s) => [s.id, s.body.map((b) =>
  'p' in b ? b.p : 'list' in b ? b.list.join('\n') : 'steps' in b ? b.steps.join('\n') : 'grids' in b ? b.grids.map((g) => g.caption).join('\n') : 'caption' in b ? b.caption ?? '' : '').join('\n')]))

/** I numeri scritti nelle spiegazioni, anche questi calcolati a mano. */
const IN_THE_TEXT: Record<string, string[]> = {
  'pref-griglia': ['sono 169', '218 combinazioni, il 16,4%'],
  'pref-posizione': ['il 2,6% delle volte: 34 combinazioni su 1.326', 'circa il 19%', 'circa il 5%'],
  'pref-tabelle': [
    '218 combinazioni, il 16,4%', '288 combinazioni, il 21,7%', '378 combinazioni, il 28,5%', '558 combinazioni, il 42,1%', '426 combinazioni, il 32,1%', '136 combinazioni, il 10,3%',
    'da 4-4 in su da UTG, da 3-3 da HJ, tutte dal cutoff', 'da A-10 in su da UTG, da A-9 da HJ, da A-8 dal cutoff, tutti dal bottone',
  ],
  'pref-quanto': ['3 × 2 = 6', '2 × 2 = 4', '6 + 4 = 10'],
  'pref-risposta': ['l’11,8%', 'una su 8,5'], // 1 − (48 × 47 × 46) / (50 × 49 × 48)
  'pref-3bet': ['34 combinazioni', 'A-A scende da 6 a 3', 'A-K da 16 a 12'],
  'pref-bui': ['In tutto 8', '3 / 11 = 27%', '666 combinazioni, il 50,2%', 'a 8 il prezzo sale al 35%'], // 6 / 17
  'pref-limiti': ['foldi l’84%'],
  'pref-es-bui': ['4 / 13 = 30,8%'],
  'pref-q-set': ['almeno altre 30'],
}

test('i numeri nelle spiegazioni tornano con i conti fatti a mano', () => {
  for (const [id, wanted] of Object.entries(IN_THE_TEXT)) {
    const text = bodies[id] ?? exercises.find((e) => e.id === id)!.why
    for (const piece of wanted) assert.ok(text.includes(piece), `${id}: manca "${piece}"`)
  }
  const texts = [...Object.values(bodies), ...exercises.map((e) => `${e.prompt} ${e.why}`)]
  assert.ok(!texts.some((text) => /undefined|NaN|\d\.\d{1,2}(?!\d)|\d\.\d{4}/.test(text)))
})

test('ogni tabella dice che è una baseline e da dove viene il confronto', () => {
  assert.equal(grids.length, 8)
  for (const { label, caption } of grids) assert.match(caption, /Baseline\]\] semplificata.*100 big blind.*PokerSkill \(22\/12\/2026\)/, label)
})

test('le griglie mostrano le stesse tabelle che usa il codice', () => {
  const shown = Object.fromEntries(grids.map((g) => [g.label, g.range]))
  // Bottone al posto 0: SB 1, UTG 3, HJ 4, CO 5.
  for (const [label, seat] of Object.entries({ UTG: 3, HJ: 4, CO: 5, BTN: 0, SB: 1 })) assert.equal(shown[label], openRange(seat, 0, 6)!.text)
  assert.equal(shown['UTG in nove'], openRange(3, 0, 9)!.text)
  assert.equal(shown['BB contro BTN'], BB_VS_BUTTON)
})

test('la carta mostrata è la mano di cui parla la domanda', () => {
  const hands: Record<string, string> = {
    'pref-es-limp': 'QJs', 'pref-es-risposta': 'KJo', 'pref-es-3bet': 'QQ', 'pref-es-limiti': 'J9o', 'pref-q-a9-utg': 'A9o', 'pref-q-55-hj': '55',
    'pref-q-k4-btn': 'K4s', 'pref-q-j7-btn': 'J7o', 'pref-q-k8-sb': 'K8o', 'pref-q-gratis': '72o', 'pref-q-qj-utg': 'QJo',
  }
  for (const [id, hand] of Object.entries(hands)) {
    const { scene } = exercises.find((e) => e.id === id)!
    assert.ok(scene && 'view' in scene, id)
    assert.equal(handName(scene.view.seats[0].hole as Combo), hand, id)
  }
})

test('A-J contro bottone e UTG: le equity scritte reggono con un’altra simulazione', () => {
  const [, button, utg] = /circa del (\d+)% contro le mani.*ma del (\d+)% contro/.exec(bodies['pref-risposta'])!
  for (const [written, seat] of [[button, 0], [utg, 3]] as const) {
    const { equity: found } = equity({ hero: parseCards('As Jd') as Combo, opponents: [openRange(seat, 0, 6)!.range], board: [] }, { rng: createRng('controllo'), samples: 60_000 })
    assert.ok(Math.abs(found * 100 - Number(written)) < 1.5, `${written}% contro ${(found * 100).toFixed(1)}%`)
  }
})
