import type { Action } from '../engine/hand.ts'
import type { PlayerView } from '../engine/view.ts'
import { TOPICS, type Advice, type Move, type Topic } from './advise.ts'

const GRADES = ['buona', 'al limite', 'errore'] as const
const MOVES: Move[] = ['fold', 'check', 'call', 'bet', 'raise']
/** Un importo oltre il doppio, o sotto la metà, di quello consigliato non è più la stessa mossa. */
const FAR = 2
/** Oltre tante volte quello normale è un errore, anche se puntare andava bene. È una scelta nostra. */
export const TOO_BIG = 4

/** Il voto a una decisione. Nasce dal consiglio, prima di sapere come finisce la mano. */
export interface Verdict {
  /** Indice della mossa tra quelle della mano. */
  action: number
  topic: Topic
  grade: (typeof GRADES)[number]
  /** Fiches perse in media rispetto alla mossa giusta: 0 se non è un errore, null se non si può calcolare. */
  cost: number | null
  /** Nei tornei il costo può essere in punti di montepremi, su 100, invece che in fiches. */
  unit?: 'premio'
  /** L'errore è l'importo, molto più grande del normale. */
  tooBig?: true
  /** Che cosa consigliava il coach. */
  best: Move[]
}

export function judge({ best, okay, to, reach, numbers: { callEv }, prize, topic }: Advice, played: Action, action: number): Verdict {
  const verdict = (grade: Verdict['grade'], cost: number | null = 0): Verdict => ({ action, topic, grade, cost, best })
  // Si confrontano le fiches davvero in gioco.
  const [mine, normal] = 'to' in played && to !== null ? [Math.min(played.to, reach), Math.min(to, reach)] : [0, 0]
  if (mine > normal * TOO_BIG && [...best, ...okay].includes(played.type)) return { ...verdict('errore', null), tooBig: true }
  if (best.includes(played.type)) {
    const far = mine > normal * FAR || mine < normal / FAR
    return verdict(best.length > 1 || far ? 'al limite' : 'buona')
  }
  if (okay.includes(played.type)) return verdict('al limite')
  // Solo tra call e fold c'è un EV, e solo se dà ragione al consiglio.
  if (prize) {
    // Un raise più piccolo dell'all-in non è la mossa di cui si sa il valore.
    const same = played.type === prize.move && (prize.to === null || ('to' in played && played.to >= prize.to))
    const points = played.type === 'fold' ? prize.play - prize.fold : same ? prize.fold - prize.play : 0
    return points > 0 ? { ...verdict('errore', points), unit: 'premio' } : verdict('errore', null)
  }
  const lost = callEv === null ? 0 : played.type === 'fold' ? callEv : played.type === 'call' ? -callEv : 0
  return verdict('errore', lost > 0 ? lost : null)
}

/** Dove il risultato dice il contrario del giudizio; null se vanno d'accordo. */
export function contrast(verdicts: Verdict[], { seat, seats, result }: PlayerView): string | null {
  if (!result || verdicts.length === 0) return null
  const won = result.pots.flatMap(({ winners }) => winners).reduce((sum, w) => sum + (w.seat === seat ? w.amount : 0), 0)
  const net = won - seats[seat].total - seats[seat].ante
  const errors = verdicts.filter(({ grade }) => grade === 'errore').length
  if (net > 0 && errors) return `Hai vinto, ma ${errors === 1 ? 'una decisione era un errore' : `${errors} decisioni erano errori`}. Vincere non cambia il giudizio.`
  if (net >= 0 || errors || seats[seat].folded) return null
  if (verdicts.some(({ grade }) => grade !== 'buona')) return 'Nessun errore, risultato sfortunato.'
  return `${verdicts.length === 1 ? 'Decisione buona' : 'Decisioni buone'}, risultato sfortunato.`
}

/** Vero se sono i giudizi di una mano con `actions` mosse. */
export const isVerdicts = (value: unknown, actions: number): value is Verdict[] =>
  Array.isArray(value) && value.every((v) => typeof v === 'object' && v !== null
    && Number.isInteger(v.action) && v.action >= 0 && v.action < actions
    && TOPICS.includes(v.topic) && GRADES.includes(v.grade)
    && (v.cost === null || (Number.isFinite(v.cost) && v.cost >= 0))
    && (v.unit === undefined || v.unit === 'premio')
    && (v.tooBig === undefined || v.tooBig === true)
    && Array.isArray(v.best) && v.best.length > 0 && v.best.every((move: Move) => MOVES.includes(move)))
