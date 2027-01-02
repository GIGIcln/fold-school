import { num } from '../course/numbers.ts'
import { cardName, type Card } from '../engine/cards.ts'
import { bestFive, describe, evaluate } from '../engine/evaluator.ts'
import type { Action, HandEvent } from '../engine/hand.ts'
import type { PlayerView } from '../engine/view.ts'
import { callTerms, requiredEquity } from '../math/odds.ts'

export const HELP = 'f = fold, k = check, c = call, b 20 = bet a 20, r 20 = raise a 20 in totale, a = all-in, q = esci'
const STREETS = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River', finished: 'Fine' }
const SUITS: Record<string, string> = { c: '♣', d: '♦', h: '♥', s: '♠' }

export const showCards = (cards: Card[]): string =>
  cards.map((c) => cardName(c).replace('T', '10').replace(/[cdhs]$/, (s) => SUITS[s])).join(' ')

/** Spiega il prezzo di un call. */
export function callHint(seats: Parameters<typeof callTerms>[0], seat: number, callAmount: number): string {
  const { pot, call } = callTerms(seats, seat, callAmount)
  const visible = seats.reduce((sum, s) => sum + s.total + (s.ante ?? 0), 0)
  const percent = requiredEquity(pot, call) * 100
  return [
    pot < visible && `in palio per te ${pot} su ${visible}`,
    call < callAmount && `rischi solo ${call}, il resto torna indietro`,
    `pot odds: equity minima ${percent < 0.5 ? 'sotto 1' : Math.round(percent)}%`,
  ].filter(Boolean).join(', ')
}

/** Il mio punto. Se il board lo dà già a tutti, dice quali carte mie contano lo stesso. */
export function madeHand(hole: Card[], board: Card[]): string {
  const all = [...hole, ...board]
  const mine = describe(evaluate(all))
  if (mine !== describe(evaluate(board))) return mine
  const counting = board.length === 5 && evaluate(all) === evaluate(board) ? [] : bestFive(all).filter((card) => hole.includes(card))
  if (counting.length === 0) return `${mine}, già sul board: ce l’hanno tutti`
  return `${mine}, già sul board per tutti: di tuo ${counting.length === 1 ? 'conta' : 'contano'} ${showCards(counting)}`
}

export function eventLine(event: HandEvent, view: PlayerView): string {
  if (event.type === 'street') return `\n${STREETS[event.street]}: ${showCards(event.cards)}`
  const name = view.seats[event.seat].id
  const allIn = event.allIn ? ' (all-in)' : ''
  if (event.type === 'blind') return `${name}: ${event.blind} blind ${num(event.amount)}${allIn}`
  if (event.type === 'ante') return `${name}: ante ${num(event.amount)}${allIn}`
  const size = event.action === 'call' ? ` ${num(event.amount)}` : event.action === 'bet' || event.action === 'raise' ? ` a ${num(event.to)}` : ''
  return `${name}: ${event.action}${size}${allIn}`
}

export function resultLines(view: PlayerView): string[] {
  const { shown, refund, pots, rake } = view.result!
  const says = (seat: number, me: string, other: string) => `${view.seats[seat].id} ${view.seats[seat].id === 'Tu' ? me : other}`
  const lines = shown.map((seat) => {
    const all = [...view.seats[seat].hole!, ...view.board]
    return `${says(seat, 'mostri', 'mostra')} ${showCards(view.seats[seat].hole!)}: ${describe(evaluate(all))} (${showCards(bestFive(all))})`
  })
  if (shown.length === 0) lines.push('È rimasto un solo giocatore: nessuno mostra le carte')
  else {
    view.seats.forEach((s, seat) => {
      if (!s.folded && !shown.includes(seat)) lines.push(`${says(seat, 'scarti', 'scarta')} senza mostrare`)
    })
  }
  if (refund) lines.push(`${says(refund.seat, 'riprendi', 'riprende')} ${refund.amount === 1 ? '1 fiche non chiamata' : `${num(refund.amount)} fiches non chiamate`}`)
  pots.forEach((pot, i) => {
    const label = pots.length === 1 ? 'Piatto' : i === 0 ? 'Main pot' : `Side pot ${i}`
    const split = pot.winners.length > 1 ? ', diviso' : ''
    lines.push(`${label} (${num(pot.amount)})${split}: ${pot.winners.map((w) => `${says(w.seat, 'vinci', 'vince')} ${num(w.amount)}`).join(', ')}`)
  })
  const taken = rake.reduce((sum, amount) => sum + amount, 0)
  if (taken > 0) lines.push(`Rake: la sala trattiene ${taken === 1 ? '1 fiche' : `${num(taken)} fiches`}`)
  return lines
}

/** Traduce il testo digitato in un'azione; che sia legale lo decide il motore. */
export function parseAction(text: string, view: PlayerView): Action {
  const [, key, amount] = /^([fkca]|[br](?= ))(?: +(\d+))?$/.exec(text.trim().toLowerCase()) ?? []
  const { raise, callAmount, canCheck } = view.legal!
  if ((key === 'b' || key === 'r') && amount) return { type: key === 'b' ? 'bet' : 'raise', to: Number(amount) }
  if (!amount) {
    if (key === 'f') return { type: 'fold' }
    if (key === 'k') return { type: 'check' }
    if (key === 'c') return { type: 'call' }
    if (key === 'a') {
      if (raise) return { type: raise.type, to: raise.max }
      if (!canCheck && callAmount === view.seats[view.seat].stack) return { type: 'call' }
      throw new Error(`All-in non possibile adesso: puoi solo fare ${canCheck ? 'check' : 'call o fold'}`)
    }
  }
  throw new Error(HELP)
}
