import test from 'node:test'
import assert from 'node:assert/strict'
import { assignProfiles, playBotTurn, TABLE_PER_100, type ProfileId } from '../src/bots/profiles.ts'
import { createHand } from '../src/engine/hand.ts'
import { createRng, shuffledDeck } from '../src/engine/rng.ts'
import { BLINDS, BUY_IN, RAKE } from '../src/table/session.ts'

test('quanto prende il rake e quanto ballano cento mani: come dice la lezione “Testa e soldi”', () => {
  const [sessions, hands] = [30, 100]
  let rake = 0
  const nets: number[] = []
  for (let s = 0; s < sessions; s++) {
    // Un solido al mio posto e cinque bot scelti come al tavolo; chi resta senza fiches ricompra.
    const profiles = ['solido', ...assignProfiles(`costi/${s}`, 6).slice(1)] as ProfileId[]
    const rng = createRng(`costi/${s}`)
    let stacks = profiles.map(() => BUY_IN)
    for (let h = 0; h < hands; h++) {
      let state = createHand({ players: stacks.map((stack, i) => ({ id: `P${i}`, stack })), button: h % 6, ...BLINDS, rake: RAKE, deck: shuffledDeck(`costi/${s}/${h}`) })
      while (state.toAct !== null) state = playBotTurn(state, profiles[state.toAct], rng)
      nets.push(state.seats[0].stack - stacks[0])
      rake += state.result!.rake.reduce((a, b) => a + b, 0)
      stacks = state.seats.map(({ stack }) => stack || BUY_IN)
    }
  }
  const each = rake / sessions / 6
  // Le tolleranze sono tre volte quanto oscillano le due misure tra dodici blocchi da 3.000 mani.
  assert.ok(Math.abs(each - TABLE_PER_100.rake) < 4.5, `rake a testa: ${each.toFixed(1)}`)
  // Dallo scarto di una mano a quello di cento: contare le sessioni intere, che sono poche, darebbe un numero molto più incerto.
  const mean = nets.reduce((a, b) => a + b, 0) / nets.length
  const deviation = Math.sqrt((nets.reduce((sum, net) => sum + (net - mean) ** 2, 0) / nets.length) * hands)
  assert.ok(Math.abs(deviation / TABLE_PER_100.deviation - 1) < 0.3, `scarto: ${deviation.toFixed(0)}`)
})
