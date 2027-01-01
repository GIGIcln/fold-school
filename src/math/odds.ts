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

/**
 * Quante volte devono foldare tutti perché una puntata senza valore vada in pari.
 * `pot` è il piatto prima della puntata; `equity` quante volte vinco se chiamano, senza altre puntate dopo.
 */
export function foldsNeeded(pot: number, bet: number, equity = 0): number {
  const called = equity * (pot + 2 * bet) - bet
  return called >= 0 ? 0 : -called / (pot - called)
}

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
 * `total` sono le fiches puntate da ognuno nella mano; l'ante, se c'è, è in palio per intero. Se vado all-in per meno, l'eccedenza degli
 * altri non è in palio per me; se nessuno può più coprire il mio call, l'eccedenza mi torna indietro.
 * Il piatto è quello di adesso: chi deve ancora parlare potrebbe aggiungere fiches.
 */
export function callTerms(
  seats: { total: number; ante?: number; folded: boolean; allIn: boolean }[], seat: number, callAmount: number,
): { pot: number; call: number } {
  const mine = seats[seat].total
  const others = seats.filter((_, i) => i !== seat)
  const canStillMatch = others.some((s) => !s.folded && !s.allIn && s.total < mine + callAmount)
  const matched = canStillMatch
    ? mine + callAmount
    : Math.min(mine + callAmount, Math.max(...others.map((s) => s.total)))
  const antes = seats.reduce((sum, s) => sum + (s.ante ?? 0), 0)
  const pot = antes + mine + others.reduce((sum, s) => sum + Math.min(s.total, matched), 0)
  return { pot, call: Math.max(0, matched - mine) }
}
