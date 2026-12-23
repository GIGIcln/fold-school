import type { PlayerView } from '../engine/view.ts'
import type { Progress } from './progress.ts'

export interface ProgressReply {
  progress: Progress
  /** Esercizi da ripassare oggi. */
  due: string[]
  notices: string[]
  dataDir: string
}

export interface PlayedHand {
  id: string
  at: string
  /** Fiches vinte o perse nella mano. */
  net: number
  view: PlayerView
}

export interface HandsReply {
  total: number
  /** Le più recenti, dalla più nuova. */
  hands: PlayedHand[]
}
