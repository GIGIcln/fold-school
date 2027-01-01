import { MATCHUPS } from '../math/matchups.ts'
import type { Combo } from '../math/equity.ts'
import { GRID, handName, parseRange, percentOf } from './ranges.ts'

const NAMES = GRID.flat()
const N = NAMES.length
const INDEX = new Map(NAMES.map((name, i) => [name, i]))
const COMBOS = NAMES.map((name) => parseRange(name))

/** Equity all-in di ogni mano contro ogni altra, e quante combinazioni dell'altra restano tolte le mie due carte. */
const EQUITY = new Float64Array(N * N).fill(0.5)
const LEFT = new Float64Array(N * N)
for (let i = 0, at = 0; i < N; i++) {
  const [a, b] = COMBOS[i][0]
  for (let j = 0; j < N; j++) {
    LEFT[i * N + j] = COMBOS[j].filter((combo) => !combo.includes(a) && !combo.includes(b)).length
    if (j <= i) continue
    EQUITY[i * N + j] = parseInt(MATCHUPS.slice(at, at += 3), 36) / 10_000
    EQUITY[j * N + i] = 1 - EQUITY[i * N + j]
  }
}

/** Equity di una mano contro un'altra, per nome: "AKs", "77". */
export const versus = (mine: string, theirs: string): number => EQUITY[INDEX.get(mine)! * N + INDEX.get(theirs)!]

/** Contro un range, dato come quota di ogni mano: quante combinazioni restano e con che equity. */
function against(hand: number, range: Float64Array): { left: number; equity: number } {
  let left = 0
  let won = 0
  for (let j = hand * N, k = 0; k < N; j++, k++) {
    const count = LEFT[j] * range[k]
    left += count
    won += count * EQUITY[j]
  }
  return { left, equity: left ? won / left : 0 }
}

const ROUNDS = 400

/**
 * In due, chi spinge dallo small blind e chi chiama dal big blind, in equilibrio: nessuno dei due guadagna a cambiare.
 * `stack` e `ante` in big blind; lo stack è quello che si possono giocare tutti e due, tolto l'ante. Conta le fiches: in due sono proporzionali ai premi.
 */
export function headsUp(stack: number, ante: number): { push: Combo[]; call: Combo[] } {
  const small = Math.min(0.5, stack)
  const big = Math.min(1, stack)
  const pot = 2 * stack + ante
  const push = new Float64Array(N).fill(1)
  const call = new Float64Array(N).fill(1)
  // Ognuno risponde al meglio alla media di quello che l'altro ha fatto finora; i giri recenti contano di più, così si assesta prima.
  for (let round = 1; round <= ROUNDS; round++) {
    const answers = NAMES.map((_, hand) => {
      const called = against(hand, call)
      const chance = called.left / 1225
      const shove = chance * (called.equity * pot - stack) + (1 - chance) * (big + ante)
      const facing = against(hand, push)
      return [shove > -small, facing.equity * pot - stack > -big]
    })
    answers.forEach(([shoves, calls], hand) => {
      push[hand] += (2 * (Number(shoves) - push[hand])) / (round + 2)
      call[hand] += (2 * (Number(calls) - call[hand])) / (round + 2)
    })
  }
  const chosen = (range: Float64Array) => COMBOS.flatMap((combos, hand) => (range[hand] >= 0.5 ? combos : []))
  return { push: chosen(push), call: chosen(call) }
}

/**
 * Con che mani si entra in all-in a 10 big blind se nessuno è ancora entrato, secondo quanti devono ancora parlare, bui compresi.
 * Tabelle nostre, arrotondate per ricordarle: stack uguali, ante pagato dal big blind. Contano le fiches, non i premi.
 * Fonte di confronto in docs/fonti.md.
 */
const PUSH_BY_PLAYERS_BEHIND: Record<number, string> = {
  8: '33+, A5s+, KTs+, QTs+, JTs, A9o+, KQo',
  7: '22+, A4s+, KTs+, QTs+, JTs, A8o+, KQo',
  6: '22+, A2s+, KTs+, QTs+, JTs, A7o+, KJo+',
  5: '22+, A2s+, K9s+, Q9s+, J9s+, T9s, A4o+, KTo+',
  4: '22+, A2s+, K8s+, Q9s+, J8s+, T8s+, 98s, A2o+, KTo+, QTo+, JTo',
  3: '22+, A2s+, K4s+, Q8s+, J7s+, T7s+, 97s+, 86s+, 76s, A2o+, K9o+, QTo+, JTo',
  2: '22+, A2s+, K2s+, Q4s+, J6s+, T6s+, 96s+, 86s+, 75s+, 65s, 54s, A2o+, K5o+, Q9o+, J9o+, T9o',
}
/** Punti in meno a ogni raddoppio dello stack. Una regola nostra: nella fonte, tra 5 e 20 big blind, vanno da 7,6 a 11,7. */
const PER_DOUBLING = 10

/**
 * Le mani dalla prima all'ultima che si aggiunge allargando: prima la tabella più stretta, poi quello che ci mette la successiva.
 * Dentro ogni gradino decide l'equity contro chi chiama, che per noi ha più o meno la tabella più stretta.
 */
const ORDER: string[] = (() => {
  const steps = Object.keys(PUSH_BY_PLAYERS_BEHIND).map(Number).sort((a, b) => b - a)
    .map((behind) => new Set(parseRange(PUSH_BY_PLAYERS_BEHIND[behind]).map(handName)))
  const caller = Float64Array.from(NAMES, (name) => Number(steps[0].has(name)))
  const rank = NAMES.map((name, hand) => ({ name, step: steps.findIndex((step) => step.has(name)), equity: against(hand, caller).equity }))
  return rank.sort((a, b) => (a.step < 0 ? 99 : a.step) - (b.step < 0 ? 99 : b.step) || b.equity - a.equity).map(({ name }) => name)
})()

/**
 * Con che mani entrare in all-in per primi. `behind`: quanti devono ancora parlare; `stack`: in big blind, quello che si può giocare davvero:
 * il più corto tra il mio e il più lungo di loro, tolto l'ante a chi lo paga. Con 10 a testa, in due se ne giocano 9.
 * Confrontata con una fonte da 5 a 20 big blind; fuori di lì prosegue con la stessa regola, senza controllo. Con il solo big blind dietro decide il calcolo.
 */
export function pushRange(behind: number, stack: number): Combo[] {
  if (behind === 1) return headsUp(stack, 1).push
  const wanted = (percentOf(parseRange(PUSH_BY_PLAYERS_BEHIND[behind])) - PER_DOUBLING * Math.log2(stack / 10)) * 13.26
  const range: Combo[] = []
  for (const name of ORDER) {
    const combos = COMBOS[INDEX.get(name)!]
    // Ogni mano entra intera, se così ci si avvicina alla misura voluta.
    if (range.length > 0 && range.length + combos.length / 2 > wanted) break
    range.push(...combos)
  }
  return range
}

/** Le mani che contro un all-in con quel range valgono il prezzo, cioè l'equity minima. Non guarda chi deve ancora parlare. */
export function callRange(push: Combo[], price: number): Combo[] {
  const range = new Float64Array(N)
  for (const combo of push) {
    const hand = INDEX.get(handName(combo))!
    range[hand] += 1 / COMBOS[hand].length
  }
  return COMBOS.flatMap((combos, hand) => (against(hand, range).equity >= price ? combos : []))
}
