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

test('la calling station folda troppo poco perché un bluff renda, anche a turn e river', () => {
  // Il coach segna come errore un bluff puro contro di lei: con metà piatto dovrebbe foldare una volta su tre.
  const rng = createRng('station/bluff')
  const seen = { turn: [0, 0], river: [0, 0] }
  for (let hand = 0; seen.river[0] < 250; hand++) {
    let state = createHand({ players: Array.from({ length: 6 }, (_, i) => ({ id: `P${i}`, stack: 200 })), button: 0, smallBlind: 1, bigBlind: 2, deck: shuffledDeck(`station/${hand}`) })
    for (const action of [{ type: 'fold' }, { type: 'fold' }, { type: 'fold' }, { type: 'raise', to: 5 }, { type: 'fold' }] as Action[]) state = applyAction(state, action)
    const move = () => profileBot(viewFor(state, 2), 'station', rng)
    state = applyAction(state, move())
    while (state.toAct === 2 && state.street !== 'preflop') {
      const { street } = state
      const first = move()
      if (first.type !== 'check') break
      state = applyAction(state, first)
      state = applyAction(state, { type: 'bet', to: Math.round(viewFor(state, 0).pot / 2) })
      const reply = move()
      if (street === 'turn' || street === 'river') {
        seen[street][0]++
        if (reply.type === 'fold') seen[street][1]++
      }
      if (reply.type !== 'call') break
      state = applyAction(state, reply)
    }
  }
  for (const [street, [bets, folds]] of Object.entries(seen)) assert.ok(folds / bets < 0.3, `${street}: ${folds} su ${bets}`)
})
