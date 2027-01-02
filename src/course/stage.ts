import { fullDeck, parseCards } from '../engine/cards.ts'
import { applyAction, createHand, type Action, type HandState } from '../engine/hand.ts'
import type { RakeRule } from '../engine/rake.ts'

export interface Setup {
  stacks: number[]
  button?: number
  blinds?: [number, number]
  /** Carte coperte per posto, es. "As Ad". Chi manca riceve carte a caso non usate. */
  holes?: string[]
  board?: string
  names?: string[]
  rake?: RakeRule
  ante?: number
  deadSmall?: true
}

/** Prepara una mano con carte scelte, rispettando l'ordine di distribuzione vero. */
export function setup({ stacks, button = 0, blinds = [50, 100], holes = [], board = '', names = [], rake, ante, deadSmall }: Setup): HandState {
  const n = stacks.length
  const known = parseCards([...holes, board].join(' '))
  const spare = fullDeck().filter((card) => !known.includes(card))
  const hole = stacks.map((_, seat) => (holes[seat] ? parseCards(holes[seat]) : [spare.pop()!, spare.pop()!]))
  const community = parseCards(board)
  while (community.length < 5) community.push(spare.pop()!)
  const deck: number[] = []
  for (const round of [0, 1]) for (let i = 1; i <= n; i++) deck.push(hole[(button + i) % n][round])
  deck.push(spare.pop()!, ...community.slice(0, 3), spare.pop()!, community[3], spare.pop()!, community[4])
  deck.push(...spare) // il resto del mazzo, mai usato
  return createHand({
    players: stacks.map((stack, seat) => ({ id: names[seat] ?? `P${seat}`, stack })),
    button, smallBlind: blinds[0], bigBlind: blinds[1], deck, rake, ante, deadSmall,
  })
}

/** Azioni abbreviate: f fold, k check, c call, "b300" bet a 300, "r600" raise a 600. */
export function play(state: HandState, script: string): HandState {
  for (const step of script.split(/\s+/).filter(Boolean)) {
    const to = Number(step.slice(1))
    const action: Action =
      step === 'f' ? { type: 'fold' } : step === 'k' ? { type: 'check' } : step === 'c' ? { type: 'call' }
      : { type: step[0] === 'b' ? 'bet' : 'raise', to }
    state = applyAction(state, action)
  }
  return state
}
