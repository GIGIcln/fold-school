import test from 'node:test'
import assert from 'node:assert/strict'
import { simpleBot } from '../src/bots/simple.ts'
import { applyAction, createHand } from '../src/engine/hand.ts'
import { createRng, shuffledDeck } from '../src/engine/rng.ts'
import { viewFor } from '../src/engine/view.ts'
import { play, setup } from './helpers.ts'

test('gioca 200 mani intere facendo solo azioni valide', () => {
  const rng = createRng('bot')
  for (let i = 0; i < 200; i++) {
    const n = 2 + (i % 8)
    const players = Array.from({ length: n }, (_, p) => ({ id: `P${p}`, stack: 20 + rng.int(200) }))
    let state = createHand({ players, button: i % n, smallBlind: 1, bigBlind: 2, deck: shuffledDeck(`b${i}`) })
    while (state.toAct !== null) state = applyAction(state, simpleBot(viewFor(state, state.toAct), rng))
    assert.equal(state.street, 'finished')
  }
})

test('non folda mai quando può fare check', () => {
  const state = play(setup({ stacks: [5000, 5000], holes: ['Ks Qs', '7d 2c'], board: 'Ah Kh Qh Jc 4s' }), 'c k')
  for (let i = 0; i < 50; i++) assert.notEqual(simpleBot(viewFor(state, 1), createRng(`${i}`)).type, 'fold')
})

test('con niente in mano folda davanti a un all-in, con la mano migliore no', () => {
  const shove = (hole: string) => viewFor(play(setup({ stacks: [5000, 5000], holes: ['Kd Kc', hole] }), 'r5000'), 1)
  assert.equal(simpleBot(shove('7h 2c'), createRng('x')).type, 'fold')
  assert.equal(simpleBot(shove('Ah Ac'), createRng('x')).type, 'call')
})
