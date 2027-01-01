import { fullDeck, type Card } from './cards.ts'
import { bigBlindSeat } from './blinds.ts'
import { evaluate } from './evaluator.ts'
import { buildPots, refundUncalled, splitPot, type Pot, type Share } from './pots.ts'
import { takeRake, type RakeRule } from './rake.ts'

export type Street = 'preflop' | 'flop' | 'turn' | 'river' | 'finished'

/** `to` è il totale puntato dal giocatore nella street, non l'aggiunta. */
export type Action =
  | { type: 'fold' }
  | { type: 'check' }
  | { type: 'call' }
  | { type: 'bet' | 'raise'; to: number }

export interface HandConfig {
  /** In senso orario; ognuno con almeno una fiche. */
  players: { id: string; stack: number }[]
  button: number
  smallBlind: number
  bigBlind: number
  /** Mazzo già mescolato: con lo stesso mazzo e le stesse azioni la mano è identica. */
  deck: Card[]
  /** Manca nelle mani salvate prima di F3 e nelle lezioni: niente rake. */
  rake?: RakeRule
  /** Nei tornei: lo paga il big blind per tutti, dopo il buio e con quello che gli resta. */
  ante?: number
  /** Nei tornei: chi doveva pagare lo small blind è stato eliminato, e non lo paga nessuno. */
  deadSmall?: true
}

export interface Seat {
  id: string
  stack: number
  hole: Card[]
  /** Fiches puntate nella street corrente. */
  committed: number
  /** Fiches puntate in tutta la mano, senza l'ante. */
  total: number
  /** L'ante pagato. Non è una puntata: non torna indietro se nessuno chiama e non aiuta a coprire quelle degli altri. */
  ante: number
  folded: boolean
  allIn: boolean
  /** Livello della puntata quando ha agito l'ultima volta in questa street; null se non ha ancora agito. */
  actedAt: number | null
}

export type HandEvent =
  | { type: 'blind'; seat: number; blind: 'small' | 'big'; amount: number; allIn: boolean }
  | { type: 'ante'; seat: number; amount: number; allIn: boolean }
  | { type: 'action'; seat: number; street: Street; action: Action['type']; amount: number; to: number; allIn: boolean }
  | { type: 'street'; street: Street; cards: Card[] }

export interface HandResult {
  refund: Share | null
  /** `amount` è il piatto intero; ai vincitori va quello che resta dopo il rake. */
  pots: (Pot & { winners: Share[] })[]
  /** Fiches trattenute dalla sala, una voce per piatto. */
  rake: number[]
  /** Posti che mostrano le carte, in ordine. Vuoto se tutti gli altri hanno foldato. */
  shown: number[]
}

export interface HandState {
  config: HandConfig
  seats: Seat[]
  deckIndex: number
  board: Card[]
  street: Street
  toAct: number | null
  currentBet: number
  /** Ultima puntata o ultimo rilancio pieno: è l'incremento minimo del prossimo rilancio (TDA 45). */
  minRaise: number
  lastAggressor: number | null
  log: HandEvent[]
  result: HandResult | null
}

export interface LegalActions {
  canCheck: boolean
  /** Fiches da aggiungere per chiamare, già limitate allo stack; 0 se si può fare check. */
  callAmount: number
  raise: { type: 'bet' | 'raise'; min: number; max: number } | null
}

const NEXT_STREET = { preflop: 'flop', flop: 'turn', turn: 'river' } as const

export function createHand(config: HandConfig): HandState {
  const { players, button, smallBlind, bigBlind, deck, rake, ante = 0, deadSmall } = config
  const n = players.length
  if (n < 2 || n > 9) throw new Error('Servono da 2 a 9 giocatori')
  if (!(button >= 0 && button < n)) throw new Error('Bottone fuori dal tavolo')
  if (players.some((p) => !Number.isInteger(p.stack) || p.stack < 1)) throw new Error('Stack non valido')
  if (!Number.isInteger(smallBlind) || !Number.isInteger(bigBlind) || smallBlind < 1 || bigBlind < smallBlind) {
    throw new Error('Bui non validi')
  }
  if (rake !== undefined && !(rake.percent >= 0 && rake.percent <= 100 && Number.isInteger(rake.cap) && rake.cap >= 0)) {
    throw new Error('Rake non valido')
  }
  if (!Number.isInteger(ante) || ante < 0) throw new Error('Ante non valido')
  if (deadSmall && n === 2) throw new Error('In due lo small blind c’è sempre')
  if (deck.length !== 52 || !fullDeck().every((card) => deck.includes(card))) throw new Error('Il mazzo deve avere 52 carte diverse')

  const state: HandState = {
    config: structuredClone(config),
    seats: players.map(({ id, stack }) => ({
      id, stack, hole: [], committed: 0, total: 0, ante: 0, folded: false, allIn: false, actedAt: null,
    })),
    deckIndex: 0,
    board: [],
    street: 'preflop',
    toAct: null,
    currentBet: bigBlind,
    minRaise: bigBlind,
    lastAggressor: null,
    log: [],
    result: null,
  }

  // Due giri, una carta alla volta, a partire da sinistra del bottone.
  for (let i = 0; i < 2 * n; i++) state.seats[(button + 1 + i) % n].hole.push(deck[state.deckIndex++])

  const big = bigBlindSeat({ button, seats: players, deadSmall })
  const small = [(big - 1 + n) % n, 'small', smallBlind] as const
  for (const [seat, blind, size] of [...(deadSmall ? [] : [small]), [big, 'big', bigBlind] as const]) {
    const amount = Math.min(size, state.seats[seat].stack)
    pay(state.seats[seat], amount)
    state.log.push({ type: 'blind', seat, blind, amount, allIn: state.seats[seat].allIn })
  }
  const payer = state.seats[big]
  payer.ante = Math.min(ante, payer.stack)
  payer.stack -= payer.ante
  if (payer.stack === 0) payer.allIn = true
  if (payer.ante > 0) state.log.push({ type: 'ante', seat: big, amount: payer.ante, allIn: payer.allIn })
  advance(state, big)
  return state
}

export function legalActions(state: HandState): LegalActions {
  if (state.toAct === null) throw new Error('La mano è finita')
  const seat = state.seats[state.toAct]
  const toCall = state.currentBet - seat.committed
  const max = seat.committed + seat.stack

  const opponentCanRespond = state.seats.some((s, i) => i !== state.toAct && canAct(s))
  // Un all-in incompleto non riapre l'azione a chi ha già agito (TDA 49-A).
  const reopened = seat.actedAt === null || state.currentBet - seat.actedAt >= state.minRaise
  const canRaise = opponentCanRespond && reopened && max > state.currentBet

  return {
    canCheck: toCall === 0,
    callAmount: Math.min(toCall, seat.stack),
    raise: canRaise
      ? { type: state.currentBet === 0 ? 'bet' : 'raise', min: Math.min(state.currentBet + state.minRaise, max), max }
      : null,
  }
}

export function applyAction(previous: HandState, action: Action): HandState {
  const legal = legalActions(previous)
  const state = structuredClone(previous)
  const actor = state.toAct!
  const seat = state.seats[actor]
  let amount = 0

  switch (action.type) {
    case 'fold':
      seat.folded = true
      break
    case 'check':
      if (!legal.canCheck) throw new Error('Check non possibile: c’è una puntata da chiamare')
      break
    case 'call':
      if (legal.canCheck) throw new Error('Non c’è niente da chiamare')
      amount = legal.callAmount
      break
    case 'bet':
    case 'raise': {
      const { raise } = legal
      if (!raise || raise.type !== action.type) throw new Error(`${action.type} non possibile adesso`)
      if (!Number.isInteger(action.to) || action.to < raise.min || action.to > raise.max) {
        throw new Error(`Importo non valido: deve stare tra ${raise.min} e ${raise.max}`)
      }
      amount = action.to - seat.committed
      state.minRaise = Math.max(state.minRaise, action.to - state.currentBet)
      state.currentBet = action.to
      state.lastAggressor = actor
      break
    }
    default:
      throw new Error('Azione sconosciuta')
  }

  pay(seat, amount)
  seat.actedAt = state.currentBet
  state.log.push({
    type: 'action', seat: actor, street: state.street, action: action.type, amount, to: seat.committed, allIn: seat.allIn,
  })
  advance(state, actor)
  return state
}

const canAct = (seat: Seat) => !seat.folded && !seat.allIn

function pay(seat: Seat, amount: number) {
  seat.stack -= amount
  seat.committed += amount
  seat.total += amount
  if (seat.stack === 0) seat.allIn = true
}

/** Passa la parola, o chiude la street, o chiude la mano. */
function advance(state: HandState, from: number) {
  const { seats } = state
  if (seats.filter((s) => !s.folded).length === 1) return finish(state)

  let last = from
  for (;;) {
    state.toAct = nextToAct(state, last)
    if (state.toAct !== null) return
    if (state.street === 'river') return finish(state)
    dealStreet(state)
    last = state.config.button
  }
}

function nextToAct(state: HandState, from: number): number | null {
  const { seats, currentBet } = state
  const able = seats.filter(canAct)
  if (able.length === 0) return null
  if (able.length === 1) {
    // Tutti gli altri sono all-in: resta solo da coprire la loro puntata, se manca qualcosa.
    const others = seats.filter((s) => !s.folded && s !== able[0])
    if (able[0].committed >= Math.max(...others.map((s) => s.committed))) return null
  }
  for (let i = 1; i <= seats.length; i++) {
    const index = (from + i) % seats.length
    const seat = seats[index]
    if (canAct(seat) && (seat.actedAt === null || seat.committed < currentBet)) return index
  }
  return null
}

function dealStreet(state: HandState) {
  state.street = NEXT_STREET[state.street as keyof typeof NEXT_STREET]
  state.deckIndex++ // carta bruciata
  const count = state.street === 'flop' ? 3 : 1
  const cards = state.config.deck.slice(state.deckIndex, state.deckIndex + count)
  state.deckIndex += count
  state.board.push(...cards)
  state.log.push({ type: 'street', street: state.street, cards })
  for (const seat of state.seats) {
    seat.committed = 0
    seat.actedAt = null
  }
  state.currentBet = 0
  state.minRaise = state.config.bigBlind
  state.lastAggressor = null
}

function finish(state: HandState) {
  const { seats, config } = state
  const refund = refundUncalled(seats.map((s) => s.total))
  if (refund) {
    seats[refund.seat].stack += refund.amount
    seats[refund.seat].total -= refund.amount
  }

  const live = seats.flatMap((s, seat) => (s.folded ? [] : [seat]))
  const scores = new Map<number, number>()
  if (live.length > 1) for (const seat of live) scores.set(seat, evaluate([...seats[seat].hole, ...state.board]))

  const built = buildPots(seats.map((s) => ({ amount: s.total, folded: s.folded })))
  const antes = seats.reduce((sum, s) => sum + s.ante, 0)
  if (antes > 0) {
    // L'ante sta tutto nel piatto principale. Può essere l'unico piatto: senza small blind, se foldano tutti il buio torna indietro.
    if (built.length > 0) built[0].amount += antes
    else built.push({ amount: antes, eligible: live })
  }
  const contested = built.map((pot) => {
    const best = Math.max(...pot.eligible.map((seat) => scores.get(seat) ?? 0))
    return { ...pot, best: pot.eligible.filter((seat) => (scores.get(seat) ?? 0) === best) }
  })
  // "No flop, no drop": se la mano finisce prima del flop la sala non trattiene niente.
  const rake = config.rake && state.board.length > 0
    ? takeRake(contested.map(({ amount, best }) => ({ amount, split: best.length > 1 })), config.rake)
    : contested.map(() => 0)
  const pots = contested.map(({ best, ...pot }, i) => (
    { ...pot, winners: splitPot(pot.amount - rake[i], best, config.button, seats.length) }
  ))
  for (const pot of pots) for (const { seat, amount } of pot.winners) seats[seat].stack += amount

  state.result = { refund, pots, rake, shown: live.length > 1 ? showOrder(state, live, scores) : [] }
  state.street = 'finished'
  state.toAct = null
}

/** Ordine di showdown (TDA 17 e 18-A). */
function showOrder(state: HandState, live: number[], scores: Map<number, number>): number[] {
  const n = state.seats.length
  const first = state.lastAggressor ?? (state.config.button + 1) % n
  const order = [...live].sort((a, b) => ((a - first + n) % n) - ((b - first + n) % n))
  if (live.some((seat) => state.seats[seat].allIn)) return order
  // Senza all-in, chi vede una mano migliore già mostrata può scartare la propria coperta.
  let best = -1
  return order.filter((seat) => {
    const score = scores.get(seat)!
    if (score < best) return false
    best = score
    return true
  })
}
