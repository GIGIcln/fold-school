import { callTerms, requiredEquity } from '../math/odds.ts'

/** Spiega il prezzo di un call; `totals` sono le fiches messe da ognuno nella mano. */
export function callHint(totals: number[], seat: number, callAmount: number): string {
  const { pot, call } = callTerms(totals, seat, callAmount)
  const visible = totals.reduce((sum, total) => sum + total, 0)
  return [
    pot < visible && `in palio per te ${pot} su ${visible}`,
    call < callAmount && `rischi solo ${call}, il resto torna indietro`,
    `pot odds: in pari col ${Math.round(requiredEquity(pot, call) * 100)}% di equity`,
  ].filter(Boolean).join(', ')
}
