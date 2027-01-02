import type { Verdict } from '../coach/judge.ts'
import { applyAction, createHand, type Action, type HandState } from '../engine/hand.ts'
import { createRng, shuffledDeck } from '../engine/rng.ts'
import { NOT_SEEN, type Seen } from './observe.ts'
import { BOT_NAMES, HERO, type HandRecord } from './session.ts'

export const START = 10_000
export const HANDS_PER_LEVEL = 10
const NAMES = ['Tu', ...BOT_NAMES]
export const SEATS = NAMES.length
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
  /** Tutti, in ordine di posto; chi è stato eliminato ha 0 fiches. Il piazzamento c'è appena è deciso. */
  players: { id: string; stack: number; place?: Place }[]
  /** Chi ha pagato l'ultimo big blind, anche se poi è uscito. All'inizio è sorteggiato. */
  lastBig: string
  hand: HandState | null
  actions: Action[]
  /** Il mio, quando il torneo è finito. */
  place: Place | null
}

/**
 * Quello che serve per riprendere un torneo dall'ultima mano finita. Il seed del mazzo non c'è: le carte di domani
 * non stanno sul disco. Da `profileSeed` si ricavano i profili, quindi non deve mai arrivare allo stato dell'interfaccia.
 */
export interface SavedTournament {
  id: string
  /** Mani finite. */
  handNumber: number
  lastBig: string
  players: Tournament['players']
  profileSeed: string
  showProfiles: boolean
  /** Come `players`, per posto. */
  seen: Seen[]
}

/** Livello della mano numero `hand`, tutti e due da 1. */
export const levelOf = (hand: number): number => Math.min(LEVELS.length, Math.ceil(hand / HANDS_PER_LEVEL))
/** Tra quante mani salgono i bui, da 1; null all'ultimo livello. */
export const handsToNextLevel = (hand: number): number | null =>
  (levelOf(hand) === LEVELS.length ? null : levelOf(hand) * HANDS_PER_LEVEL + 1 - hand)

export function createTournament(id: string, seed: string): Tournament {
  const players = NAMES.map((name) => ({ id: name, stack: START }))
  const lastBig = players[createRng(`${seed}/bottone`).int(players.length)].id
  return { id, seed, handNumber: 0, players, lastBig, hand: null, actions: [], place: null }
}

/** Un torneo nuovo, già nella forma in cui si salva. I due seed sono a caso e diversi tra loro. */
export function newTournament(id: string, seed: string, profileSeed: string, showProfiles: boolean): SavedTournament {
  const { handNumber, lastBig, players } = createTournament(id, seed)
  return { id, handNumber, lastBig, players, profileSeed, showProfiles, seen: players.map(() => NOT_SEEN) }
}

/** `seed`: nuovo a ogni ripresa, così la mano interrotta si ridistribuisce con altre carte. */
export const resumeTournament = ({ id, handNumber, lastBig, players }: SavedTournament, seed: string): Tournament =>
  ({ id, seed, handNumber, lastBig, players, hand: null, actions: [], place: null })

const isInt = (value: unknown, min: number, max: number) => Number.isInteger(value) && (value as number) >= min && (value as number) <= max
const isSeen = (seen: Seen) => isInt(seen.hands, 0, 1e6) && isInt(seen.entered, 0, seen.hands) && isInt(seen.raised, 0, seen.entered)
const isPlace = (place: Place | undefined): place is Place => place !== undefined && isInt(place.from, 2, NAMES.length) && isInt(place.to, place.from, NAMES.length)

/** Un torneo in sospeso con cui si può davvero continuare, senza i campi che non si conoscono; altrimenti null. */
export function parseTournament(value: unknown): SavedTournament | null {
  try {
    const { id, handNumber, lastBig, players, profileSeed, showProfiles, seen } = value as SavedTournament
    const valid = typeof id === 'string' && id !== '' && typeof profileSeed === 'string' && profileSeed !== '' && typeof showProfiles === 'boolean'
      && isInt(handNumber, 0, 1e6) && NAMES.includes(lastBig)
      && players.length === NAMES.length && players.every((p, seat) => p.id === NAMES[seat] && isInt(p.stack, 0, START * NAMES.length)
        && (p.stack > 0 ? p.place === undefined : isPlace(p.place)))
      && players.reduce((sum, { stack }) => sum + stack, 0) === START * NAMES.length
      && players[HERO].stack > 0 && players.filter(({ stack }) => stack > 0).length > 1
      && seen.length === NAMES.length && seen.every(isSeen)
    return valid ? {
      id, handNumber, lastBig, profileSeed, showProfiles,
      players: players.map(({ id: name, stack, place }) => ({ id: name, stack, ...(place && { place: { from: place.from, to: place.to } }) })),
      seen: seen.map(({ hands, entered, raised }) => ({ hands, entered, raised })),
    } : null
  } catch {
    return null
  }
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

/** A mano finita riporta gli stack ai giocatori, segna chi è uscito e, se sono uscito o sono rimasto solo, chiude il torneo. */
function settle(tournament: Tournament): Tournament {
  const { seats, config, toAct } = tournament.hand!
  if (toAct !== null) return tournament
  const after = handPlaces(config.players, seats)
  const ended = new Map(seats.map(({ id, stack }, seat) => [id, { stack, place: after[seat] }]))
  return {
    ...tournament,
    players: tournament.players.map((player) => {
      const now = ended.get(player.id)
      if (!now) return player // già eliminato
      return { id: player.id, stack: now.stack, ...(now.place && { place: now.place }) }
    }),
    // Finché gioco sono sempre il primo posto della mano.
    place: after[HERO],
  }
}

/** I piazzamenti di chi ha giocato una mano finita. Chi era già uscito è arrivato dietro a tutti, quindi sono quelli del torneo. */
export const handPlaces = (players: { stack: number }[], seats: { stack: number; ante: number }[]): (Place | null)[] =>
  places(players.map(({ stack }, seat) => stack - seats[seat].ante), seats.map(({ stack }) => stack))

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

/** "7°", o "3°-4°" se il posto è diviso. */
export const placeText = ({ from, to }: Place): string => (from === to ? `${from}°` : `${from}°-${to}°`)

/** Quanto vale un piazzamento, su cento; un posto diviso divide anche i premi. */
export function prizeOf({ from, to }: Place, prizes = PRIZES): number {
  return prizes.slice(from - 1, to).reduce((sum, prize) => sum + prize, 0) / (to - from + 1)
}

/** La mano appena finita, da salvare. `profiles`, per posto della mano, solo se l'utente li vede. */
export function recordTournament({ id: tournament, handNumber, hand, actions }: Tournament, id: string, at: string, profiles: HandRecord['profiles'], verdicts: Verdict[]): HandRecord {
  if (!hand?.result) throw new Error('La mano non è ancora finita')
  const { config } = hand
  return {
    id, at, ...config, players: config.players.map(({ id: name, stack }) => ({ id: name, stack })),
    tournament: { id: tournament, hand: handNumber, level: levelOf(handNumber), out: NAMES.length - config.players.length },
    ...(profiles && { profiles }), actions, ...(verdicts.length > 0 && { verdicts }),
  }
}
