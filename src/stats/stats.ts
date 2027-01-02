import { TABLE_PER_100 } from '../bots/profiles.ts'
import { TOPICS, type Topic } from '../coach/advise.ts'
import type { Verdict } from '../coach/judge.ts'
import type { PlayerView } from '../engine/view.ts'
import { NOT_SEEN, observe, type Seen } from '../table/observe.ts'
import { heroRake, type TournamentTag } from '../table/session.ts'
import { PRIZES, prizeOf, type Place } from '../table/tournament.ts'

/** Che cosa resta di una mano giocata, per i conti. */
export interface HandFacts {
  /** Fiches vinte o perse. */
  net: number
  /** Rake dei piatti che ho vinto. */
  rake: number
  entered: boolean
  raised: boolean
  verdicts: Verdict[]
  /** Solo nei tornei: `place` è il mio piazzamento, se il torneo è finito con questa mano. */
  tournament?: TournamentTag & { bigBlind: number; place: Place | null }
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

/** Un argomento nei tornei. I punti di montepremi e i big blind non si sommano: sono due misure diverse. */
export interface TournamentTopic extends Pick<TopicStats, 'topic' | 'decisions' | 'errors' | 'uncosted'> {
  /** Punti di montepremi, su 100. */
  points: number
  /** Le fiches, in big blind della mano: a livelli diversi non valgono lo stesso. */
  bigBlinds: number
}

export interface TournamentStats {
  /** I piazzamenti dei tornei finiti, dal primo giocato. */
  places: Place[]
  abandoned: number
  /** Premio medio, su 100; 0 senza tornei finiti. */
  prize: number
  /** Quanto la sola fortuna può spostare quella media, circa 19 volte su 20, a chi gioca alla pari. */
  margin: number
  topics: TournamentTopic[]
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
/** Con meno tornei la media dei premi dice quasi solo la fortuna: una scelta nostra. */
export const ENOUGH_TOURNAMENTS = 50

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
    topics: byTopic(verdicts, ({ cost }) => cost).map(({ errors, costs, ...row }) => ({ ...row, errors, cost: sum(costs), uncosted: errors - costs.length })),
  }
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)

/** Decisioni ed errori degli argomenti incontrati; `costs` ha i soli costi che si conoscono. */
function byTopic<V extends Verdict, C>(verdicts: V[], costOf: (verdict: V) => C | null) {
  return TOPICS.flatMap((topic) => {
    const mine = verdicts.filter((verdict) => verdict.topic === topic)
    const errors = mine.filter(({ grade }) => grade === 'errore')
    return mine.length === 0 ? [] : [{
      topic, decisions: mine.length, errors: errors.length, costs: errors.flatMap((verdict) => costOf(verdict) ?? []),
    }]
  })
}

/**
 * I conti dei tornei. Le mani del cash si ignorano. `suspended`: quello che si può ancora riprendere, che non è abbandonato;
 * le sue mani oltre quelle salvate si rigiocheranno, quindi non contano.
 */
export function tournamentStats(hands: HandFacts[], suspended: { id: string; handNumber: number } | null): TournamentStats {
  const mine = hands.flatMap(({ tournament, verdicts }) =>
    (tournament && !(tournament.id === suspended?.id && tournament.hand > suspended.handNumber) ? [{ ...tournament, verdicts }] : []))
  const ends = new Map<string, Place | null>()
  for (const { id, place } of mine) ends.set(id, ends.get(id) ?? place)
  const places = [...ends.values()].filter((place) => place !== null)
  const abandoned = [...ends].filter(([id, place]) => place === null && id !== suspended?.id).length
  const verdicts = mine.flatMap(({ bigBlind, verdicts: list }) => list.map((verdict) => ({ ...verdict, bigBlind })))
  return {
    places, abandoned,
    prize: places.length ? sum(places.map((place) => prizeOf(place))) / places.length : 0,
    margin: places.length ? 2 * PRIZE_DEVIATION / Math.sqrt(places.length) : 0,
    topics: byTopic(verdicts, ({ cost, unit, bigBlind }) => (cost === null ? null : unit ? { points: cost, bigBlinds: 0 } : { points: 0, bigBlinds: cost / bigBlind }))
      .map(({ errors, costs, ...row }) => ({
        ...row, errors, points: sum(costs.map(({ points }) => points)), bigBlinds: sum(costs.map(({ bigBlinds }) => bigBlinds)), uncosted: errors - costs.length,
      })),
  }
}

const SEATS = 9
/** Il premio medio di chi gioca alla pari con gli altri, e quanto se ne scosta un torneo solo. */
export const EVEN_PRIZE = sum(PRIZES) / SEATS
const PRIZE_DEVIATION = Math.sqrt(sum(PRIZES.map((prize) => prize ** 2)) / SEATS - EVEN_PRIZE ** 2)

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
export const weakPoints = <T extends Pick<TopicStats, 'decisions' | 'errors'>>(topics: T[]): T[] =>
  topics.filter(({ decisions, errors }) => decisions >= ENOUGH_DECISIONS && errors * 100 >= WEAK_PERCENT * decisions)
    .sort((a, b) => b.errors / b.decisions - a.errors / a.decisions)
