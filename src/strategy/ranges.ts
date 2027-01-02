import { rankOf, suitOf } from '../engine/cards.ts'
import { bigBlindSeat } from '../engine/blinds.ts'
import { allCombos, type Combo } from '../math/equity.ts'

const RANKS = '23456789TJQKA'
const ALL = allCombos([])

/** Nome della mano, semi a parte: "AA", "AKs", "AKo". */
export function handName([a, b]: Combo): string {
  const [high, low] = [rankOf(a), rankOf(b)].sort((x, y) => y - x).map((rank) => RANKS[rank - 2])
  return high + low + (high === low ? '' : suitOf(a) === suitOf(b) ? 's' : 'o')
}

/** Le 169 mani come nelle griglie: coppie in diagonale, suited sopra, offsuit sotto. */
export const GRID: string[][] = [...RANKS].reverse().map((row, i, ranks) =>
  ranks.map((column, j) => (i === j ? row + column : i < j ? `${row}${column}s` : `${column}${row}o`)))

const HANDS = new Set(GRID.flat())

/** Mani di una voce come "77+", "ATs+", "A5s-A2s" o "KQo". */
function expand(item: string): string[] {
  const [, from, plus, to] = /^(\w{2,3})(?:(\+)|-(\w{3}))?$/.exec(item) ?? []
  if (!HANDS.has(from) || (to && !HANDS.has(to))) throw new Error(`Range non valido: "${item}"`)
  if (!plus && !to) return [from]
  const [high, low, suit = ''] = from
  const start = RANKS.indexOf(low)
  if (high === low) return [...RANKS.slice(start)].map((rank) => rank + rank)
  if (plus) return [...RANKS.slice(start, RANKS.indexOf(high))].map((rank) => high + rank + suit)
  const end = RANKS.indexOf(to[1])
  if (to[0] !== high || to[2] !== suit || end > start) throw new Error(`Range non valido: "${item}"`)
  return [...RANKS.slice(end, start + 1)].map((rank) => high + rank + suit)
}

/** Legge un range come "77+, ATs+, A5s-A2s, KQo". */
export function parseRange(text: string): Combo[] {
  const hands = new Set(text.split(',').flatMap((item) => expand(item.trim())))
  return ALL.filter((combo) => hands.has(handName(combo)))
}

/** Il contrario di `parseRange`, nella forma più breve: serve a mostrare un range calcolato. */
export function rangeText(range: Combo[]): string {
  const inside = new Set(range.map(handName))
  const down = [...RANKS].reverse()
  /** Le carte basse in fila, dalla più alta; `+` se la fila parte dalla prima possibile. */
  const runs = (names: string[], short: (last: string) => string, long: (first: string, last: string) => string) => {
    const found: string[] = []
    for (let i = 0; i < names.length; i++) {
      if (!inside.has(names[i])) continue
      const start = i
      while (inside.has(names[i + 1])) i++
      found.push(i === start ? names[i] : start === 0 ? short(names[i]) : long(names[start], names[i]))
    }
    return found
  }
  const pairs = down.map((rank) => rank + rank)
  const others = (suit: string) => down.flatMap((high, i) => runs(down.slice(i + 1).map((low) => high + low + suit), (last) => `${last}+`, (first, last) => `${first}-${last}`))
  // Le coppie in mezzo si scrivono una per una: `parseRange` non legge "77-44".
  const inFile = runs(pairs, (last) => `${last}+`, (first, last) => pairs.slice(pairs.indexOf(first), pairs.indexOf(last) + 1).join(', '))
  return [...inFile, ...others('s'), ...others('o')].join(', ')
}

/** Quota di tutte le mani possibili, in percentuale. */
export const percentOf = (range: Combo[]): number => (range.length / ALL.length) * 100

/**
 * Con che mani aprire se nessuno è ancora entrato, secondo quanti devono ancora parlare, bui compresi.
 * Tabelle nostre, arrotondate per ricordarle: 100 big blind, raise da 2,5 a 3. Fonte di confronto in docs/fonti.md.
 */
const EARLY = '77+, ATs+, KTs+, QTs+, JTs, AJo+, KQo'
const OPEN_BY_PLAYERS_BEHIND: Record<number, string> = {
  8: EARLY,
  7: EARLY,
  6: '55+, A2s+, KTs+, QTs+, JTs, T9s, 98s, AJo+, KQo',
  5: '44+, A2s+, K9s+, Q9s+, J9s+, T8s+, 98s, 87s, 76s, AJo+, KQo',
  4: '33+, A2s+, K6s+, Q8s+, J8s+, T8s+, 97s+, 87s, 76s, 65s, ATo+, KJo+, QJo',
  3: '22+, A2s+, K4s+, Q6s+, J7s+, T7s+, 97s+, 86s+, 75s+, 65s, 54s, A9o+, KTo+, QTo+, JTo',
  2: '22+, A2s+, K2s+, Q2s+, J5s+, T6s+, 96s+, 85s+, 75s+, 64s+, 53s+, A5o+, K8o+, Q9o+, J9o+, T9o, 98o',
  1: '22+, A2s+, K5s+, Q7s+, J7s+, T7s+, 97s+, 86s+, 76s, 65s, 54s, A5o+, K9o+, QTo+, JTo',
}

/** Con che mani il big blind resta in gioco contro un raise dal bottone, tra call e 3-bet. */
export const BB_VS_BUTTON =
  '22+, A2s+, K2s+, Q2s+, J4s+, T6s+, 95s+, 85s+, 74s+, 63s+, 53s+, 43s, A2o+, K7o+, Q8o+, J8o+, T8o+, 98o, 87o'

/** `null` se una tabella non c'è: al big blind, che non apre, e in due, dove manca una fonte per il cash. Senza small blind vale quella del posto con lo stesso nome. */
export function openRange(seat: number, button: number, seats: number, deadSmall = false): { text: string; range: Combo[] } | null {
  if (seats === 2) return null
  const behind = (bigBlindSeat({ button, seats: { length: seats }, deadSmall }) - seat + seats) % seats
  if (behind === 0) return null
  const text = OPEN_BY_PLAYERS_BEHIND[deadSmall ? behind + 1 : behind]
  return { text, range: parseRange(text) }
}
