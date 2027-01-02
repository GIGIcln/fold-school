import test from 'node:test'
import assert from 'node:assert/strict'
import { finish, playPrize, pushPrize, worth } from '../src/coach/prize.ts'
import { parseCards } from '../src/engine/cards.ts'
import { createRng } from '../src/engine/rng.ts'
import { viewFor } from '../src/engine/view.ts'
import { allCombos, type Combo } from '../src/math/equity.ts'
import { icm } from '../src/math/icm.ts'
import { parseRange } from '../src/strategy/ranges.ts'
import { PRIZES } from '../src/table/tournament.ts'
import { play, setup } from './helpers.ts'

const close = (a: number, b: number, within: number, label = '') => assert.ok(Math.abs(a - b) <= within, `${label} ${a} invece di ${b}`)
const hand = (text: string) => parseCards(text) as Combo

test('le fiches a fine mano: piatti, side pot, eccedenze e ante tornano sempre', () => {
  // Ante 100 dal big blind (posto 2). All-in di 300, 1000 e 2000; io al posto 0 ne metto 1500 e sono all-in.
  const seats = [[1500, 0, 0], [0, 300, 0], [0, 1000, 100], [0, 2000, 0]].map(([stack, total, ante]) => ({ stack, total, ante }))
  const paid = [1500, 300, 1000, 2000]
  const total = 1500 + 300 + 1100 + 2000
  // Vince il corto, poi il big blind, poi io, poi l'ultimo.
  assert.deepEqual(finish(seats, paid, [2, 4, 3, 1]), [1000, 1300, 2100, 500])
  assert.deepEqual(finish(seats, paid, [1, 1, 1, 1]).reduce((a, b) => a + b), total)
  assert.deepEqual(finish(seats, paid, [null, 4, 3, 1]), [0, 1300, 2100, 1500], 'chi folda lascia quello che ha messo')
  const rng = createRng('fiches')
  for (let i = 0; i < 300; i++) {
    const ranks = seats.map((_, seat) => (seat && rng.next() < 0.3 ? null : rng.int(3)))
    close(finish(seats, paid, ranks).reduce((a, b) => a + b), total, 1e-9)
  }
})

test('quanto valgono le fiches: l’ICM a chi resta, il piazzamento a chi esce', () => {
  close(worth([1000, 1000, 1000, 1000], [800, 1200, 1000, 1000], PRIZES, 0), icm([800, 1200, 1000, 1000], PRIZES)[0], 1e-12)
  // Escono in due: chi aveva di più arriva più in alto (TDA 22), a parità si divide. `icm` da solo dividerebbe sempre.
  assert.equal(worth([600, 400, 1000], [0, 0, 2000], PRIZES, 0), 30)
  assert.equal(worth([400, 600, 1000], [0, 0, 2000], PRIZES, 0), 20)
  assert.equal(worth([500, 500, 1000], [0, 0, 2000], PRIZES, 0), 25)
  assert.equal(worth([500, 1000], [1500, 0], PRIZES, 0), 50)
})

/** Quattro giocatori con 1000 fiches, bui 50/100, ante 100: lo small blind va all-in, io sono il big blind. */
const bubble = (mine: string) => viewFor(play(setup({ stacks: [1000, 1000, 1000, 1000], ante: 100, holes: ['', '', mine] }), 'f f r1000'), 2)

test('sulla bolla il prezzo in premi, rifatto a mano', () => {
  // Foldo: 800. Vinco: 900 + 900 + 100 = 1900. Perdo: fuori al quarto posto, senza premio.
  const ev = playPrize({ view: bubble('Kh 9c'), rivals: [{ seat: 1, range: parseRange('AA, KK') }], call: 800, prizes: PRIZES, odds: { win: 0.5, tie: 0.1 } })
  close(ev.fold, 21.587, 0.001)
  close(ev.win, 37.168, 0.001)
  assert.equal(ev.lose, 0)
  close(ev.required, 0.5808, 0.0001)
  // Se divido: 950 a me, e chi ha rilanciato resta con 1050.
  close(ev.play, 0.5 * 37.168 + 0.1 * icm([1000, 1050, 950, 1000], PRIZES)[2], 0.001)
})

test('con un premio solo i premi sono le fiches: stesso prezzo e stesso guadagno', () => {
  const view = bubble('Kh 9c')
  const ev = playPrize({ view, rivals: [{ seat: 1, range: allCombos([]) }], call: 800, prizes: [100], odds: { win: 0.6, tie: 0 } })
  close(ev.required, 800 / 1900, 1e-9)
  close(ev.play - ev.fold, ((0.6 * 1900 - 800) / 4000) * 100, 1e-9)
})

test('con due avversari gli esiti si contano insieme, e chi folda vale quanto succede agli altri', () => {
  // Il primo ha 500 fiches, il secondo 1000, tutti e due all-in; io ne ho 1000 e non ho messo niente.
  const state = play(setup({ stacks: [500, 1000, 1000, 1000], ante: 100, button: 1, holes: ['', '', '', '2c 7d'] }), 'r500 r1000')
  const mine = viewFor(state, 2)
  const spot = { view: mine, call: 950, prizes: PRIZES, rng: createRng('due') }
  const lost = playPrize({ ...spot, hole: hand('2c 7d'), rivals: [{ seat: 0, range: parseRange('AA') }, { seat: 1, range: parseRange('KK') }] })
  const ahead = playPrize({ ...spot, hole: hand('Ah Ad'), rivals: [{ seat: 0, range: parseRange('QQ') }, { seat: 1, range: parseRange('KK') }] })
  assert.ok(lost.play < lost.fold && ahead.play > ahead.fold, JSON.stringify({ lost, ahead }))
  // Se foldo e vincono gli assi del corto, restano in tre o in quattro: il mio premio sta tra i due casi.
  assert.ok(lost.fold > 20 && lost.fold < 35 && lost.error > 0 && lost.error < 1)
})

test('a carte scoperte gli esiti con più avversari sono esatti, anche se foldo', () => {
  const view = { ...viewFor(play(setup({ stacks: [500, 1000, 1000, 1000], ante: 100, button: 1, holes: ['', '', '', '2c 7d'] }), 'r500 r1000'), 2), board: parseCards('Kh 8d 3c 5s 2h') }
  const rivals = [{ seat: 0, range: [hand('As Ah')] }, { seat: 1, range: [hand('Qs Qd')] }]
  const ev = playPrize({ view, rivals, call: 900, prizes: PRIZES, hole: hand('Ks Kd'), rng: createRng('scoperte') })
  const [before, total] = [view.seats.map(({ stack, total: put }) => stack + put), view.seats.map((s) => s.total)]
  // Se foldo il corto vince il main pot, l'altro il side pot. Se chiamo vinco tutto: escono in due.
  close(ev.fold, worth(before, finish(view.seats, total, [1, 0, null, null]), PRIZES, 2), 1e-9)
  close(ev.play, worth(before, finish(view.seats, total.map((put, seat) => put + (seat === 2 ? 900 : 0)), [1, 0, 2, null]), PRIZES, 2), 1e-9)
  assert.ok(ev.error < 1e-6 && ev.play > ev.fold)
})

test('chi chiama il mio all-in rischia solo le sue fiches, e chi è all-in per il buio resta dentro', () => {
  const push = (stacks: number[], hole: string, board: string, ranges: Combo[][]) => {
    const view = { ...viewFor(play(setup({ stacks, ante: 100, holes: [hole] }), ''), 0), board: parseCards(board) }
    return { view, ...pushPrize({ view, hole: hand(hole), to: 1000, callers: [1, 2].map((seat, i) => ({ seat, range: ranges[i] })), prizes: PRIZES, rng: createRng('corti') }) }
  }
  // Chiamano tutti e due, e vinco sempre: resto solo, e il premio è quello del primo.
  const all = allCombos([])
  close(push([1000, 300, 1000], 'As Ks', 'Qs Js Ts 2d 3c', [all, all]).play, 50, 1e-9)
  // Se chiama solo il corto, prendo le sue 300 fiches e non di più.
  const short = push([1000, 300, 1000], 'As Ks', 'Qs Js Ts 2d 3c', [all, []])
  close(short.play, worth([1000, 300, 900], finish(short.view.seats, [1000, 300, 100], [1, 0, null]), PRIZES, 0), 1e-9)
  // Il big blind ha solo le fiches del buio: anche se nessuno chiama, qui il piatto si divide.
  const forced = push([1000, 1000, 100], '2c 3d', 'Kc Kd Kh Ks Ac', [[], []])
  const split = finish(forced.view.seats, [1000, 50, 100], [1, null, 1])
  assert.ok(split[2] > 0)
  close(forced.play, worth([1000, 1000, 100], split, PRIZES, 0), 1e-9)
})

test('l’all-in di chi entra per primo: se foldano tutti prendo i bui, se chiamano si gioca', () => {
  const view = viewFor(play(setup({ stacks: [1000, 1000, 1000], ante: 100, holes: ['As Ah'] }), ''), 0)
  const all = (range: Combo[]) => pushPrize({ view, hole: hand('As Ah'), to: 1000, callers: [1, 2].map((seat) => ({ seat, range })), prizes: PRIZES, rng: createRng('push') })
  const steal = all([])
  close(steal.play, icm([1250, 950, 800], PRIZES)[0], 1e-9)
  close(steal.fold, icm([1000, 950, 1050], PRIZES)[0], 1e-9)
  assert.ok(steal.error < 1e-9)
  const called = all(allCombos([]))
  assert.ok(called.play > steal.play, 'con gli assi conviene farsi chiamare')
})
