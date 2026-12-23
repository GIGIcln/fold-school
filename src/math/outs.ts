import { fullDeck, type Card } from '../engine/cards.ts'
import { categoryOf, evaluate } from '../engine/evaluator.ts'

const unseen = (seen: Card[]) => fullDeck().filter((card) => !seen.includes(card))
const category = (cards: Card[]) => categoryOf(evaluate(cards))

/**
 * Carte che alla prossima street migliorano la mia categoria di punto, divise per categoria raggiunta.
 * Una carta che migliora il board quanto me non conta: aiuta tutti allo stesso modo.
 * Non dice se il punto raggiunto basta a vincere: per quello serve l'equity contro un range.
 */
export function improvingOuts(hole: Card[], board: Card[]): Map<number, Card[]> {
  const outs = new Map<number, Card[]>()
  const mine = category([...hole, ...board])
  const shared = category(board)
  for (const card of unseen([...hole, ...board])) {
    const reached = category([...hole, ...board, card])
    if (reached - mine <= category([...board, card]) - shared) continue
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
