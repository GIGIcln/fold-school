import type { PlayerView } from '../engine/view.ts'
import { callTerms } from '../math/odds.ts'

/** Posti tra il big blind e il bottone, per numero di giocatori. */
const MIDDLE: Record<number, string[]> = {
  2: [], 3: [],
  4: ['UTG'],
  5: ['UTG', 'CO'],
  6: ['UTG', 'HJ', 'CO'],
  7: ['UTG', 'LJ', 'HJ', 'CO'],
  8: ['UTG', 'UTG+1', 'LJ', 'HJ', 'CO'],
  9: ['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO'],
}

/** Senza small blind i nomi sono quelli di un tavolo con un posto in più: manca solo SB. */
export function positionName(seat: number, button: number, seatCount: number, deadSmall = false): string {
  const names = seatCount === 2 ? ['BTN/SB', 'BB']
    : deadSmall ? ['BTN', 'BB', ...MIDDLE[seatCount + 1]] : ['BTN', 'SB', 'BB', ...MIDDLE[seatCount]]
  return names[(seat - button + seatCount) % seatCount]
}

/** Importi rapidi per puntare o rilanciare: tutti legali, senza doppioni. */
export function betSizes(view: PlayerView): { label: string; to: number }[] {
  const { raise, callAmount } = view.legal!
  if (!raise) return []
  const potAfterCall = view.pot + callAmount
  const fraction = (part: number) => view.currentBet + Math.round(potAfterCall * part)
  const sizes = [
    { label: 'Minimo', to: raise.min }, { label: '½ piatto', to: fraction(0.5) }, { label: 'Piatto', to: fraction(1) },
  ].filter(({ to }, i, all) => to >= raise.min && to < raise.max && all.findIndex((s) => s.to === to) === i)
  return [...sizes, { label: 'All-in', to: raise.max }]
}

/** Le mosse possibili e che cosa comportano: fatti, non consigli. */
export function moveFacts(view: PlayerView): string[] {
  const { canCheck, callAmount, raise } = view.legal!
  const me = view.seats[view.seat]
  const paid = me.total + me.ante
  const facts: string[] = []

  if (canCheck) facts.push('Check: passi la parola senza mettere fiches.')
  else {
    facts.push(`Fold: lasci la mano. ${
      paid === 0 ? 'Non hai messo fiches, quindi non perdi niente.'
      : paid === 1 ? 'La fiche che hai già messo resta nel piatto.'
      : `Le ${paid} fiches che hai già messo restano nel piatto.`}`)
    const { pot, call } = callTerms(view.seats, view.seat, callAmount)
    facts.push([
      `Call: aggiungi ${callAmount}${callAmount === me.stack ? ' e sei all-in' : ''}.`,
      pot < view.pot && `In palio per te ci sono ${pot} fiches su ${view.pot}, oltre a quelle che aggiungi.`,
      call < callAmount && `Rischi solo ${call}, il resto ti torna indietro.`,
    ].filter(Boolean).join(' '))
  }

  if (raise) {
    const range = raise.min === raise.max ? `${raise.max}, cioè all-in` : null
    facts.push(raise.type === 'bet'
      ? `Bet: punti ${range ?? `da ${raise.min} a ${raise.max}`}.`
      : `Raise: porti la tua puntata a un totale ${range ? `di ${range}` : `tra ${raise.min} e ${raise.max}`}.`)
  } else facts.push(`${view.currentBet ? 'Raise' : 'Bet'} non possibile: ${whyNoRaise(view)}`)
  return facts
}

function whyNoRaise(view: PlayerView): string {
  const me = view.seats[view.seat]
  if (!view.seats.some((s, seat) => seat !== view.seat && !s.folded && !s.allIn)) return 'nessun altro ha fiches per rispondere.'
  if (me.committed + me.stack <= view.currentBet) return 'le tue fiches non superano la puntata da chiamare.'
  return 'hai già parlato e l’ultimo all-in era più piccolo di un rilancio pieno. Puoi solo chiamare o foldare.'
}
