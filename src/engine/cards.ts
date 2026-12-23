/** Una carta è un intero 0-51: valore * 4 + seme. */
export type Card = number

const RANKS = '23456789TJQKA'
const SUITS = 'cdhs'

/** Valore da 2 a 14 (asso). */
export const rankOf = (card: Card): number => (card >> 2) + 2
/** Seme: 0 fiori, 1 quadri, 2 cuori, 3 picche. */
export const suitOf = (card: Card): number => card & 3

export const cardName = (card: Card): string => RANKS[card >> 2] + SUITS[card & 3]

export const fullDeck = (): Card[] => Array.from({ length: 52 }, (_, card) => card)

/** Legge carte come "As Td 2c". */
export function parseCards(text: string): Card[] {
  const cards = text.split(/\s+/).filter(Boolean).map((name) => {
    const rank = RANKS.indexOf(name[0])
    const suit = SUITS.indexOf(name[1])
    if (name.length !== 2 || rank < 0 || suit < 0) throw new Error(`Carta non valida: ${name}`)
    return rank * 4 + suit
  })
  if (new Set(cards).size !== cards.length) throw new Error(`Carte ripetute: ${text}`)
  return cards
}
