import test from 'node:test'
import assert from 'node:assert/strict'
import { FOLDS_TO_CBET, PROFILE_IDS, profileBot } from '../src/bots/profiles.ts'
import { applyAction, createHand, type Action } from '../src/engine/hand.ts'
import { createRng, shuffledDeck } from '../src/engine/rng.ts'
import { viewFor } from '../src/engine/view.ts'

test('quanto spesso ogni profilo folda alla c-bet: i numeri della lezione', () => {
  const opening: Action[] = [{ type: 'fold' }, { type: 'fold' }, { type: 'fold' }, { type: 'raise', to: 5 }, { type: 'fold' }]
  for (const profile of PROFILE_IDS) {
    const rng = createRng(`c-bet/${profile}`)
    let bets = 0
    let folds = 0
    for (let hand = 0; bets < 700; hand++) {
      let state = createHand({ players: Array.from({ length: 6 }, (_, i) => ({ id: `P${i}`, stack: 200 })), button: 0, smallBlind: 1, bigBlind: 2, deck: shuffledDeck(`c-bet/${hand}`) })
      for (const action of opening) state = applyAction(state, action)
      const move = () => profileBot(viewFor(state, 2), profile, rng)
      state = applyAction(state, move())
      if (state.street !== 'flop') continue
      const first = move()
      if (first.type !== 'check') continue
      state = applyAction(state, first)
      state = applyAction(state, { type: 'bet', to: 6 })
      bets++
      if (move().type === 'fold') folds++
    }
    // Con 700 puntate lo scarto normale arriva a 3,8 punti, e il numero scritto ne ha uno suo.
    const found = (folds / bets) * 100
    assert.ok(Math.abs(found - FOLDS_TO_CBET[profile]) < 6, `${profile}: ${found.toFixed(1)}%`)
  }
})
