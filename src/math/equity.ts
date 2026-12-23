import { fullDeck, type Card } from '../engine/cards.ts'
import { evaluate } from '../engine/evaluator.ts'
import type { Rng } from '../engine/rng.ts'
import { combinations } from './odds.ts'

export type Combo = [Card, Card]

export interface Spot {
  hero: Combo
  /** Per ogni avversario, le mani che può avere, tutte ugualmente probabili. */
  opponents: Combo[][]
  board: Card[]
}

export interface EquityResult {
  /** Quota media di piatto, contando i pareggi divisi. */
  equity: number
  /** Probabilità di vincere da solo. */
  win: number
  /** Probabilità di dividere il piatto. */
  tie: number
  method: 'exact' | 'simulated'
  /** Casi enumerati o prove simulate. */
  samples: number
  /** Errore standard dell'equity; 0 se il calcolo è esatto. */
  standardError: number
}

export interface EquityOptions {
  rng: Rng
  samples?: number
  /** Enumera tutti i casi se sono al massimo questi. */
  exactLimit?: number
}

/** Tutte le mani possibili escludendo le carte già viste: è il range di un avversario ignoto. */
export function allCombos(seen: Card[]): Combo[] {
  const cards = fullDeck().filter((card) => !seen.includes(card))
  return cards.flatMap((a, i) => cards.slice(i + 1).map((b): Combo => [a, b]))
}

export function equity(spot: Spot, { rng, samples = 50_000, exactLimit = 2_000_000 }: EquityOptions): EquityResult {
  const { hero, board } = spot
  const seen = [...hero, ...board]
  if (spot.opponents.length === 0) throw new Error('Serve almeno un avversario')
  if (![0, 3, 4, 5].includes(board.length)) throw new Error('Il board deve avere 0, 3, 4 o 5 carte')
  if (new Set(seen).size !== seen.length) throw new Error('Carte ripetute tra mano e board')
  if (spot.opponents.some((range) => range.some(([a, b]) => a === b))) throw new Error('Un range contiene una mano con carte ripetute')
  const ranges = spot.opponents.map((range) => range.filter((combo) => !combo.some((card) => seen.includes(card))))
  if (ranges.some((range) => range.length === 0)) throw new Error('Un range non ha combinazioni possibili')

  const missing = 5 - board.length
  const cases = ranges[0].length * combinations(52 - seen.length - 2, missing)
  return ranges.length === 1 && cases <= exactLimit
    ? enumerate(hero, ranges[0], board)
    : simulate(hero, ranges, board, samples, rng)
}

function enumerate(hero: Combo, range: Combo[], board: Card[]): EquityResult {
  let wins = 0
  let ties = 0
  let total = 0
  const mine = [...hero, ...board, 0, 0, 0, 0, 0].slice(0, 7)
  const theirs = [...mine]

  for (const villain of range) {
    theirs[0] = villain[0]
    theirs[1] = villain[1]
    const deck = fullDeck().filter((card) => !hero.includes(card) && !villain.includes(card) && !board.includes(card))
    const deal = (slot: number, start: number) => {
      if (slot === 7) {
        const a = evaluate(mine)
        const b = evaluate(theirs)
        total++
        if (a > b) wins++
        else if (a === b) ties++
        return
      }
      for (let i = start; i < deck.length; i++) {
        mine[slot] = theirs[slot] = deck[i]
        deal(slot + 1, i + 1)
      }
    }
    deal(2 + board.length, 0)
  }
  return {
    equity: (wins + ties / 2) / total, win: wins / total, tie: ties / total,
    method: 'exact', samples: total, standardError: 0,
  }
}

function simulate(hero: Combo, ranges: Combo[][], board: Card[], samples: number, rng: Rng): EquityResult {
  let wins = 0
  let ties = 0
  let sum = 0
  let squares = 0
  const cards = [...hero, ...board, 0, 0, 0, 0, 0].slice(0, 7)
  const used = new Uint8Array(52)
  const villains: Combo[] = []

  /** Se due avversari pescano la stessa carta si rifà tutto: ripescarne uno solo falserebbe i range. */
  const dealVillains = () => {
    for (let attempt = 0; attempt < 100_000; attempt++) {
      used.fill(0)
      for (const card of hero) used[card] = 1
      for (const card of board) used[card] = 1
      const ok = ranges.every((range, i) => {
        const combo = range[rng.int(range.length)]
        if (used[combo[0]] || used[combo[1]]) return false
        used[combo[0]] = used[combo[1]] = 1
        villains[i] = combo
        return true
      })
      if (ok) return
    }
    throw new Error('I range degli avversari sono incompatibili tra loro')
  }

  for (let i = 0; i < samples; i++) {
    dealVillains()
    for (let slot = 2 + board.length; slot < 7; slot++) {
      let card = rng.int(52)
      while (used[card]) card = rng.int(52)
      used[card] = 1
      cards[slot] = card
    }
    cards[0] = hero[0]
    cards[1] = hero[1]
    const mine = evaluate(cards)
    let sharing = 1
    for (const villain of villains) {
      cards[0] = villain[0]
      cards[1] = villain[1]
      const theirs = evaluate(cards)
      if (theirs > mine) {
        sharing = 0
        break
      }
      if (theirs === mine) sharing++
    }
    if (sharing === 0) continue
    if (sharing === 1) wins++
    else ties++
    sum += 1 / sharing
    squares += 1 / sharing ** 2
  }
  const mean = sum / samples
  return {
    equity: mean, win: wins / samples, tie: ties / samples, method: 'simulated', samples,
    standardError: Math.sqrt(Math.max(0, squares / samples - mean ** 2) / samples),
  }
}
