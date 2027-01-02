import { legalActions, type Action, type HandState } from '../src/engine/hand.ts'
import type { Rng } from '../src/engine/rng.ts'

export { play, setup } from '../src/course/stage.ts'

export const stacksOf = (state: HandState) => state.seats.map((seat) => seat.stack)

export function randomAction(state: HandState, rng: Rng): Action {
  const legal = legalActions(state)
  const roll = rng.next()
  if (legal.raise && roll < 0.3) {
    const { type, min, max } = legal.raise
    const to = rng.next() < 0.3 ? max : rng.next() < 0.5 ? min : min + rng.int(max - min + 1)
    return { type, to }
  }
  if (legal.canCheck) return { type: 'check' }
  return roll < 0.5 ? { type: 'fold' } : { type: 'call' }
}
