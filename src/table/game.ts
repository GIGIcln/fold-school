import { assignProfiles, type ProfileId } from '../bots/profiles.ts'
import type { Verdict } from '../coach/judge.ts'
import type { Action, HandState } from '../engine/hand.ts'
import { NOT_SEEN, type Seen } from './observe.ts'
import * as cash from './session.ts'
import type { HandRecord } from './session.ts'
import { act, deal, PRIZES, recordTournament, resumeTournament, type Place, type SavedTournament } from './tournament.ts'

/** A che punto è il torneo: chi è uscito e dove è arrivato, in ordine di posto. */
export interface Standing {
  players: { id: string; place: Place | null }[]
  /** Il mio piazzamento, quando il torneo è finito. */
  place: Place | null
}

/** Quello che il tavolo sa fare allo stesso modo nel cash e nei tornei. I posti sono quelli della mano in corso. */
export interface Game {
  readonly hand: HandState | null
  readonly handNumber: number
  readonly actions: Action[]
  readonly profiles: (ProfileId | null)[]
  readonly showProfiles: boolean
  /** Tutti gli avversari, anche quelli già usciti. */
  readonly bots: { id: string; profile: ProfileId }[]
  /** Quante volte ognuno era entrato e aveva rilanciato, prima di sedermi adesso. */
  readonly seen: Record<string, Seen>
  /** Solo nei tornei, come `standing`. */
  readonly prizes?: number[]
  readonly standing: Standing | null
  /** Risultato della sessione e rake; zero nei tornei, dove le fiches non sono soldi. */
  readonly bought: number
  readonly rakePaid: number
  next(): void
  act(action: Action): void
  rebuy(): void
  record(id: string, at: string, verdicts: Verdict[]): HandRecord
  /** Lo stato da salvare dopo la mano: null se il torneo è finito, niente nel cash. */
  save(seen: Record<string, Seen>): SavedTournament | null | undefined
}

export function cashGame(seed: string, seats: number, showProfiles: boolean): Game {
  let session = cash.createSession(seed, seats)
  const { players, profiles } = session
  return {
    get hand() { return session.hand },
    get handNumber() { return session.handNumber },
    get actions() { return session.actions },
    profiles, showProfiles,
    bots: players.flatMap(({ id }, seat) => (profiles[seat] ? [{ id, profile: profiles[seat] }] : [])),
    seen: Object.fromEntries(players.map(({ id }) => [id, NOT_SEEN])),
    standing: null,
    get bought() { return session.buyIns * cash.BUY_IN },
    get rakePaid() { return session.rakePaid },
    next() { session = cash.nextHand(session) },
    act(action) { session = cash.act(session, action) },
    rebuy() { session = cash.rebuy(session) },
    record: (id, at, verdicts) => cash.record(session, id, at, showProfiles, verdicts),
    save: () => undefined,
  }
}

/** `seed` è del mazzo e non si salva mai: i profili nascono da un altro. */
export function tournamentGame(saved: SavedTournament, seed: string): Game {
  const { profileSeed, showProfiles } = saved
  let tournament = resumeTournament(saved, seed)
  const assigned = assignProfiles(profileSeed, saved.players.length)
  const profileOf = new Map(saved.players.map(({ id }, seat) => [id, assigned[seat]]))
  const profiles = () => (tournament.hand ? tournament.hand.seats.map(({ id }) => profileOf.get(id)!) : [])
  return {
    get hand() { return tournament.hand },
    get handNumber() { return tournament.handNumber },
    get actions() { return tournament.actions },
    get profiles() { return profiles() },
    showProfiles,
    bots: saved.players.flatMap(({ id }, seat) => (assigned[seat] ? [{ id, profile: assigned[seat] }] : [])),
    seen: Object.fromEntries(saved.players.map(({ id }, seat) => [id, saved.seen[seat]])),
    prizes: PRIZES,
    get standing() {
      return { players: tournament.players.map(({ id, place }) => ({ id, place: place ?? null })), place: tournament.place }
    },
    bought: 0,
    rakePaid: 0,
    next() { tournament = deal(tournament) },
    act(action) { tournament = act(tournament, action) },
    rebuy() { throw new Error('Nei tornei non si ricompra') },
    record: (id, at, verdicts) => recordTournament(tournament, id, at, showProfiles ? profiles() : undefined, verdicts),
    save(seen) {
      const { id, handNumber, lastBig, players, place } = tournament
      return place ? null : { id, handNumber, lastBig, players, profileSeed, showProfiles, seen: players.map((player) => seen[player.id]) }
    },
  }
}
