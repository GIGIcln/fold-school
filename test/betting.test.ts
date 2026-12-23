import test from 'node:test'
import assert from 'node:assert/strict'
import { applyAction, createHand, legalActions } from '../src/engine/hand.ts'
import { fullDeck } from '../src/engine/cards.ts'
import { shuffledDeck } from '../src/engine/rng.ts'
import { play, setup, stacksOf } from './helpers.ts'

const deep = (n: number) => new Array(n).fill(100_000)

test('bui e primo a parlare con tre o più giocatori', () => {
  const state = setup({ stacks: deep(4), button: 0 })
  assert.deepEqual(state.seats.map((s) => s.committed), [0, 50, 100, 0])
  assert.equal(state.toAct, 3)
  assert.equal(play(state, 'c c c k').toAct, 1)
})

test('heads-up: il bottone è small blind, parla primo preflop e ultimo dopo', () => {
  const state = setup({ stacks: deep(2), button: 1 })
  assert.deepEqual(state.seats.map((s) => s.committed), [100, 50])
  assert.equal(state.toAct, 1)
  const flop = play(state, 'c k')
  assert.equal(flop.street, 'flop')
  assert.equal(flop.toAct, 0)
})

test("heads-up: l'ultima carta va al bottone", () => {
  const deck = shuffledDeck('hu')
  const state = createHand({ players: [{ id: 'a', stack: 500 }, { id: 'b', stack: 500 }], button: 0, smallBlind: 1, bigBlind: 2, deck })
  assert.deepEqual(state.seats[1].hole, [deck[0], deck[2]])
  assert.deepEqual(state.seats[0].hole, [deck[1], deck[3]])
})

test('una carta viene bruciata prima di flop, turn e river', () => {
  const deck = shuffledDeck('burn')
  let state = createHand({ players: [{ id: 'a', stack: 500 }, { id: 'b', stack: 500 }], button: 0, smallBlind: 1, bigBlind: 2, deck })
  state = play(state, 'c k k k k k')
  assert.deepEqual(state.board, [deck[5], deck[6], deck[7], deck[9], deck[11]])
})

test('il big blind può rilanciare anche se tutti hanno solo chiamato', () => {
  const state = play(setup({ stacks: deep(3), button: 0 }), 'c c')
  assert.equal(state.toAct, 2)
  const legal = legalActions(state)
  assert.equal(legal.canCheck, true)
  assert.deepEqual(legal.raise, { type: 'raise', min: 200, max: 100_000 })
})

test('non si può fare check davanti a una puntata, né call senza', () => {
  const state = setup({ stacks: deep(3) })
  assert.throws(() => applyAction(state, { type: 'check' }))
  assert.throws(() => applyAction(play(state, 'c c'), { type: 'call' }))
})

test('puntata minima postflop: un big blind', () => {
  const flop = play(setup({ stacks: deep(2) }), 'c k')
  assert.equal(legalActions(flop).raise!.min, 100)
  assert.throws(() => play(flop, 'b99'))
  assert.doesNotThrow(() => play(flop, 'b100'))
})

test('importi non interi o oltre lo stack sono rifiutati', () => {
  const flop = play(setup({ stacks: deep(2) }), 'c k')
  for (const to of [150.5, NaN, 1_000_000]) assert.throws(() => applyAction(flop, { type: 'bet', to }))
})

test('applyAction non modifica lo stato di partenza', () => {
  const state = setup({ stacks: deep(3) })
  const before = structuredClone(state)
  play(state, 'r300 c c b500')
  assert.deepEqual(state, before)
})

// Esempi numerici dell'Illustration Addendum TDA 2019 (regole 43 e 47, oggi 45 e 49).

test('TDA 43 es. 1: il rilancio minimo è l’ultimo incremento, non la puntata totale', () => {
  const flop = play(setup({ stacks: deep(4), blinds: [100, 200] }), 'c c c k')
  assert.equal(legalActions(play(flop, 'b600 r1600 r3600')).raise!.min, 5600)
})

test('TDA 43 es. 2: dopo un all-in corto il minimo resta il big blind intero', () => {
  const state = setup({ stacks: [10_000, 10_000, 10_000, 150], button: 0 })
  assert.equal(legalActions(play(state, 'r150')).raise!.min, 250)
})

test('TDA 43 es. 4: serie di rilanci', () => {
  const state = setup({ stacks: deep(6), blinds: [25, 50] })
  assert.equal(legalActions(play(state, 'r125 r200 r500')).raise!.min, 800)
  assert.equal(legalActions(play(state, 'r500 c c')).raise!.min, 950)
})

test('TDA 47 es. 1: più all-in corti riaprono solo a chi fronteggia un rilancio pieno', () => {
  // Posti dopo il flop, a partire da sinistra del bottone: A, B, C, D, E.
  const preflop = setup({ stacks: [10_000, 10_000, 225, 10_000, 300], button: 0 })
  const flop = play(preflop, 'c c c c k')
  assert.equal(flop.toAct, 1)
  const backToA = play(flop, 'b100 r125 c r200 c')
  assert.equal(backToA.toAct, 1)
  assert.deepEqual(legalActions(backToA).raise, { type: 'raise', min: 300, max: 9900 })

  const cAfterCall = play(backToA, 'c')
  assert.equal(cAfterCall.toAct, 3)
  assert.equal(legalActions(cAfterCall).callAmount, 75)
  assert.equal(legalActions(cAfterCall).raise, null)
  assert.throws(() => play(cAfterCall, 'r600'))

  const c = play(backToA, 'r300')
  assert.equal(c.toAct, 3)
  assert.equal(legalActions(c).callAmount, 175)
  assert.ok(legalActions(c).raise)
})

test('TDA 47 es. 2: con più all-in corti il minimo resta l’ultima puntata piena', () => {
  const preflop = setup({ stacks: [10_000, 10_000, 600, 750, 900, 10_000], button: 0 })
  const flop = play(preflop, 'c c c c c k')
  const f = play(flop, 'b300 r500 r650 r800 c')
  assert.equal(f.toAct, 0)
  assert.equal(legalActions(f).raise!.min, 1100)
})

test('TDA 47 es. 3: il big blind può rilanciare, il limper solo se il big blind rilancia', () => {
  const state = setup({ stacks: [7500, 50_000, 50_000, 50_000, 50_000], blinds: [2000, 4000], button: 0 })
  const bb = play(state, 'c f r7500 f')
  assert.equal(bb.toAct, 2)
  assert.equal(legalActions(bb).raise!.min, 11_500)
  assert.equal(legalActions(play(bb, 'c')).raise, null)
  assert.ok(legalActions(play(bb, 'r11500')).raise)
})

test('con uno stack sotto il rilancio minimo si può solo andare all-in', () => {
  const state = setup({ stacks: [10_000, 10_000, 10_000, 150], button: 0 })
  assert.deepEqual(legalActions(state).raise, { type: 'raise', min: 150, max: 150 })
})

test('non si rilancia se tutti gli avversari sono all-in', () => {
  const state = play(setup({ stacks: [1000, 5000], button: 0 }), 'r1000')
  assert.equal(legalActions(state).raise, null)
  assert.equal(legalActions(state).callAmount, 900)
})

test('chi può solo chiamare con meno fiches va all-in', () => {
  const state = play(setup({ stacks: [5000, 1000], button: 0 }), 'r3000')
  assert.equal(legalActions(state).callAmount, 900)
  assert.equal(play(state, 'c').seats[1].allIn, true)
})

test('big blind all-in per meno: gli altri chiamano comunque il big blind intero', () => {
  const state = setup({ stacks: [1000, 1000, 30], button: 0 })
  assert.equal(legalActions(state).callAmount, 100)
  assert.equal(legalActions(state).raise!.min, 200)
})

test('all-in obbligato sul big blind: chi ha già coperto non deve agire', () => {
  const state = setup({ stacks: [1000, 40], button: 0 })
  assert.equal(state.street, 'finished')
  assert.equal(state.board.length, 5)
  assert.equal(stacksOf(state).reduce((a, b) => a + b), 1040)
})

test('se tutti foldano, il piatto va all’ultimo rimasto senza mostrare', () => {
  const state = play(setup({ stacks: [1000, 1000, 1000], button: 0 }), 'r300 f f')
  assert.equal(state.street, 'finished')
  assert.deepEqual(stacksOf(state), [1150, 950, 900])
  assert.deepEqual(state.result!.shown, [])
  assert.deepEqual(state.result!.refund, { seat: 0, amount: 200 })
  assert.throws(() => legalActions(state))
})

test('dopo un check, un all-in sotto la puntata minima non riapre i rilanci', () => {
  // TDA 49-A: chi ha già agito e non fronteggia una puntata piena può solo chiamare o foldare.
  const flop = play(setup({ stacks: [10_000, 10_000, 160], button: 0 }), 'c c k')
  const facing = play(flop, 'k b60 f')
  assert.equal(facing.toAct, 1)
  assert.equal(legalActions(facing).callAmount, 60)
  assert.equal(legalActions(facing).raise, null)
  // Chi non ha ancora agito invece può rilanciare, di almeno un big blind in più.
  assert.equal(legalActions(play(flop, 'k b60')).raise!.min, 160)
})

test('rifiuta un mazzo con carte doppie, mancanti o inesistenti', () => {
  const players = [{ id: 'a', stack: 100 }, { id: 'b', stack: 100 }]
  const start = (deck: number[]) => () => createHand({ players, button: 0, smallBlind: 1, bigBlind: 2, deck })
  assert.throws(start([0, ...fullDeck()]))
  assert.throws(start(fullDeck().slice(1)))
  assert.throws(start(fullDeck().map((card) => card + 1)))
  assert.doesNotThrow(start(fullDeck()))
})

// Esempio del forum TDA, bui 400/800: https://www.pokertda.com/forum/index.php?msg=9072
test('big blind all-in per 300 con bui 400/800: si chiamano 800 e si rilancia almeno a 1600', () => {
  const state = setup({ stacks: [10_000, 10_000, 300], blinds: [400, 800], button: 0 })
  assert.equal(legalActions(state).callAmount, 800)
  assert.equal(legalActions(state).raise!.min, 1600)
})

test('all-in da 300 dopo il flop con big blind 800: si chiama 300 o si rilancia almeno a 1100', () => {
  const flop = play(setup({ stacks: [10_000, 1100, 10_000], blinds: [400, 800], button: 0 }), 'c c k')
  const facing = play(flop, 'b300')
  assert.equal(legalActions(facing).callAmount, 300)
  assert.equal(legalActions(facing).raise!.min, 1100)
})

test('a ogni street la puntata minima torna a un big blind', () => {
  const flop = play(setup({ stacks: deep(2) }), 'r1000 c')
  assert.equal(legalActions(flop).raise!.min, 100)
  assert.equal(legalActions(play(flop, 'b100')).raise!.min, 200)
})
