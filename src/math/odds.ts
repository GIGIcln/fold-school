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

/**
 * Quanto rischio davvero con un call e quanto posso vincere.
 * `totals` sono le fiches messe da ognuno nella mano. Se vado all-in per meno, l'eccedenza degli
 * altri non è in palio per me; se nessuno copre il mio call, la mia eccedenza mi torna indietro.
 * Presuppone che chi deve ancora parlare non aggiunga fiches.
 */
export function callTerms(totals: number[], seat: number, callAmount: number): { pot: number; call: number } {
  const others = totals.filter((_, i) => i !== seat)
  const mine = Math.min(totals[seat] + callAmount, Math.max(...others))
  const pot = totals[seat] + others.reduce((sum, total) => sum + Math.min(total, mine), 0)
  return { pot, call: Math.max(0, mine - totals[seat]) }
}
