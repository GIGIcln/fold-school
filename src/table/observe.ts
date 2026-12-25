import type { HandEvent } from '../engine/hand.ts'

/** Che cosa ha fatto un posto prima del flop, contato dalle mosse che vedono tutti. */
export interface Seen {
  hands: number
  /** Mani in cui ha messo fiches per scelta: call o raise, non i bui. */
  entered: number
  raised: number
}

export const NOT_SEEN: Seen = { hands: 0, entered: 0, raised: 0 }
/** Sotto questa soglia le percentuali ingannano: una scelta di progetto. */
export const ENOUGH_HANDS = 20

/** Aggiunge una mano ai conti di ogni posto. Legge solo il registro: il profilo qui non arriva. */
export function observe(seen: Seen[], log: HandEvent[]): Seen[] {
  return seen.map(({ hands, entered, raised }, seat) => {
    const moves = log.flatMap((e) => (e.type === 'action' && e.street === 'preflop' && e.seat === seat ? [e.action] : []))
    const raises = moves.includes('raise')
    return { hands: hands + 1, entered: entered + Number(raises || moves.includes('call')), raised: raised + Number(raises) }
  })
}

export function ratesText({ hands, entered, raised }: Seen): string {
  if (hands === 0) return 'Nessuna mano finita.'
  if (hands < ENOUGH_HANDS) return `Entra ${entered} su ${hands}, rilancia ${raised} su ${hands}.`
  return `Entra ${rate(entered, hands)}, rilancia ${rate(raised, hands)}, su ${hands} mani.`
}

/** Quante volte su `hands`: in percentuale solo quando le mani bastano. */
export const rate = (times: number, hands: number): string => (hands < ENOUGH_HANDS ? String(times) : `${Math.round((times / hands) * 100)}%`)

/** L'avviso da mostrare finché le mani sono poche; null quando bastano. */
export const fewHands = (seen: Seen[]): string | null =>
  (seen.some(({ hands }) => hands < ENOUGH_HANDS) ? `Sono poche mani per farsi un’idea: ne servono almeno ${ENOUGH_HANDS}. Per distinguere una roccia da un solido anche 60.` : null)
