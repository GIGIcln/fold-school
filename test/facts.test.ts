import test from 'node:test'
import assert from 'node:assert/strict'
import { applyAction } from '../src/engine/hand.ts'
import { viewFor } from '../src/engine/view.ts'
import { betSizes, inBigBlinds, moveFacts, positionName } from '../src/table/facts.ts'
import { play, setup } from './helpers.ts'

const names = (n: number, button = 0) => Array.from({ length: n }, (_, seat) => positionName(seat, button, n))

test('nomi delle posizioni', () => {
  assert.deepEqual(names(2), ['BTN/SB', 'BB'])
  assert.deepEqual(names(3), ['BTN', 'SB', 'BB'])
  assert.deepEqual(names(4), ['BTN', 'SB', 'BB', 'UTG'])
  assert.deepEqual(names(6), ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'])
  assert.deepEqual(names(9), ['BTN', 'SB', 'BB', 'UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO'])
  assert.deepEqual(names(6, 4), ['BB', 'UTG', 'HJ', 'CO', 'BTN', 'SB'])
})

test('UTG è sempre chi parla per primo preflop, da 4 posti in su', () => {
  for (let n = 4; n <= 9; n++) {
    for (let button = 0; button < n; button++) {
      const state = setup({ stacks: new Array(n).fill(1000), button })
      assert.equal(positionName(state.toAct!, button, n), 'UTG')
    }
  }
})

test('puntate rapide: preflop il piatto si calcola dopo aver chiamato', () => {
  const view = viewFor(setup({ stacks: [20000, 20000, 20000], blinds: [100, 200], button: 0 }), 0)
  // Piatto 300, call 200: rilancio di piatto = 200 + (300 + 200).
  assert.deepEqual(betSizes(view), [
    { label: 'Minimo', to: 400 }, { label: '½ piatto', to: 450 }, { label: 'Piatto', to: 700 }, { label: 'All-in', to: 20000 },
  ])
})

test('puntate rapide: niente importi illegali o doppi', () => {
  const short = viewFor(play(setup({ stacks: [450, 1000], button: 1 }), 'r300'), 0)
  assert.deepEqual(betSizes(short), [{ label: 'All-in', to: 450 }])
  const closed = viewFor(play(setup({ stacks: [1000, 300], button: 1 }), 'r300'), 0)
  assert.deepEqual(betSizes(closed), [])
  const tiny = play(setup({ stacks: [1000, 1000], button: 1 }), 'c k')
  const view = viewFor(tiny, 0)
  assert.deepEqual(betSizes(view).map((s) => s.label), ['Minimo', 'Piatto', 'All-in'])
  for (const { to } of betSizes(view)) assert.doesNotThrow(() => applyAction(tiny, { type: 'bet', to }))
})

test('nei tornei le puntate rapide sono multipli di 25, e restano legali', () => {
  // Uno stack dispari, come dopo un piatto diviso.
  const spot = play(setup({ stacks: [10_000, 9_987, 10_000], blinds: [75, 150], button: 0 }), 'r413')
  const sizes = betSizes(viewFor(spot, 1), 25)
  assert.deepEqual(sizes.map(({ to }) => to % 25), [0, 0, 0, 9_987 % 25])
  for (const { to } of sizes) assert.doesNotThrow(() => applyAction(spot, { type: 'raise', to }))
})

test('gli stack in big blind: il mezzo si scrive solo quando sono pochi', () => {
  assert.deepEqual([inBigBlinds(10_000, 100), inBigBlinds(7_250, 300), inBigBlinds(1_500, 200), inBigBlinds(2_000, 1_000)], ['100', '24', '7,5', '2'])
})

const facts = (state: ReturnType<typeof setup>) => moveFacts(viewFor(state, 0))

test('senza puntate: check e bet, e il fold non serve', () => {
  const state = play(setup({ stacks: [1000, 1000], button: 1 }), 'c k')
  assert.deepEqual(facts(state), [
    'Check: passi la parola senza mettere fiches.',
    'Bet: punti da 100 a 900.',
  ])
})

test('davanti a una puntata dice quanto si aggiunge e quanto si perde', () => {
  const state = play(setup({ stacks: [1000, 1000], button: 1 }), 'r300')
  assert.deepEqual(facts(state), [
    'Fold: lasci la mano. Le 100 fiches che hai già messo restano nel piatto.',
    'Call: aggiungi 200.',
    'Raise: porti la tua puntata a un totale tra 500 e 1.000.',
  ])
})

test('se non ho messo niente, foldare non costa', () => {
  assert.equal(facts(setup({ stacks: [1000, 1000, 1000, 1000], button: 1 }))[0], 'Fold: lasci la mano. Non hai messo fiches, quindi non perdi niente.')
})

test('call all-in per meno: spiega cosa è in palio', () => {
  const state = play(setup({ stacks: [150, 1000], button: 1 }), 'r600')
  assert.deepEqual(facts(state).slice(1), [
    'Call: aggiungi 50 e sei all-in. In palio per te ci sono 250 fiches su 700, oltre a quelle che aggiungi.',
    'Raise non possibile: le tue fiches non superano la puntata da chiamare.',
  ])
})

test('spiega perché non si può rilanciare', () => {
  const others = play(setup({ stacks: [1000, 300], button: 1 }), 'r300')
  assert.equal(facts(others).at(-1), 'Raise non possibile: nessun altro ha fiches per rispondere.')
  // Rilancio a 300, poi all-in a 400: 100 in più sono meno di un rilancio pieno (200).
  const incomplete = play(setup({ stacks: [2000, 400, 2000], button: 0 }), 'r300 r400 c')
  assert.equal(facts(incomplete).at(-1),
    'Raise non possibile: hai già parlato e l’ultimo all-in era più piccolo di un rilancio pieno. Puoi solo chiamare o foldare.')
})

test('un call non coperto dice cosa torna indietro', () => {
  assert.deepEqual(facts(setup({ stacks: [1000, 50, 30], button: 0, blinds: [50, 100] })).slice(1), [
    'Call: aggiungi 100. Rischi solo 50, il resto ti torna indietro.',
    'Raise non possibile: nessun altro ha fiches per rispondere.',
  ])
})

test('una fiche sola è al singolare', () => {
  const state = setup({ stacks: [200, 200], button: 0, blinds: [1, 2] })
  assert.equal(facts(state)[0], 'Fold: lasci la mano. La fiche che hai già messo resta nel piatto.')
})
