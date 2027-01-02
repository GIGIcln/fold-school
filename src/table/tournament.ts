import { applyAction, createHand, type Action, type HandState } from '../engine/hand.ts'
import { createRng, shuffledDeck } from '../engine/rng.ts'
import { BOT_NAMES, HERO } from './session.ts'

const START = 10_000
const HANDS_PER_LEVEL = 10
/** Bui di ogni livello; l'ante è pari al big blind. Una scelta nostra, come la durata. */
export const LEVELS = ([
  [50, 100], [75, 150], [100, 200], [150, 300], [200, 400], [300, 600], [400, 800], [500, 1000],
  [700, 1400], [1000, 2000], [1500, 3000], [2000, 4000], [3000, 6000], [4000, 8000], [6000, 12_000], [10_000, 20_000],
] as const).map(([smallBlind, bigBlind]) => ({ smallBlind, bigBlind }))
/** Dal primo posto in giù, su cento. */
export const PRIZES = [50, 30, 20]

/** Un piazzamento; `from` e `to` sono diversi solo se il posto è diviso. */
export interface Place { from: number; to: number }

/** Un tavolo solo, senza ricompre. Finisce quando esco o quando resto solo. */
export interface Tournament {
  id: string
  seed: string
  /** Mani distribuite. */
  handNumber: number
  /** Tutti, in ordine di posto; chi è stato eliminato ha 0 fiches. */
  players: { id: string; stack: number }[]
  /** Chi ha pagato l'ultimo big blind, anche se poi è uscito. All'inizio è sorteggiato. */
  lastBig: string
  hand: HandState | null
  actions: Action[]
  /** Il mio, quando il torneo è finito. */
  place: Place | null
}

/** Livello della mano numero `hand`, tutti e due da 1. */
export const levelOf = (hand: number): number => Math.min(LEVELS.length, Math.ceil(hand / HANDS_PER_LEVEL))

export function createTournament(id: string, seed: string): Tournament {
  const players = ['Tu', ...BOT_NAMES].map((name) => ({ id: name, stack: START }))
  const lastBig = players[createRng(`${seed}/bottone`).int(players.length)].id
  return { id, seed, handNumber: 0, players, lastBig, hand: null, actions: [], place: null }
}

/**
 * Il big blind avanza sempre al prossimo giocatore rimasto; lo small blind lo paga chi l'aveva appena pagato, se c'è ancora.
 * Il bottone può capitare su un posto vuoto (TDA 34): per il motore è di chi siede prima, che parla per ultimo.
 */
function nextBlinds(players: Tournament['players'], lastBig: string) {
  const alive = players.filter(({ stack }) => stack > 0)
  const last = players.findIndex(({ id }) => id === lastBig)
  const big = alive.indexOf([...players.slice(last + 1), ...players.slice(0, last)].find(({ stack }) => stack > 0)!)
  const deadSmall = players[last].stack === 0 && alive.length > 2
  // In due il bottone è di chi non ha il big blind, chiunque fosse lo small blind di prima (TDA 36-C).
  const back = alive.length === 2 || deadSmall ? 1 : 2
  return { alive, big, button: (big - back + alive.length) % alive.length, deadSmall }
}

/** Distribuisce la mano successiva. */
export function deal(tournament: Tournament): Tournament {
  const { seed, handNumber, players, lastBig, hand, place } = tournament
  if (place) throw new Error('Il torneo è finito')
  if (hand && hand.toAct !== null) throw new Error('La mano non è ancora finita')
  const { alive, big, button, deadSmall } = nextBlinds(players, lastBig)
  const blinds = LEVELS[levelOf(handNumber + 1) - 1]
  return settle({
    ...tournament, handNumber: handNumber + 1, lastBig: alive[big].id, actions: [],
    hand: createHand({
      players: alive, button, ...blinds, ante: blinds.bigBlind, ...(deadSmall && { deadSmall }), deck: shuffledDeck(`${seed}/${handNumber}`),
    }),
  })
}

export function act(tournament: Tournament, action: Action): Tournament {
  return settle({ ...tournament, hand: applyAction(tournament.hand!, action), actions: [...tournament.actions, action] })
}

/** A mano finita riporta gli stack ai giocatori e, se sono uscito o sono rimasto solo, chiude il torneo. */
function settle(tournament: Tournament): Tournament {
  const { seats, config, toAct } = tournament.hand!
  if (toAct !== null) return tournament
  const stacks = new Map(seats.map(({ id, stack }) => [id, stack]))
  return {
    ...tournament,
    players: tournament.players.map(({ id }) => ({ id, stack: stacks.get(id) ?? 0 })),
    // Finché gioco sono sempre il primo posto della mano.
    place: places(config.players.map(({ stack }, seat) => stack - seats[seat].ante), seats.map(({ stack }) => stack))[HERO],
  }
}

/**
 * I piazzamenti dopo una mano: null a chi resta in gioco, il primo posto a chi resta solo.
 * Chi esce nella stessa mano si ordina per le fiches che aveva dopo l'ante (TDA 22); a parità divide, per scelta nostra.
 */
export function places(before: number[], after: number[]): (Place | null)[] {
  const left = after.filter((stack) => stack > 0).length
  const out = before.filter((_, seat) => after[seat] === 0)
  return after.map((stack, seat) => {
    if (stack > 0) return left === 1 ? { from: 1, to: 1 } : null
    const better = left + out.filter((chips) => chips > before[seat]).length
    return { from: better + 1, to: better + out.filter((chips) => chips === before[seat]).length }
  })
}

/** Quanto vale un piazzamento, su cento; un posto diviso divide anche i premi. */
export function prizeOf({ from, to }: Place, prizes = PRIZES): number {
  return prizes.slice(from - 1, to).reduce((sum, prize) => sum + prize, 0) / (to - from + 1)
}
