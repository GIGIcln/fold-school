import type { HandState } from '../src/engine/hand.ts'

export { play, setup } from '../src/course/stage.ts'

export const stacksOf = (state: HandState) => state.seats.map((seat) => seat.stack)
