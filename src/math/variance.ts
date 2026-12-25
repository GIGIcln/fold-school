import type { Rng } from '../engine/rng.ts'

export interface Spread {
  /** Quota di giocatori sotto zero alla fine. */
  losing: number
  /** Un giocatore su venti ha fatto peggio di `low`, uno su venti meglio di `high`. */
  low: number
  high: number
}

/** Ogni giocatore ripete `times` volte lo stesso call, con la stessa equity. Pareggi esclusi. */
export function repeatCall(spot: { equity: number; pot: number; call: number }, times: number, players: number, rng: Rng): Spread {
  const results = Array.from({ length: players }, () => {
    let total = 0
    for (let i = 0; i < times; i++) total += rng.next() < spot.equity ? spot.pot : -spot.call
    return total
  }).sort((a, b) => a - b)
  return {
    losing: results.filter((result) => result < 0).length / players,
    low: results[Math.floor(players * 0.05)],
    high: results[Math.ceil(players * 0.95) - 1],
  }
}
