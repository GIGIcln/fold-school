import { rankOf, type Card } from './cards.ts'

/**
 * Punteggio di una mano: più alto è meglio, uguale è pareggio.
 * Categoria nei bit alti, poi fino a cinque valori da 4 bit in ordine di importanza.
 */
export type Score = number

export const CATEGORY = {
  highCard: 0, pair: 1, twoPair: 2, trips: 3, straight: 4, flush: 5, fullHouse: 6, quads: 7, straightFlush: 8,
} as const

// Le carte sono raccolte in maschere di 13 bit, una per seme: bit 0 = due, bit 12 = asso.
const POPCOUNT = new Uint8Array(8192)
const STRAIGHT_HIGH = new Uint8Array(8192) // valore più alto della scala, 0 se non c'è
const TOP_FIVE = new Uint32Array(8192) // i cinque valori più alti, 4 bit ciascuno

for (let mask = 0; mask < 8192; mask++) {
  let taken = 0
  let packed = 0
  for (let bit = 12; bit >= 0; bit--) {
    if (!(mask & (1 << bit))) continue
    POPCOUNT[mask]++
    if (taken < 5) packed |= (bit + 2) << (4 * (4 - taken++))
  }
  TOP_FIVE[mask] = packed
  if ((mask & 0b1000000001111) === 0b1000000001111) STRAIGHT_HIGH[mask] = 5
  for (let low = 0; low <= 8; low++) if (((mask >> low) & 31) === 31) STRAIGHT_HIGH[mask] = low + 6
}

const topBit = (mask: number) => 31 - Math.clz32(mask)
const make = (category: number, ranks: number): Score => (category << 20) | ranks

/** Valuta la migliore mano di 5 carte tra 5, 6 o 7. */
export function evaluate(cards: readonly Card[]): Score {
  let clubs = 0, diamonds = 0, hearts = 0, spades = 0
  for (let i = 0; i < cards.length; i++) {
    const bit = 1 << (cards[i] >> 2)
    switch (cards[i] & 3) {
      case 0: clubs |= bit; break
      case 1: diamonds |= bit; break
      case 2: hearts |= bit; break
      default: spades |= bit
    }
  }

  const flush =
    POPCOUNT[clubs] >= 5 ? clubs : POPCOUNT[diamonds] >= 5 ? diamonds
    : POPCOUNT[hearts] >= 5 ? hearts : POPCOUNT[spades] >= 5 ? spades : 0
  if (flush && STRAIGHT_HIGH[flush]) return make(CATEGORY.straightFlush, STRAIGHT_HIGH[flush] << 16)

  const any = clubs | diamonds | hearts | spades
  const quads = clubs & diamonds & hearts & spades
  if (quads) {
    const rank = topBit(quads)
    return make(CATEGORY.quads, ((rank + 2) << 16) | ((topBit(any & ~(1 << rank)) + 2) << 12))
  }

  const cd = clubs & diamonds
  const hs = hearts & spades
  const twoPlus = cd | hs | ((clubs | diamonds) & (hearts | spades))
  const threePlus = (cd & (hearts | spades)) | (hs & (clubs | diamonds))

  if (threePlus) {
    const rank = topBit(threePlus)
    const rest = twoPlus & ~(1 << rank)
    if (rest) return make(CATEGORY.fullHouse, ((rank + 2) << 16) | ((topBit(rest) + 2) << 12))
  }
  if (flush) return make(CATEGORY.flush, TOP_FIVE[flush])
  if (STRAIGHT_HIGH[any]) return make(CATEGORY.straight, STRAIGHT_HIGH[any] << 16)
  if (threePlus) {
    const rank = topBit(threePlus)
    return make(CATEGORY.trips, ((rank + 2) << 16) | ((TOP_FIVE[any & ~(1 << rank)] >> 4) & 0xff00))
  }
  if (twoPlus) {
    const high = topBit(twoPlus)
    const lower = twoPlus & ~(1 << high)
    if (lower) {
      const low = topBit(lower)
      const kicker = topBit(any & ~(1 << high) & ~(1 << low)) + 2
      return make(CATEGORY.twoPair, ((high + 2) << 16) | ((low + 2) << 12) | (kicker << 8))
    }
    return make(CATEGORY.pair, ((high + 2) << 16) | ((TOP_FIVE[any & ~(1 << high)] >> 4) & 0xfff0))
  }
  return make(CATEGORY.highCard, TOP_FIVE[any])
}

export const categoryOf = (score: Score): number => score >> 20

/** Le cinque carte che compongono il punto, dalla più importante. */
export function bestFive(cards: readonly Card[]): Card[] {
  const target = evaluate(cards)
  const pick = (start: number, chosen: Card[]): Card[] | null => {
    if (chosen.length === 5) return evaluate(chosen) === target ? chosen : null
    for (let i = start; i <= cards.length - (5 - chosen.length); i++) {
      const found = pick(i + 1, [...chosen, cards[i]])
      if (found) return found
    }
    return null
  }
  const five = pick(0, [])!
  const copies = (card: Card) => five.filter((other) => rankOf(other) === rankOf(card)).length
  // Nella scala A-2-3-4-5 l'asso è la carta più bassa.
  const wheel = [CATEGORY.straight, CATEGORY.straightFlush].some((c) => c === categoryOf(target)) && ((target >> 16) & 15) === 5
  const height = (card: Card) => (wheel && rankOf(card) === 14 ? 1 : rankOf(card))
  return five.sort((a, b) => copies(b) - copies(a) || height(b) - height(a))
}

const rankLabel = (rank: number) => ({ 14: 'A', 13: 'K', 12: 'Q', 11: 'J' })[rank] ?? String(rank)

/** Nome del punto in italiano. */
export function describe(score: Score): string {
  const first = (score >> 16) & 15
  const a = rankLabel(first)
  const b = rankLabel((score >> 12) & 15)
  const upTo = first === 14 ? "all'asso" : first === 12 ? 'alla Q' : first === 8 ? "all'8" : `al ${a}`
  switch (categoryOf(score)) {
    case CATEGORY.straightFlush: return first === 14 ? 'scala reale' : `scala colore ${upTo}`
    case CATEGORY.quads: return `poker di ${a}`
    case CATEGORY.fullHouse: return `full di ${a} con ${b}`
    case CATEGORY.flush: return `colore, carta alta ${a}`
    case CATEGORY.straight: return `scala ${upTo}`
    case CATEGORY.trips: return `tris di ${a}`
    case CATEGORY.twoPair: return `doppia coppia, ${a} e ${b}`
    case CATEGORY.pair: return `coppia di ${a}`
    default: return `carta alta ${a}`
  }
}
