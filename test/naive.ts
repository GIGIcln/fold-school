import { rankOf, suitOf, type Card } from '../src/engine/cards.ts'

/** Valutatore lento e volutamente diverso da quello vero: serve solo da controprova. */
function fiveKey(cards: Card[]): number[] {
  const ranks = cards.map(rankOf).sort((a, b) => b - a)
  const groups = [...new Set(ranks)]
    .map((rank) => [ranks.filter((r) => r === rank).length, rank])
    .sort((a, b) => b[0] - a[0] || b[1] - a[1])
  const shape = groups.map((g) => g[0]).join('')
  const flush = cards.every((c) => suitOf(c) === suitOf(cards[0]))
  const wheel = ranks.join() === '14,5,4,3,2'
  const straight = shape === '11111' && (wheel || ranks[0] - ranks[4] === 4)
  if (straight) return [flush ? 8 : 4, wheel ? 5 : ranks[0]]
  const category = flush ? 5 : { '41': 7, '32': 6, '311': 3, '221': 2, '2111': 1, '11111': 0 }[shape]!
  return [category, ...groups.map((g) => g[1])]
}

export function compareKeys(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return Math.sign(a[i] - b[i])
  return 0
}

function choose(cards: Card[], k: number): Card[][] {
  if (k === 0) return [[]]
  if (cards.length < k) return []
  return [...choose(cards.slice(1), k - 1).map((rest) => [cards[0], ...rest]), ...choose(cards.slice(1), k)]
}

export const bestKey = (cards: Card[]) => choose(cards, 5).map(fiveKey).reduce((a, b) => (compareKeys(a, b) >= 0 ? a : b))

export const naiveCompare = (a: Card[], b: Card[]) => compareKeys(bestKey(a), bestKey(b))
