import { applyAction, type Action, type HandState } from '../engine/hand.ts'
import type { Rng } from '../engine/rng.ts'
import { viewFor, type PlayerView } from '../engine/view.ts'
import { allCombos, equity, type Combo } from '../math/equity.ts'
import { callTerms, requiredEquity } from '../math/odds.ts'

/**
 * Avversario elementare: stima l'equity contro mani a caso, chiama se le pot odds tornano
 * con un po' di margine e punta quando è chiaramente avanti. Non ragiona sui range.
 */
export function simpleBot(view: PlayerView, rng: Rng): Action {
  const legal = view.legal!
  const hero = view.seats[view.seat].hole as Combo
  const opponents = view.seats.filter((s, seat) => seat !== view.seat && !s.folded).length
  const unknown = allCombos([...hero, ...view.board])
  const mine = equity(
    { hero, opponents: new Array(opponents).fill(unknown), board: view.board },
    { rng, samples: 400, exactLimit: 0 },
  ).equity
  const fairShare = 1 / (opponents + 1)

  if (legal.raise && mine > fairShare * 1.5 && rng.next() < 0.6) {
    const { type, min, max } = legal.raise
    const target = view.currentBet + Math.round((view.pot + legal.callAmount) * 0.6)
    return { type, to: Math.min(max, Math.max(min, target)) }
  }
  if (legal.canCheck) return { type: 'check' }
  // Chi punta ha in media più di una mano a caso: serve un margine sulle pot odds.
  const { pot, call } = callTerms(view.seats, view.seat, legal.callAmount)
  return mine > requiredEquity(pot, call) + 0.08 ? { type: 'call' } : { type: 'fold' }
}

/** Fa agire il bot di turno passandogli solo la sua vista. */
export function playBotTurn(state: HandState, rng: Rng): HandState {
  return applyAction(state, simpleBot(viewFor(state, state.toAct!), rng))
}
