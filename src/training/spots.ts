import { playBotTurn } from '../bots/profiles.ts'
import { advise, type Topic } from '../coach/advise.ts'
import { judge } from '../coach/judge.ts'
import { moveText } from '../coach/text.ts'
import { CATEGORY } from '../engine/evaluator.ts'
import { applyAction, createHand, type Action, type HandState } from '../engine/hand.ts'
import { createRng, shuffledDeck } from '../engine/rng.ts'
import { viewFor, type PlayerView } from '../engine/view.ts'
import { improvingOuts } from '../math/outs.ts'
import type { CoachNote } from '../table/controller.ts'
import { BLINDS, createSession, HERO, RAKE } from '../table/session.ts'

/** Le situazioni che si allenano: ognuna è un argomento del coach. */
export const SPOTS = ['difesa-bb', 'draw'] as const satisfies Topic[]
export type SpotId = (typeof SPOTS)[number]

const SEATS = 6
/** Chi gioca al posto mio finché non si arriva alla decisione. */
const STAND_IN = 'solido'
/** I profili qui non si vedono, quindi non li usa neanche il coach. */
const UNKNOWN = new Array(SEATS).fill(null)

/** Una mano giocata dai bot fino alla decisione da allenare: la vista del mio posto. Con lo stesso seed è sempre la stessa. */
export function findSpot(spot: SpotId, seed: string): PlayerView {
  for (let attempt = 0; ; attempt++) {
    const state = (spot === 'draw' ? drawFacingBet : bigBlindFacingRaise)(`${seed}/${attempt}`)
    if (!state) continue
    const view = viewFor(state, HERO)
    if (advise(view, UNKNOWN).topic === spot) return view
  }
}

/** Il giudizio del coach sulla mia mossa, con il consiglio che avrebbe dato. */
export function answerSpot(view: PlayerView, action: Action): NonNullable<CoachNote['comment']> {
  const advice = advise(view, UNKNOWN)
  const moves = view.log.filter((event) => event.type === 'action').length
  return { advice, verdict: judge(advice, action, moves), played: moveText(action.type, 'to' in action ? action.to : null) }
}

function deal(seed: string, button?: number) {
  const { players, profiles, nextButton } = createSession(seed, SEATS)
  const rng = createRng(`${seed}/bot`)
  return {
    hand: createHand({ players, button: button ?? nextButton, ...BLINDS, rake: RAKE, deck: shuffledDeck(seed) }),
    turn: (state: HandState) => playBotTurn(state, profiles[state.toAct!] ?? STAND_IN, rng),
  }
}

const raises = (state: HandState) => state.log.filter((event) => event.type === 'action' && event.action === 'raise').length

/** Sono di big blind e davanti c'è un raise solo: contro due la difesa della lezione non vale. */
function bigBlindFacingRaise(seed: string): HandState | null {
  let { hand, turn } = deal(seed, SEATS - 2)
  while (hand.toAct !== null && hand.toAct !== HERO) hand = turn(hand)
  return hand.toAct === HERO && raises(hand) === 1 ? hand : null
}

/** Al flop ho un draw e qualcuno ha puntato: se si può fare check gratis, quasi nessuna mossa è un errore. */
function drawFacingBet(seed: string): HandState | null {
  let { hand, turn } = deal(seed)
  // Il flop si legge dal mazzo, dopo le carte coperte e una bruciata: così si gioca solo dove può uscire un draw.
  const flop = hand.config.deck.slice(hand.deckIndex + 1, hand.deckIndex + 4)
  const outs = improvingOuts(hand.seats[HERO].hole, flop)
  if (![...outs].some(([category, cards]) => category >= CATEGORY.straight && cards.length >= 4)) return null

  const mine: { before: PlayerView; action: Action }[] = []
  while (hand.street === 'preflop' || hand.street === 'flop') {
    if (hand.toAct !== HERO) { hand = turn(hand); continue }
    const before = viewFor(hand, HERO)
    if (hand.street === 'flop' && !before.legal!.canCheck) {
      // Ci si deve arrivare giocando bene: niente mosse che il coach chiamerebbe errori.
      return mine.every(({ before: view, action }) => answerSpot(view, action).verdict.grade !== 'errore') ? hand : null
    }
    const next: HandState = hand.street === 'flop' ? applyAction(hand, { type: 'check' }) : turn(hand)
    const move = next.log.slice(hand.log.length).find((event) => event.type === 'action')!
    if (move.action === 'fold') return null
    mine.push({ before, action: (move.action === 'bet' || move.action === 'raise' ? { type: move.action, to: move.to } : { type: move.action }) as Action })
    hand = next
  }
  return null
}
