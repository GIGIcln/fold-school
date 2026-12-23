/** Modi di scegliere k elementi tra n. */
export function combinations(n: number, k: number): number {
  if (k < 0 || k > n) return 0
  let result = 1
  for (let i = 1; i <= k; i++) result = (result * (n - k + i)) / i
  return Math.round(result)
}

/**
 * Equity minima perché un call sia in pari.
 * `pot` è il piatto prima del mio call, compresa la puntata avversaria.
 */
export const requiredEquity = (pot: number, call: number): number => call / (pot + call)

/** Valore atteso di un call, senza altre puntate dopo. */
export const callEv = (equity: number, pot: number, call: number): number => equity * (pot + call) - call

/** Probabilità esatta di vedere almeno un out nelle prossime `cards` carte. */
export function hitProbability(outs: number, unseen: number, cards: number): number {
  return 1 - combinations(unseen - outs, cards) / combinations(unseen, cards)
}

/** Stima da tavolo: 2% per out con una carta da vedere, 4% con due. */
export const ruleOfTwoAndFour = (outs: number, cards: 1 | 2): number => (outs * 2 * cards) / 100

/** Quanto bisogna vincere in media nelle street successive perché un call sia in pari. */
export const impliedOddsNeeded = (equity: number, pot: number, call: number): number =>
  Math.max(0, (call * (1 - equity)) / equity - pot)
