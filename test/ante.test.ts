import test from 'node:test'
import assert from 'node:assert/strict'
import { callHint, eventLine } from '../src/cli/testo.ts'
import { advise } from '../src/coach/advise.ts'
import { contrast, type Verdict } from '../src/coach/judge.ts'
import { createHand } from '../src/engine/hand.ts'
import { shuffledDeck } from '../src/engine/rng.ts'
import { viewFor } from '../src/engine/view.ts'
import { callTerms } from '../src/math/odds.ts'
import { moveFacts } from '../src/table/facts.ts'
import { play, setup, stacksOf } from './helpers.ts'

// Bui 50/100, ante 100. Con quattro giocatori: bottone 0, small blind 1, big blind 2, e 3 parla per primo.
const ANTE = { ante: 100 }
const four = { stacks: [1000, 1000, 1000, 1000], ...ANTE }

test('l’ante lo paga il big blind dopo il buio, e non conta come puntata', () => {
  const state = setup(four)
  assert.deepEqual(state.seats.map(({ stack, committed, total, ante }) => [stack, committed, total, ante]),
    [[1000, 0, 0, 0], [950, 50, 50, 0], [800, 100, 100, 100], [1000, 0, 0, 0]])
  assert.deepEqual(state.log.map((e) => [e.type, 'seat' in e && e.seat, 'amount' in e && e.amount]), [['blind', 1, 50], ['blind', 2, 100], ['ante', 2, 100]])
  const view = viewFor(state, 3)
  assert.deepEqual([view.pot, view.toAct, view.legal!.callAmount, view.legal!.raise!.min], [250, 3, 100, 200])
})

test('se foldano tutti, il big blind riprende il buio e vince l’ante con lo small blind', () => {
  const state = play(setup(four), 'f f f')
  assert.deepEqual(stacksOf(state), [1000, 950, 1050, 1000])
  assert.deepEqual(state.result!.refund, { seat: 2, amount: 50 })
  assert.deepEqual(state.result!.pots, [{ amount: 200, eligible: [2], winners: [{ seat: 2, amount: 200 }] }])
  assert.equal(viewFor(state, 0).pot, 200)
})

test('senza small blind nessuno lo paga, e il big blind è subito dopo il bottone', () => {
  const state = setup({ ...four, deadSmall: true })
  assert.deepEqual(state.seats.map((s) => [s.committed, s.ante]), [[0, 0], [100, 100], [0, 0], [0, 0]])
  assert.equal(state.toAct, 2)
  const flop = play(state, 'c c c k')
  assert.deepEqual([flop.street, flop.toAct, viewFor(flop, 0).pot], ['flop', 1, 500])
})

test('senza small blind, se foldano tutti resta solo l’ante, e torna al big blind', () => {
  const state = play(setup({ ...four, deadSmall: true }), 'f f f')
  assert.deepEqual(stacksOf(state), [1000, 1000, 1000, 1000])
  assert.deepEqual(state.result!.pots, [{ amount: 100, eligible: [1], winners: [{ seat: 1, amount: 100 }] }])
})

test('il big blind corto paga prima il buio, poi l’ante con quello che resta', () => {
  for (const [stack, blind, ante] of [[1, 1, 0], [100, 100, 0], [150, 100, 50], [200, 100, 100]]) {
    const seat = setup({ stacks: [1000, 1000, stack, 1000], ...ANTE }).seats[2]
    assert.deepEqual([seat.total, seat.ante, seat.stack, seat.allIn], [blind, ante, 0, true], `stack ${stack}`)
  }
  assert.ok(setup({ stacks: [1000, 1000, 100, 1000], ...ANTE }).log.every((e) => e.type !== 'ante'), 'un ante da zero non si annuncia')
})

const ACES_TO_SMALL = ['As Ad', 'Ks Kd', 'Qs Qd', '7s 2d']
const BOARD = '3c 4h 8d 9c Jh'

test('un big blind con una fiche sola può vincere una fiche a testa', () => {
  const state = play(setup({ stacks: [1000, 1000, 1, 1000], ...ANTE, holes: ['7s 2d', 'Ks Kd', 'As Ad', '6s 2h'], board: BOARD }), 'f f')
  assert.deepEqual(stacksOf(state), [1000, 999, 2, 1000])
})

test('con tre all-in diversi l’ante sta tutto nel piatto principale', () => {
  const state = play(setup({ stacks: [300, 600, 1000, 1000], ...ANTE, holes: ACES_TO_SMALL, board: BOARD }), 'r1000 c c c')
  assert.deepEqual(state.result!.refund, { seat: 3, amount: 100 })
  assert.deepEqual(state.result!.pots.map(({ amount, eligible, winners }) => [amount, eligible, winners[0].seat]),
    [[1300, [0, 1, 2, 3], 0], [900, [1, 2, 3], 1], [600, [2, 3], 2]])
  assert.deepEqual(stacksOf(state), [1300, 900, 600, 100])
})

test('chi è all-in con meno di un ante può vincerlo tutto', () => {
  // Il bottone chiama con 30, small blind fuori, big blind solo davanti: il resto del buio gli torna.
  const state = play(setup({ stacks: [30, 1000, 1000, 1000], ...ANTE, holes: ACES_TO_SMALL, board: BOARD }), 'f c f')
  assert.deepEqual(state.result!.pots.map(({ amount, winners }) => [amount, winners[0].seat]), [[190, 0], [40, 2]])
  assert.deepEqual(stacksOf(state), [190, 950, 890, 1000])
})

test('rifiuta ante e small blind assente senza senso', () => {
  const config = { players: [{ id: 'a', stack: 500 }, { id: 'b', stack: 500 }], button: 0, smallBlind: 1, bigBlind: 2, deck: shuffledDeck('x') }
  for (const ante of [-1, 1.5, Number.NaN, '2']) assert.throws(() => createHand({ ...config, ante } as never), /Ante/)
  assert.throws(() => createHand({ ...config, deadSmall: true }), /small blind/, 'in due lo paga sempre il bottone')
})

test('il prezzo di un call conta l’ante: 100 per 250 invece che per 150', () => {
  const view = viewFor(setup(four), 3)
  assert.deepEqual(callTerms(view.seats, 3, view.legal!.callAmount), { pot: 250, call: 100 })
  const plain = viewFor(setup({ stacks: four.stacks }), 3)
  assert.deepEqual(callTerms(plain.seats, 3, 100), { pot: 150, call: 100 })
  assert.match(callHint(view.seats, 3, 100), /equity minima 29%$/, '100 / 350, senza dire che una parte non è in palio')
  // Con 60 fiches: 50 dello small blind, 60 del big blind e l'ante intero.
  const short = viewFor(setup({ stacks: [1000, 1000, 1000, 60], ...ANTE }), 3)
  assert.deepEqual(callTerms(short.seats, 3, 60), { pot: 210, call: 60 })
})

test('il coach conta l’ante nel piatto, nel prezzo e nell’EV', () => {
  // In due: Ada va all-in da small blind, io ho 800 da aggiungere. In palio 900 suoi, 100 miei e 100 di ante.
  const state = play(setup({ stacks: [1000, 1000], button: 1, ...ANTE, holes: ['As Kd'] }), 'r1000')
  const { numbers: { pot, call, required, equity, callEv }, calc } = advise(viewFor(state, 0), [null, null])
  assert.deepEqual([pot, call, required], [1100, 800, 800 / 1900])
  assert.ok(Math.abs(callEv! - (equity * 1900 - 800)) < 1e-6)
  assert.equal(calc[0], 'In palio: 1.100 nel piatto + 800 tue = 1.900.')
})

test('chi ha pagato l’ante e divide il piatto ci ha rimesso, e il coach non dice che ha vinto', () => {
  // Piatto 200 più 100 di ante, diviso: ne tornano 150 a chi ne aveva messe 200.
  const state = play(setup({ stacks: [1000, 1000], button: 1, ...ANTE, holes: ['2s 3d', '2c 3h'], board: 'As Kd Qh Jc Ts' }), 'c k k k k k k k')
  assert.deepEqual(stacksOf(state), [950, 1050])
  const error: Verdict = { action: 0, topic: 'prezzo', grade: 'errore', cost: 1, best: ['fold'] }
  assert.equal(contrast([error], viewFor(state, 0)), null)
})

test('il tavolo racconta l’ante e lo conta tra le fiches già messe', () => {
  const state = play(setup({ ...four, names: ['Ada', 'Bruno', 'Tu', 'Carla'] }), 'r300 f f')
  const view = viewFor(state, 2)
  assert.deepEqual(view.log.slice(0, 3).map((event) => eventLine(event, view)), ['Bruno: small blind 50', 'Tu: big blind 100', 'Tu: ante 100'])
  assert.equal(moveFacts(view)[0], 'Fold: lasci la mano. Le 200 fiches che hai già messo restano nel piatto.')
})
