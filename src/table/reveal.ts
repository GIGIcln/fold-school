import type { PlayerView } from '../engine/view.ts'

/**
 * Viste da mostrare in sequenza dopo una mossa: prima la mossa con le puntate ancora davanti
 * ai giocatori, poi una street alla volta, infine la situazione vera.
 */
export function revealSteps(before: PlayerView, after: PlayerView): PlayerView[] {
  const events = after.log.slice(before.log.length)
  const move = events[0]
  const showdown = after.result !== null && after.result.shown.length > 0
  if (move?.type !== 'action' || (events.length === 1 && !showdown)) return [after]

  const waiting = { toAct: null, legal: null, result: null }
  let step: PlayerView = {
    ...before,
    ...waiting,
    pot: before.pot + move.amount,
    currentBet: Math.max(before.currentBet, move.to),
    seats: before.seats.map((s, seat) => (seat !== move.seat ? s : {
      ...s, stack: s.stack - move.amount, committed: move.to, total: s.total + move.amount,
      folded: move.action === 'fold', allIn: move.allIn,
    })),
    log: [...before.log, move],
  }
  const steps = [step]
  for (const event of events.slice(1)) {
    if (event.type !== 'street') continue
    step = {
      ...step,
      street: event.street,
      board: [...step.board, ...event.cards],
      currentBet: 0,
      seats: step.seats.map((s) => ({ ...s, committed: 0 })),
      log: [...step.log, event],
    }
    steps.push(step)
  }
  // Se la mano continua, l'ultima vista intermedia coincide con quella vera.
  return after.result ? [...steps, after] : [...steps.slice(0, -1), after]
}
