import type { ProfileId } from '../bots/profiles.ts'
import { advise, type Advice, type Move } from '../coach/advise.ts'
import type { HandState } from '../engine/hand.ts'
import { viewFor, type PlayerView } from '../engine/view.ts'
import { BLINDS, RAKE } from '../table/session.ts'
import type { Exercise } from './exercises.ts'
import { play, setup } from './stage.ts'

const NAMES = ['Tu', 'Ada', 'Bruno', 'Carla', 'Dino', 'Elsa']

/** Il tavolo delle lezioni: sei posti, 200 fiches a testa, con il rake. Io sono al posto 0. */
export const table = (button: number, hole: string, board: string, script: string): HandState =>
  play(setup({ stacks: new Array(6).fill(200), button, blinds: [BLINDS.smallBlind, BLINDS.bigBlind], names: NAMES, holes: [hole], board, rake: RAKE }), script)

/** Io apro a 5 dal bottone e chiama solo Bruno, dal big blind: nel piatto ci sono 11 fiches. */
export const againstBruno = (hole: string, board: string, script = ''): HandState => table(0, hole, board, `f f f r5 f c ${script}`)
export const BRUNO = 2

/** Il consiglio del coach. `profiles`: quelli che si vedono, per posto. */
export function coach(state: HandState, profiles: Partial<Record<number, ProfileId>> = {}): { view: PlayerView; advice: Advice } {
  const view = viewFor(state, 0)
  return { view, advice: advise(view, view.seats.map((_, seat) => profiles[seat] ?? null)) }
}

/** Che cosa fai? Risponde il coach, così la lezione e il tavolo dicono la stessa cosa. */
export function whatNow(id: string, prompt: string, state: HandState, moves: Move[], why: (advice: Advice) => string, profiles?: Partial<Record<number, ProfileId>>): Exercise {
  const { view, advice } = coach(state, profiles)
  const to = advice.to ?? Math.round(view.pot / 2)
  const label: Record<Move, string> = { fold: 'Fold', check: 'Check', call: `Call ${view.legal!.callAmount}`, bet: `Bet ${to}`, raise: `Raise a ${to}` }
  return { id, kind: 'choice', prompt, scene: { view }, options: moves.map((move) => label[move]), answer: moves.indexOf(advice.best[0]), why: why(advice) }
}
