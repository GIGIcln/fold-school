import { parseCards, type Card } from '../engine/cards.ts'
import { bestFive, categoryOf, describe, evaluate } from '../engine/evaluator.ts'
import type { Rng } from '../engine/rng.ts'
import type { PlayerView } from '../engine/view.ts'
import { showCards } from '../cli/testo.ts'
import { QUIZ_SIZE } from '../data/progress.ts'

/**
 * Nei testi, [[termine]] rimanda al glossario, [[termine|parola]] mostra un'altra parola
 * e **così** è in evidenza.
 */
export type Block =
  | { p: string }
  | { list: string[] }
  | { rows: CardRow[]; caption?: string }
  /** `positions` mostra le sigle dei posti, che prima della loro lezione sarebbero incomprensibili. */
  | { view: PlayerView; caption?: string; positions?: boolean }
  | { ranking: RankingRow[] }
  /** Un calcolo, una riga per passaggio. */
  | { steps: string[] }
  /** Tabelle di mani; se sono più di una si sceglie quale vedere. */
  | { grids: GridView[] }

export interface GridView {
  label: string
  /** Nella notazione di `parseRange`. */
  range: string
  caption: string
}

export interface CardRow {
  label: string
  cards: Card[]
}

export interface RankingRow {
  name: string
  cards: Card[]
  note: string
}

export type Exercise = {
  id: string
  prompt: string
  /** Quello che si guarda per rispondere. */
  scene?: { rows: CardRow[] } | { view: PlayerView } | { grids: GridView[] }
  /** Spiegazione dopo la risposta, giusta o sbagliata. */
  why: string
} & (
  | { kind: 'choice'; options: string[]; answer: number }
  /** `tolerance`: scarto accettato, quando la domanda chiede di arrotondare. */
  | { kind: 'number'; answer: number; unit: string; tolerance?: number }
  | { kind: 'best-five'; cards: Card[] }
  /** Voci già nell'ordine giusto: si mostrano mescolate. */
  | { kind: 'order'; items: string[] }
  /** Un posto del tavolo; `hideBets` se le puntate svelano la risposta. */
  | { kind: 'seat'; view: PlayerView; answer: number; hideBets?: boolean }
)

/** Indice dell'opzione, numero, posto, carte scelte o voci in ordine, secondo il tipo di esercizio. */
export type Answer = number | number[]

export interface Step {
  id: string
  title: string
  body: Block[]
  exercise: Exercise
}

export interface Lesson {
  id: string
  title: string
  summary: string
  steps: Step[]
  /** Domande da cui pesca la verifica. */
  quiz: Exercise[]
}

export function grade(exercise: Exercise, answer: Answer): boolean {
  switch (exercise.kind) {
    case 'choice':
    case 'seat':
      return answer === exercise.answer
    case 'number':
      return typeof answer === 'number' && Math.abs(answer - exercise.answer) <= (exercise.tolerance ?? 0)
    case 'order':
      return Array.isArray(answer) && answer.length === exercise.items.length && answer.every((item, i) => item === i)
    case 'best-five':
      return Array.isArray(answer) && answer.length === 5 && new Set(answer).size === 5
        && answer.every((card) => exercise.cards.includes(card)) && evaluate(answer) === evaluate(exercise.cards)
  }
}

export function solution(exercise: Exercise): string {
  switch (exercise.kind) {
    case 'choice': return exercise.options[exercise.answer]
    case 'number': return `${exercise.answer}${exercise.unit === '%' ? '' : ' '}${exercise.unit}`
    case 'seat': return exercise.view.seats[exercise.answer].id
    case 'order': return exercise.items.join(', ')
    case 'best-five': return `${showCards(bestFive(exercise.cards))}: ${describe(evaluate(exercise.cards))}`
  }
}

function shuffle<T>(items: T[], rng: Rng): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = rng.int(i + 1)
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export const pickQuiz = (pool: Exercise[], rng: Rng): Exercise[] => shuffle(pool, rng).slice(0, QUIZ_SIZE)

/** Indici da 0 a n-1 mescolati, mai già in ordine. */
export function shuffled(n: number, rng: Rng): number[] {
  for (;;) {
    const order = shuffle(Array.from({ length: n }, (_, i) => i), rng)
    if (order.some((item, i) => item !== i)) return order
  }
}

/** Confronto tra me e Bruno: la risposta la dà il motore. */
export function whoWins(id: string, mine: string, his: string, board: string, note: string): Exercise {
  const [me, bruno, common] = [mine, his, board].map(parseCards)
  const hands = [[...me, ...common], [...bruno, ...common]]
  const [a, b] = hands.map(evaluate)
  const [myPoint, hisPoint] = hands.map((cards) => `${describe(evaluate(cards))} (${showCards(bestFive(cards))})`)
  return {
    id,
    kind: 'choice',
    prompt: 'Siete allo showdown. Chi vince?',
    scene: { rows: [{ label: 'Tu', cards: me }, { label: 'Bruno', cards: bruno }, { label: 'Board', cards: common }] },
    options: ['Vinci tu', 'Vince Bruno', 'Pareggio: il piatto si divide'],
    answer: a > b ? 0 : a < b ? 1 : 2,
    why: `Tu: ${myPoint}. Bruno: ${hisPoint}. ${note}`,
  }
}

/** Nomi dei tipi di punto, dal più debole: la posizione è la categoria del motore. */
export const POINTS = ['carta alta', 'coppia', 'doppia coppia', 'tris', 'scala', 'colore', 'full', 'poker', 'scala colore']

/** Che punto è? `options` sono i nomi tra cui scegliere. */
export function namePoint(id: string, hole: string, board: string, options: string[], note: string): Exercise {
  const [mine, common] = [hole, board].map(parseCards)
  const cards = [...mine, ...common]
  return {
    id,
    kind: 'choice',
    prompt: 'Che punto hai?',
    scene: { rows: [{ label: 'Tu', cards: mine }, { label: 'Board', cards: common }] },
    options,
    answer: options.indexOf(POINTS[categoryOf(evaluate(cards))]),
    why: `Le tue cinque carte migliori: ${showCards(bestFive(cards))}. ${note}`,
  }
}
