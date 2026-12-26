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
  return spread(results)
}

/** `results` dal peggiore al migliore. */
const spread = (results: number[]): Spread => ({
  losing: results.filter((result) => result < 0).length / results.length,
  low: results[Math.floor(results.length * 0.05)],
  high: results[Math.ceil(results.length * 0.95) - 1],
})

/**
 * Ogni giocatore gioca `times` volte cento mani. Il risultato di ogni centinaio è preso da una curva normale,
 * in fiches. Chi perde tutto il `bankroll` si ferma lì.
 */
export function playHundreds(
  { mean, deviation, bankroll = Infinity }: { mean: number; deviation: number; bankroll?: number }, times: number, players: number, rng: Rng,
): Spread & { broke: number } {
  const results = Array.from({ length: players }, () => {
    let total = 0
    for (let i = 0; i < times && total > -bankroll; i++) {
      // Box-Muller: due numeri uniformi ne danno uno normale. 1 − x evita il logaritmo di zero.
      total += mean + deviation * Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next())
    }
    return Math.max(total, -bankroll)
  }).sort((a, b) => a - b)
  return { ...spread(results), broke: results.filter((result) => result <= -bankroll).length / players }
}
