import { TABLE_PER_100 } from '../bots/profiles.ts'
import { TOPICS, type Topic } from '../coach/advise.ts'
import type { Verdict } from '../coach/judge.ts'
import type { PlayerView } from '../engine/view.ts'
import { NOT_SEEN, observe, type Seen } from '../table/observe.ts'
import { heroRake } from '../table/session.ts'

/** Che cosa resta di una mano giocata, per i conti. */
export interface HandFacts {
  /** Fiches vinte o perse. */
  net: number
  /** Rake dei piatti che ho vinto. */
  rake: number
  entered: boolean
  raised: boolean
  verdicts: Verdict[]
}

export interface TopicStats {
  topic: Topic
  decisions: number
  errors: number
  /** Fiches perse in media con gli errori di cui si conosce il costo. */
  cost: number
  /** Errori il cui costo non si può calcolare. */
  uncosted: number
}

export interface Stats {
  net: number
  rake: number
  /** Quanto le sole carte possono spostare il risultato, circa 19 volte su 20. */
  margin: number
  seen: Seen
  /** Solo gli argomenti incontrati. */
  topics: TopicStats[]
}

export const TOPIC_INFO: Record<Topic, { name: string; lesson: string }> = {
  'preflop-apertura': { name: 'Entrare per primo o dopo un limp', lesson: 'preflop' },
  'preflop-risposta': { name: 'Rispondere a un raise preflop', lesson: 'preflop' },
  'difesa-bb': { name: 'Difesa del big blind', lesson: 'preflop' },
  prezzo: { name: 'Prezzo di un call', lesson: 'matematica' },
  draw: { name: 'Draw', lesson: 'matematica' },
  valore: { name: 'Puntare per valore', lesson: 'postflop' },
  bluff: { name: 'Bluff', lesson: 'postflop' },
  'push-fold': { name: 'Giocare con pochi big blind', lesson: 'tornei' },
}

/** Un argomento è un punto debole da queste soglie in su: sono una scelta nostra. */
export const ENOUGH_DECISIONS = 10
export const WEAK_PERCENT = 30

/** `view`: la mano finita, vista dal mio posto. */
export function factsOf(view: PlayerView, net: number, verdicts: Verdict[]): HandFacts {
  const [{ entered, raised }] = observe([NOT_SEEN], view.log)
  return { net, rake: heroRake(view), entered: entered > 0, raised: raised > 0, verdicts }
}

export function stats(hands: HandFacts[]): Stats {
  const count = (test: (hand: HandFacts) => boolean) => hands.filter(test).length
  const net = hands.reduce((sum, hand) => sum + hand.net, 0)
  const verdicts = hands.flatMap((hand) => hand.verdicts)
  return {
    net,
    rake: hands.reduce((sum, hand) => sum + hand.rake, 0),
    margin: margin(hands.map((hand) => hand.net)),
    seen: { hands: hands.length, entered: count((hand) => hand.entered), raised: count((hand) => hand.raised) },
    topics: TOPICS.flatMap((topic) => {
      const mine = verdicts.filter((verdict) => verdict.topic === topic)
      const errors = mine.filter(({ grade }) => grade === 'errore')
      return mine.length === 0 ? [] : [{
        topic, decisions: mine.length, errors: errors.length,
        cost: errors.reduce((sum, { cost }) => sum + (cost ?? 0), 0), uncosted: errors.filter(({ cost }) => cost === null).length,
      }]
    }),
  }
}

/**
 * Due scarti tipo della somma. Con poche mani, o con tanti fold, lo scarto delle mie mani inganna: sembra piccolo finché
 * non arriva un piatto grande. Per questo non scende mai sotto quello misurato al tavolo tra bot.
 */
function margin(nets: number[]): number {
  if (nets.length === 0) return 0
  const mean = nets.reduce((a, b) => a + b, 0) / nets.length
  const own = Math.sqrt(nets.reduce((sum, net) => sum + (net - mean) ** 2, 0) / Math.max(1, nets.length - 1))
  return 2 * Math.max(own, TABLE_PER_100.deviation / 10) * Math.sqrt(nets.length)
}

/** Gli argomenti su cui lavorare, da quello con più errori in proporzione. */
export const weakPoints = (topics: TopicStats[]): TopicStats[] =>
  topics.filter(({ decisions, errors }) => decisions >= ENOUGH_DECISIONS && errors * 100 >= WEAK_PERCENT * decisions)
    .sort((a, b) => b.errors / b.decisions - a.errors / a.decisions)
