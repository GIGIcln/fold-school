import type { Card } from './cards.ts'
import type { RakeRule } from './rake.ts'
import { legalActions, type HandEvent, type HandResult, type HandState, type LegalActions, type Street } from './hand.ts'

/** Tutto e solo quello che un giocatore vede dal suo posto. È l'unico ingresso di bot e coach. */
export interface PlayerView {
  seat: number
  button: number
  smallBlind: number
  bigBlind: number
  /** Vero se nessuno paga lo small blind: nei tornei, quando chi doveva farlo è stato eliminato. */
  deadSmall: boolean
  /** La regola della sala, scritta al tavolo; null se non trattiene niente. */
  rake: RakeRule | null
  street: Street
  board: Card[]
  pot: number
  currentBet: number
  minRaise: number
  toAct: number | null
  seats: {
    id: string
    stack: number
    committed: number
    total: number
    ante: number
    folded: boolean
    allIn: boolean
    /** Le mie carte, o quelle mostrate allo showdown. */
    hole: Card[] | null
  }[]
  /** Solo quando tocca a me. */
  legal: LegalActions | null
  log: HandEvent[]
  result: HandResult | null
}

export function viewFor(state: HandState, seat: number): PlayerView {
  const { config, street, board, currentBet, minRaise, toAct, log, result } = state
  return structuredClone({
    seat,
    button: config.button,
    smallBlind: config.smallBlind,
    bigBlind: config.bigBlind,
    deadSmall: config.deadSmall ?? false,
    rake: config.rake ?? null,
    street,
    board,
    pot: state.seats.reduce((sum, s) => sum + s.total + s.ante, 0),
    currentBet,
    minRaise,
    toAct,
    seats: state.seats.map((s, i) => ({
      id: s.id,
      stack: s.stack,
      committed: s.committed,
      total: s.total,
      ante: s.ante,
      folded: s.folded,
      allIn: s.allIn,
      hole: i === seat || result?.shown.includes(i) ? s.hole : null,
    })),
    legal: toAct === seat ? legalActions(state) : null,
    log,
    result,
  })
}
