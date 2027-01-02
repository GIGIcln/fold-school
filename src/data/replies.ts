import type { Verdict } from '../coach/judge.ts'
import type { PlayerView } from '../engine/view.ts'
import type { TournamentTag } from '../table/session.ts'
import type { Progress } from './progress.ts'

export interface ProgressReply {
  progress: Omit<Progress, 'tournament'>
  /** Quello che si può dire del torneo in sospeso senza svelare chi sono gli altri. */
  tournament: Suspended | null
  /** Esercizi da ripassare oggi. */
  due: string[]
  notices: string[]
  dataDir: string
}

export interface Suspended {
  id: string
  /** La prossima mano da giocare, da 1. */
  hand: number
  /** Le mie fiches. */
  stack: number
  /** Quanti sono ancora in gioco, me compreso. */
  left: number
}

export interface PlayedHand {
  id: string
  at: string
  /** Fiches vinte o perse nella mano. */
  net: number
  view: PlayerView
  /** Solo nelle mani di torneo. */
  tournament?: TournamentTag
  /** I giudizi del coach; vuoto nelle mani vecchie. */
  verdicts: Verdict[]
}

export interface HandsReply {
  total: number
  /** Le più recenti, dalla più nuova. */
  hands: PlayedHand[]
}
