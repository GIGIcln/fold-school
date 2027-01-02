import { bigBlindSeat } from '../engine/blinds.ts'
import type { Card } from '../engine/cards.ts'
import { evaluate } from '../engine/evaluator.ts'
import { buildPots } from '../engine/pots.ts'
import type { Rng } from '../engine/rng.ts'
import type { PlayerView } from '../engine/view.ts'
import type { Combo } from '../math/equity.ts'
import { icm } from '../math/icm.ts'
import { places, prizeOf } from '../table/tournament.ts'

/** Un avversario che arriva in fondo, con le mani che può avere. */
export interface Rival { seat: number; range: Combo[] }

/** Premio atteso, in punti su 100, secondo come va. */
export interface PrizeEv {
  fold: number
  /** Se metto le fiches, in media. */
  play: number
  /** Se vinco tutto e se perdo tutto. */
  win: number
  lose: number
  /** Se divido tutto il piatto. */
  tie: number
  /** Equity con cui mettere le fiches vale quanto foldare. */
  required: number
  /** Scarto che la simulazione supera circa una volta su 20, in punti di premio. */
  error: number
}

/** Le fiches di ognuno a fine mano. `paid`: quelle puntate in tutta la mano; `ranks`: chi ha il punto più alto vince, null a chi ha foldato. */
export function finish(seats: { stack: number; total: number; ante: number }[], paid: number[], ranks: (number | null)[]): number[] {
  const after = seats.map(({ stack, total }, seat) => stack + total - paid[seat])
  const pots = buildPots(paid.map((amount, seat) => ({ amount, folded: ranks[seat] === null })))
  pots[0].amount += seats.reduce((sum, { ante }) => sum + ante, 0)
  for (const { amount, eligible } of pots) {
    const best = Math.max(...eligible.map((seat) => ranks[seat]!))
    const winners = eligible.filter((seat) => ranks[seat] === best)
    for (const seat of winners) after[seat] += amount / winners.length
  }
  return after
}

/** Il premio atteso di un posto a fine mano: l'ICM se resta in gioco, il piazzamento se è uscito. `before`: le fiches di ognuno dopo l'ante. */
export function worth(before: number[], after: number[], prizes: number[], seat: number): number {
  if (after[seat] === 0) return prizeOf(places(before, after)[seat]!, prizes)
  const alive = after.flatMap((stack, i) => (stack > 0 ? [i] : []))
  return icm(alive.map((i) => after[i]), prizes)[alive.indexOf(seat)]
}

/** Il premio del mio posto per ogni esito; gli stessi esiti tornano spesso, quindi si ricordano. */
function valuer(view: PlayerView, prizes: number[]) {
  const before = view.seats.map(({ stack, total }) => stack + total)
  const known = new Map<string, number>()
  return (paid: number[], ranks: (number | null)[]) => {
    const key = `${paid}/${ranks}`
    const value = known.get(key) ?? worth(before, finish(view.seats, paid, ranks), prizes, view.seat)
    known.set(key, value)
    return value
  }
}

const SAMPLES = 10_000

/** Carte a caso, compatibili tra loro, per gli avversari e per il board che manca. */
function dealer(hole: Combo, board: Card[], rng: Rng) {
  const used = new Uint8Array(52)
  const draw = () => {
    for (;;) {
      const card = rng.int(52)
      if (!used[card]) { used[card] = 1; return card }
    }
  }
  return {
    /** Le carte di ogni avversario; null chi le può avere tutte. Se due pescano la stessa carta si rifà tutto. */
    hands(ranges: (Combo[] | null)[]): Combo[] {
      for (let attempt = 0; attempt < 100_000; attempt++) {
        used.fill(0)
        for (const card of [...hole, ...board]) used[card] = 1
        const hands: Combo[] = []
        for (const range of ranges) {
          const combo = range ? range[rng.int(range.length)] : [draw(), draw()] as Combo
          if (range) {
            if (used[combo[0]] || used[combo[1]]) break
            used[combo[0]] = used[combo[1]] = 1
          }
          hands.push(combo)
        }
        if (hands.length === ranges.length) return hands
      }
      throw new Error('I range degli avversari sono incompatibili tra loro')
    },
    runOut: () => [...board, ...Array.from({ length: 5 - board.length }, draw)],
  }
}

/** Da 0 in su, nell'ordine dei punti: con gli stessi vincitori l'esito è lo stesso. */
function ranksOf(seats: number, scores: [number, number][]): (number | null)[] {
  const order = [...new Set(scores.map(([, score]) => score))].sort((a, b) => a - b)
  const ranks = Array<number | null>(seats).fill(null)
  for (const [seat, score] of scores) ranks[seat] = order.indexOf(score)
  return ranks
}

function average(values: number[]) {
  const mean = values.reduce((a, b) => a + b, 0) / values.length
  const spread = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length
  return { mean, error: 2 * Math.sqrt(spread / values.length) }
}

interface PlaySpot {
  view: PlayerView
  /** Chi è già dentro; tutti gli altri si suppone che foldino. */
  rivals: Rival[]
  call: number
  prizes: number[]
}

/**
 * Premio atteso di un call che chiude le puntate, contro foldare. Con un avversario solo bastano le probabilità di vincere e di dividere;
 * con più d'uno gli esiti si giocano tutti insieme, perché conta anche chi esce. Se foldo, gli altri si giocano il piatto tra loro.
 */
export function playPrize(spot: PlaySpot & ({ odds: { win: number; tie: number } } | { hole: Combo; rng: Rng })): PrizeEv {
  const { view, rivals, call, prizes } = spot
  const { seat: me, seats, board } = view
  const value = valuer(view, prizes)
  const before = seats.map(({ total }) => total)
  const paid = before.map((total, seat) => total + (seat === me ? call : 0))
  const all = (mine: number | null) => ranksAs(seats.length, rivals, me, mine)
  const [win, tie, lose] = [2, 1, 0].map((mine) => value(paid, all(mine)))
  let [fold, play, error] = [value(before, all(null)), 0, 0]
  if ('odds' in spot) play = spot.odds.win * win + spot.odds.tie * tie + (1 - spot.odds.win - spot.odds.tie) * lose
  else {
    const table = dealer(spot.hole, board, spot.rng)
    const folds: number[] = []
    const plays: number[] = []
    for (let i = 0; i < SAMPLES; i++) {
      const hands = table.hands(rivals.map(({ range }) => range))
      const run = table.runOut()
      const scores = rivals.map(({ seat }, k): [number, number] => [seat, evaluate([...hands[k], ...run])])
      folds.push(value(before, ranksOf(seats.length, scores)))
      plays.push(value(paid, ranksOf(seats.length, [...scores, [me, evaluate([...spot.hole, ...run])]])))
    }
    fold = average(folds).mean
    play = average(plays).mean
    error = average(plays.map((each, i) => each - folds[i])).error
  }
  return { fold, play, win, lose, tie, required: (fold - lose) / (win - lose), error }
}
const ranksAs = (seats: number, rivals: Rival[], me: number, mine: number | null) => {
  const ranks = Array<number | null>(seats).fill(null)
  for (const { seat } of rivals) ranks[seat] = 1
  ranks[me] = mine
  return ranks
}

/**
 * Premio atteso di un all-in quando nessuno ha rilanciato. Ogni avversario chiama con le mani del suo range, e folda con le altre;
 * chi è già all-in per i bui resta dentro con qualsiasi mano. Se foldo, per semplicità il piatto va al big blind.
 */
export function pushPrize({ view, hole, to, callers, prizes, rng }: {
  view: PlayerView; hole: Combo; to: number; callers: Rival[]; prizes: number[]; rng: Rng
}): Pick<PrizeEv, 'fold' | 'play' | 'error'> {
  const { seat: me, seats, board } = view
  const value = valuer(view, prizes)
  const before = seats.map(({ total }) => total)
  const fold = value(before, seats.map((_, seat) => (seat === bigBlindSeat(view) ? 1 : null)))
  const forced = seats.flatMap(({ allIn, folded }, seat) => (allIn && !folded && seat !== me ? [seat] : []))
  const calls = callers.filter(({ seat }) => !forced.includes(seat))
    .map(({ seat, range }) => ({ seat, with: new Set(range.map(([a, b]) => Math.max(a, b) * 52 + Math.min(a, b))) }))
  const table = dealer(hole, board, rng)
  const plays = Array.from({ length: SAMPLES }, () => {
    const hands = table.hands([...forced, ...calls].map(() => null))
    const paid = before.map((total, seat) => (seat === me ? to : total))
    const inside: [number, Combo][] = forced.map((seat, i) => [seat, hands[i]])
    calls.forEach(({ seat, with: range }, i) => {
      const combo = hands[forced.length + i]
      if (!range.has(Math.max(...combo) * 52 + Math.min(...combo))) return
      inside.push([seat, combo])
      paid[seat] = Math.min(to, seats[seat].stack + seats[seat].total)
    })
    if (inside.length === 0) return value(paid, seats.map((_, seat) => (seat === me ? 1 : null)))
    const run = table.runOut()
    return value(paid, ranksOf(seats.length, [[me, hole] as [number, Combo], ...inside].map(([seat, combo]) => [seat, evaluate([...combo, ...run])])))
  })
  const { mean, error } = average(plays)
  return { fold, play: mean, error }
}
