import test from 'node:test'
import assert from 'node:assert/strict'
import { assignProfiles, PROFILE_IDS, profileBot, type ProfileId } from '../src/bots/profiles.ts'
import { createRng } from '../src/engine/rng.ts'
import { viewFor } from '../src/engine/view.ts'
import { act, createTournament, deal, PRIZES } from '../src/table/tournament.ts'

test('40 tornei tra bot arrivano in fondo, con sole mosse valide e importi a multipli di 25', () => {
  const seen = { headsUp: 0, deadSmall: 0, won: 0, short: 0 }
  for (let i = 0; i < 40; i++) {
    let t = createTournament('t', `bot${i}`)
    const rng = createRng(`mosse${i}`)
    // Al mio posto un profilo a turno.
    const profiles = new Map(assignProfiles(`bot${i}`, 9).map((id, seat) => [t.players[seat].id, id ?? PROFILE_IDS[i % 4]] as [string, ProfileId]))
    while (!t.place) {
      t = deal(t)
      const { length } = t.hand!.seats
      if (length === 2) seen.headsUp++
      if (t.hand!.config.deadSmall) seen.deadSmall++
      while (t.hand!.toAct !== null) {
        const view = viewFor(t.hand!, t.hand!.toAct)
        const move = profileBot(view, profiles.get(view.seats[view.seat].id)!, rng, PRIZES)
        if ('to' in move) {
          const { min, max } = view.legal!.raise!
          const whole = view.seats.some((s) => s.stack + s.committed === move.to)
          assert.ok(move.to % 25 === 0 || whole || move.to === min, `torneo ${i}, mano ${t.handNumber}: ${move.to} tra ${min} e ${max}`)
          if (view.street === 'preflop' && whole) seen.short++
        }
        // Una mossa non valida fa fallire il motore.
        t = act(t, move)
      }
      assert.equal(t.players.reduce((sum, { stack }) => sum + stack, 0), 90_000)
      assert.ok(t.handNumber < 400, `torneo ${i} non finisce`)
    }
    if (t.place.from === 1) seen.won++
  }
  for (const [name, count] of Object.entries(seen)) assert.ok(count > 2, `${name} capitato solo ${count} volte`)
})
