import { fullDeck, rankOf, type Card } from '../engine/cards.ts'
import { CATEGORY, categoryOf, evaluate } from '../engine/evaluator.ts'

const unseen = (seen: Card[]) => fullDeck().filter((card) => !seen.includes(card))
const category = (cards: Card[]) => categoryOf(evaluate(cards))

/**
 * Carte che alla prossima street migliorano la mia categoria di punto, divise per categoria raggiunta.
 * Non contano le carte che mettono il punto sul board, uguale per tutti, né quelle che lo accoppiano
 * e mi danno solo una doppia coppia.
 * Non dice se il punto raggiunto basta a vincere: per quello serve l'equity contro un range.
 */
export function improvingOuts(hole: Card[], board: Card[]): Map<number, Card[]> {
  const outs = new Map<number, Card[]>()
  const mine = category([...hole, ...board])
  for (const card of unseen([...hole, ...board])) {
    const score = evaluate([...hole, ...board, card])
    const shared = evaluate([...board, card])
    const reached = categoryOf(score)
    // Dalla scala in su il punto usa cinque carte: se è migliore di quello del board, è merito della mia mano.
    const better = reached >= CATEGORY.straight ? score > shared : reached > categoryOf(shared)
    const pairsOnlyBoard = reached === CATEGORY.twoPair && !hole.some((own) => rankOf(own) === rankOf(card))
    if (reached <= mine || !better || pairsOnlyBoard) continue
    outs.set(reached, [...(outs.get(reached) ?? []), card])
  }
  return outs
}

/** Carte che alla prossima street mi portano davanti, o in parità, contro una mano nota. */
export function outsAgainst(hole: Card[], villain: Card[], board: Card[]): { win: Card[]; tie: Card[] } {
  const lead = (cards: Card[]) => Math.sign(evaluate([...hole, ...cards]) - evaluate([...villain, ...cards]))
  const now = lead(board)
  const next = unseen([...hole, ...villain, ...board]).map((card) => ({ card, lead: lead([...board, card]) }))
  const reaching = (target: number) => (now < target ? next.filter((n) => n.lead === target).map((n) => n.card) : [])
  return { win: reaching(1), tie: reaching(0) }
}
