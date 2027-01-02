import { assignProfiles, type ProfileId } from '../bots/profiles.ts'
import type { Verdict } from '../coach/judge.ts'
import type { Card } from '../engine/cards.ts'
import { applyAction, createHand, type Action, type HandState } from '../engine/hand.ts'
import type { RakeRule } from '../engine/rake.ts'
import { createRng, shuffledDeck } from '../engine/rng.ts'

export const HERO = 0
export const BUY_IN = 200
export const BLINDS = { smallBlind: 1, bigBlind: 2 }
/** Come i 2/5 di Mendrisio nel 2023: 5%, massimo 5 big blind. */
export const RAKE: RakeRule = { percent: 5, cap: 10 }
export const BOT_NAMES = ['Ada', 'Bruno', 'Carla', 'Dino', 'Elsa', 'Fabio', 'Gina', 'Ugo']

/** Una sessione cash: quello che resta tra una mano e l'altra e la mano in corso. */
export interface Session {
  seed: string
  players: { id: string; stack: number }[]
  /** Come gioca ogni posto, per tutta la sessione; null al mio. */
  profiles: (ProfileId | null)[]
  /** Bottone della prossima mano. */
  nextButton: number
  handNumber: number
  /** Quante volte ho comprato fiches, compresa la prima. */
  buyIns: number
  /** Fiches trattenute dalla sala sui piatti che ho vinto. */
  rakePaid: number
  hand: HandState | null
  actions: Action[]
}

/** Di che torneo è una mano, e a che punto era. */
export interface TournamentTag {
  id: string
  /** Numero della mano nel torneo, da 1. */
  hand: number
  /** Livello dei bui, da 1. */
  level: number
  /** Quanti erano già stati eliminati. */
  out: number
}

/** Tutto quello che serve per rigiocare una mano identica. */
export interface HandRecord {
  id: string
  at: string
  players: { id: string; stack: number }[]
  button: number
  smallBlind: number
  bigBlind: number
  deck: Card[]
  /** Manca nelle mani giocate prima di F3: allora il rake non c'era. */
  rake?: RakeRule
  /** Solo nei tornei, come i due che seguono. */
  ante?: number
  deadSmall?: true
  tournament?: TournamentTag
  /** Come giocava ogni posto, null al mio. Manca nelle mani vecchie e in quelle giocate a profili nascosti. */
  profiles?: (ProfileId | null)[]
  actions: Action[]
  /** Che cosa pensava il coach delle mie mosse. Manca nelle mani giocate prima che ci fosse. */
  verdicts?: Verdict[]
}

export function createSession(seed: string, seats: number): Session {
  if (!Number.isInteger(seats) || seats < 2 || seats > 9) throw new Error('Servono da 2 a 9 posti')
  return {
    seed,
    players: ['Tu', ...BOT_NAMES.slice(0, seats - 1)].map((id) => ({ id, stack: BUY_IN })),
    profiles: assignProfiles(seed, seats),
    nextButton: createRng(`${seed}/bottone`).int(seats),
    handNumber: 0,
    buyIns: 1,
    rakePaid: 0,
    hand: null,
    actions: [],
  }
}

const inProgress = (session: Session) => session.hand !== null && session.hand.toAct !== null

/** Distribuisce la mano successiva. I bot rimasti senza fiches ricomprano da soli. */
export function nextHand(session: Session): Session {
  if (inProgress(session)) throw new Error('La mano non è ancora finita')
  if (session.players[HERO].stack === 0) throw new Error('Hai finito le fiches: ricompra per continuare')
  const players = session.players.map((p) => ({ ...p, stack: p.stack || BUY_IN }))
  const button = session.nextButton
  const hand = createHand({ players, button, ...BLINDS, rake: RAKE, deck: shuffledDeck(`${session.seed}/${session.handNumber}`) })
  return settle({
    ...session, players, hand, actions: [], nextButton: (button + 1) % players.length, handNumber: session.handNumber + 1,
  })
}

export function act(session: Session, action: Action): Session {
  return settle({ ...session, hand: applyAction(session.hand!, action), actions: [...session.actions, action] })
}

export function rebuy(session: Session): Session {
  if (inProgress(session) || session.players[HERO].stack > 0) throw new Error('Puoi ricomprare solo quando hai finito le fiches')
  return {
    ...session,
    buyIns: session.buyIns + 1,
    players: session.players.map((p, seat) => (seat === HERO ? { ...p, stack: BUY_IN } : p)),
  }
}

/** Il rake della mano sui piatti che ho vinto; 0 finché non è finita. */
export function heroRake({ result }: Pick<HandState, 'result'>): number {
  if (!result) return 0
  return result.pots.reduce((sum, { winners }, i) => (winners.some(({ seat }) => seat === HERO) ? sum + result.rake[i] : sum), 0)
}

/** A mano finita riporta gli stack ai giocatori. */
function settle(session: Session): Session {
  if (inProgress(session)) return session
  return {
    ...session,
    players: session.hand!.seats.map(({ id, stack }) => ({ id, stack })),
    rakePaid: session.rakePaid + heroRake(session.hand!),
  }
}

/** `withProfiles`: solo se l'utente li vede, perché la mano passa dalla pagina prima di arrivare al disco. */
export function record(session: Session, id: string, at: string, withProfiles = false, verdicts: Verdict[] = []): HandRecord {
  if (!session.hand?.result) throw new Error('La mano non è ancora finita')
  return {
    id, at, ...session.hand.config, ...(withProfiles && { profiles: session.profiles }), actions: session.actions,
    ...(verdicts.length > 0 && { verdicts }),
  }
}

/** Rigioca una mano registrata; errore se non è valida o non arriva alla fine. */
export function replay({ players, button, smallBlind, bigBlind, deck, rake, ante, deadSmall, actions }: HandRecord): HandState {
  const config = { players, button, smallBlind, bigBlind, deck, ...(rake !== undefined && { rake }), ...(ante !== undefined && { ante }), ...(deadSmall && { deadSmall }) }
  const hand = actions.reduce(applyAction, createHand(config))
  if (!hand.result) throw new Error('La mano registrata non è completa')
  return hand
}
