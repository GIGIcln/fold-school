import test from 'node:test'
import assert from 'node:assert/strict'
import { PROFILE_IDS, profileBot } from '../src/bots/profiles.ts'
import { advise } from '../src/coach/advise.ts'
import { bigBlindSeat } from '../src/engine/blinds.ts'
import { createRng } from '../src/engine/rng.ts'
import { viewFor } from '../src/engine/view.ts'
import { openRange } from '../src/strategy/ranges.ts'
import { positionName } from '../src/table/facts.ts'
import { play, setup } from './helpers.ts'

const deep = (n: number) => new Array(n).fill(20_000)

test('il big blind sta dove lo mette il motore, con e senza small blind', () => {
  for (let n = 2; n <= 9; n++) {
    for (let button = 0; button < n; button++) {
      for (const deadSmall of n > 2 ? [undefined, true as const] : [undefined]) {
        const state = setup({ stacks: deep(n), button, deadSmall })
        const paid = state.log.find((e) => e.type === 'blind' && e.blind === 'big')
        assert.equal(bigBlindSeat({ button, seats: state.seats, deadSmall }), paid?.type === 'blind' && paid.seat)
      }
    }
  }
})

test('senza small blind i posti tengono il nome che avrebbero se ci fosse', () => {
  const names = (n: number) => Array.from({ length: n }, (_, seat) => positionName(seat, 0, n, true))
  assert.deepEqual(names(3), ['BTN', 'BB', 'UTG'])
  assert.deepEqual(names(4), ['BTN', 'BB', 'UTG', 'CO'])
  assert.deepEqual(names(8), ['BTN', 'BB', 'UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO'])
})

test('senza small blind ogni posto apre con la sua tabella, e il big blind non apre', () => {
  // In quattro senza small blind: gli stessi nomi di un tavolo da cinque.
  for (const [seat, same] of [[0, 0], [2, 3], [3, 4]]) assert.equal(openRange(seat, 0, 4, true)!.text, openRange(same, 0, 5)!.text, `posto ${seat}`)
  assert.equal(openRange(1, 0, 4, true), null)
  for (let n = 3; n <= 8; n++) for (let seat = 0; seat < n; seat++) assert.equal(openRange(seat, 0, n, true) === null, seat === 1, `${seat} su ${n}`)
})

test('senza small blind il coach riconosce la difesa del big blind contro il bottone', () => {
  // Io al posto 0, bottone al 3: con quattro giocatori sono il big blind.
  const state = play(setup({ stacks: deep(4), button: 3, ante: 100, deadSmall: true, holes: ['9s 8s'] }), 'f f r300')
  const { topic, why, assumptions } = advise(viewFor(state, 0), [null, null, null, null])
  assert.equal(topic, 'difesa-bb')
  assert.match(why[0], /big blind si difende dal bottone/)
  assert.match(assumptions[0].text, /vale la tabella del suo posto/)
})

test('senza small blind i bot giocano solo mosse legali da ogni posto', () => {
  const rng = createRng('senza small')
  for (let i = 0; i < 60; i++) {
    const n = 3 + (i % 6)
    let state = setup({ stacks: deep(n), button: i % n, ante: 100, deadSmall: true })
    while (state.toAct !== null) {
      const action = profileBot(viewFor(state, state.toAct), PROFILE_IDS[state.toAct % 4], rng)
      state = play(state, action.type === 'fold' ? 'f' : action.type === 'check' ? 'k' : action.type === 'call' ? 'c' : `${action.type[0]}${'to' in action ? action.to : ''}`)
    }
  }
})
