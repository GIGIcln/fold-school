import type { Verdict } from '../coach/judge.ts'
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
  /** I giudizi del coach; vuoto nelle mani vecchie. */
  verdicts: Verdict[]
}

export interface HandsReply {
  total: number
  /** Le più recenti, dalla più nuova. */
  hands: PlayedHand[]
}
