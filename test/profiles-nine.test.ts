import test from 'node:test'
import assert from 'node:assert/strict'
import { playBotTurn, PROFILE_IDS, PROFILES, STATION_ENTERS_AT_9, type ProfileId } from '../src/bots/profiles.ts'
import { createHand } from '../src/engine/hand.ts'
import { createRng, shuffledDeck } from '../src/engine/rng.ts'
import { NOT_SEEN, observe } from '../src/table/observe.ts'

test('in 9 posti tutti entrano circa un terzo in meno, e la calling station quanto dice l’app', () => {
  const rng = createRng('nove')
  const counts = Object.fromEntries(PROFILE_IDS.map((id) => [id, { hands: 0, entered: 0 }]))
  for (let hand = 0; hand < 1200; hand++) {
    // Otto bot come al tavolo, due per profilo, e al mio posto uno a turno; ogni mano cambia chi siede dove.
    const profiles: ProfileId[] = Array.from({ length: 9 }, (_, seat) => PROFILE_IDS[(seat * 5 + hand + Math.floor(hand / 9)) % 4])
    let state = createHand({ players: profiles.map((_, i) => ({ id: `P${i}`, stack: 200 })), button: hand % 9, smallBlind: 1, bigBlind: 2, deck: shuffledDeck(`nove/${hand}`) })
    // Bastano le mosse prima del flop.
    while (state.toAct !== null && state.street === 'preflop') state = playBotTurn(state, profiles[state.toAct], rng)
    observe(profiles.map(() => NOT_SEEN), state.log).forEach(({ entered }, seat) => {
      counts[profiles[seat]].hands++
      counts[profiles[seat]].entered += entered
    })
  }
  for (const id of PROFILE_IDS) {
    const enters = (counts[id].entered / counts[id].hands) * 100
    const ratio = enters / ((PROFILES[id].enters[0] + PROFILES[id].enters[1]) / 2)
    assert.ok(ratio > 0.55 && ratio < 0.8, `${id}: ${enters.toFixed(1)}%, ${ratio.toFixed(2)} volte il centro del suo intervallo`)
    if (id === 'station') assert.ok(Math.abs(enters - STATION_ENTERS_AT_9) < 3, `${enters.toFixed(1)}%`)
  }
})
