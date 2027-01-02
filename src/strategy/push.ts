import { MATCHUPS } from '../math/matchups.ts'
import type { Combo } from '../math/equity.ts'
import { GRID, handName, parseRange } from './ranges.ts'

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
const SOLVED = new Map<string, { push: Combo[]; call: Combo[] }>()

/**
 * In due, chi spinge dallo small blind e chi chiama dal big blind, in equilibrio: nessuno dei due guadagna a cambiare.
 * `half`: quanto ha già messo chi spinge, cioè mezzo big blind, o niente se lo small blind manca e spinge il bottone.
 * `stack` e `ante` in big blind; lo stack è quello che si possono giocare tutti e due, tolto l'ante. Conta le fiches: in due sono proporzionali ai premi.
 */
export function headsUp(stack: number, ante: number, half = 0.5): { push: Combo[]; call: Combo[] } {
  const key = `${stack}/${ante}/${half}`
  const known = SOLVED.get(key)
  if (known) return known
  const small = Math.min(half, stack)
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
  const solved = { push: chosen(push), call: chosen(call) }
  SOLVED.set(key, solved)
  return solved
}

/**
 * Con che mani si entra in all-in a 10 e a 5 big blind se nessuno è ancora entrato, secondo quanti devono ancora parlare, bui compresi.
 * Tabelle nostre, arrotondate per ricordarle: stack uguali, ante pagato dal big blind. Contano le fiches, non i premi.
 * Le mani vengono da scripts/pushfold.mjs, che gioca anche i call multipli; fonte di confronto in docs/fonti.md.
 */
const AT_10: Record<number, string> = {
  // In nove dietro non ce ne sono mai: dice solo quali mani restano per ultime quando si stringe oltre la riga da 8.
  9: '77+, ATs+, KTs+, QTs+, JTs, AJo+',
  8: '33+, A7s+, K9s+, Q9s+, J9s+, T9s, ATo+, KQo',
  7: '22+, A4s+, K9s+, Q9s+, J9s+, T9s, 98s, ATo+, KJo+',
  6: '22+, A2s+, K9s+, Q9s+, J9s+, T8s+, 98s, A9o+, KJo+, QJo',
  5: '22+, A2s+, K8s+, Q9s+, J8s+, T8s+, 98s, 87s, A7o+, KTo+, QJo',
  4: '22+, A2s+, K6s+, Q8s+, J8s+, T8s+, 97s+, 87s, 76s, A4o+, KTo+, QTo+, JTo',
  3: '22+, A2s+, K4s+, Q8s+, J8s+, T7s+, 97s+, 86s+, 76s, 65s, A2o+, K9o+, QTo+, JTo',
  2: '22+, A2s+, K2s+, Q4s+, J7s+, T6s+, 96s+, 85s+, 75s+, 64s+, 54s, A2o+, K5o+, Q9o+, J9o+, T9o',
}
const AT_5: Record<number, string> = {
  8: '22+, A2s+, K8s+, Q9s+, J9s+, T9s, 98s, A7o+, KTo+, QJo',
  7: '22+, A2s+, K6s+, Q8s+, J9s+, T8s+, 98s, A5o+, KTo+, QTo+',
  6: '22+, A2s+, K5s+, Q8s+, J8s+, T8s+, 98s, A3o+, KTo+, QTo+, JTo',
  5: '22+, A2s+, K4s+, Q8s+, J8s+, T8s+, 97s+, 87s, 76s, A2o+, K9o+, QTo+, JTo',
  4: '22+, A2s+, K2s+, Q6s+, J7s+, T7s+, 97s+, 87s, 76s, A2o+, K8o+, Q9o+, JTo',
  3: '22+, A2s+, K2s+, Q3s+, J7s+, T7s+, 97s+, 86s+, 76s, A2o+, K5o+, Q8o+, J9o+, T9o',
  2: '22+, A2s+, K2s+, Q2s+, J4s+, T6s+, 96s+, 86s+, 76s, A2o+, K2o+, Q5o+, J8o+, T8o+, 98o',
}
/** Punti in meno a ogni raddoppio dello stack sopra i 10 big blind, e in più a ogni dimezzamento sotto i 5. Una regola nostra: nella fonte, da 10 a 20, vanno da 7,6 a 11,7. */
const PER_DOUBLING = 10

/**
 * Le mani di una serie dalla prima all'ultima che si aggiunge allargando: prima la tabella più stretta, poi quello che ci mette la successiva.
 * Dentro ogni gradino decide l'equity contro chi chiama, che ha più o meno la tabella indicata: a 5 big blind si chiama più largo.
 */
function inOrder(tables: Record<number, string>, callers: number): string[] {
  const steps = Object.keys(tables).map(Number).sort((a, b) => b - a).map((behind) => new Set(parseRange(tables[behind]).map(handName)))
  const called = new Set(parseRange(tables[callers]).map(handName))
  const caller = Float64Array.from(NAMES, (name) => Number(called.has(name)))
  const rank = NAMES.map((name, hand) => ({ name, step: steps.findIndex((step) => step.has(name)), equity: against(hand, caller).equity }))
  return rank.sort((a, b) => (a.step < 0 ? 99 : a.step) - (b.step < 0 ? 99 : b.step) || b.equity - a.equity).map(({ name }) => name)
}
const ORDER_10 = inOrder(AT_10, 8)
const ORDER_5 = inOrder(AT_5, 4)

/** Le prime mani dell'elenco fino a `wanted` combinazioni. Ogni mano entra intera, se così ci si avvicina. */
function first(order: string[], wanted: number): Combo[] {
  const range: Combo[] = []
  for (const name of order) {
    const combos = COMBOS[INDEX.get(name)!]
    if (range.length + combos.length / 2 > wanted) break
    range.push(...combos)
  }
  return range
}
const sizeOf = (names: string[]) => names.reduce((sum, name) => sum + COMBOS[INDEX.get(name)!].length, 0)

/**
 * Con che mani entrare in all-in per primi. `behind`: quanti devono ancora parlare; `stack`: in big blind, quello che si può giocare davvero:
 * il più corto tra il mio e il più lungo di loro, tolto l'ante a chi lo paga. Con 10 a testa, in due se ne giocano 9.
 * Tra 5 e 10 big blind si passa da una tabella all'altra una mano alla volta. Confrontata con una fonte da 5 a 20 big blind;
 * fuori di lì prosegue con la stessa regola. Con il solo big blind dietro decide il calcolo, che cambia se manca lo small blind (`deadSmall`).
 */
export function pushRange(behind: number, stack: number, deadSmall = false): Combo[] {
  if (behind === 1) return headsUp(stack, 1, deadSmall ? 0 : 0.5).push
  const [at10, at5] = [AT_10, AT_5].map((tables) => parseRange(tables[behind]))
  if (stack >= 10) return first(ORDER_10, Math.max(6, at10.length - PER_DOUBLING * Math.log2(stack / 10) * 13.26))
  if (stack <= 5) return first(ORDER_5, at5.length - PER_DOUBLING * Math.log2(stack / 5) * 13.26)
  const [deep, short] = [at10, at5].map((range) => new Set(range.map(handName)))
  const joining = ORDER_5.filter((name) => short.has(name) && !deep.has(name))
  const leaving = ORDER_10.filter((name) => deep.has(name) && !short.has(name))
  const near5 = Math.log2(10 / stack)
  return [...at10.filter((combo) => short.has(handName(combo))), ...first(joining, near5 * sizeOf(joining)), ...first(leaving, (1 - near5) * sizeOf(leaving))]
}

/**
 * Equity in più per chiamare un all-in quando altri devono ancora parlare e possono chiamare anche loro:
 * per ognuno, fino a tre, un punto a 10 big blind, due a 5, e mai più di sei in tutto: con pochissime fiches
 * chi entra dopo ingrossa anche il piatto. Regola nostra, misure in docs/fonti.md.
 */
export const extraForBehind = (behind: number, stack: number): number => Math.min(0.06, (0.01 * Math.min(3, behind) * 10) / stack)

/**
 * Le mani che contro un all-in con quel range valgono il prezzo, cioè l'equity minima.
 * Se altri devono ancora parlare serve di più. Non vale se qualcuno ha già chiamato prima di me.
 */
export function callRange(push: Combo[], price: number, { behind, stack } = { behind: 0, stack: 10 }): Combo[] {
  const needed = price + extraForBehind(behind, stack)
  const range = new Float64Array(N)
  for (const combo of push) {
    const hand = INDEX.get(handName(combo))!
    range[hand] += 1 / COMBOS[hand].length
  }
  return COMBOS.flatMap((combos, hand) => (against(hand, range).equity >= needed ? combos : []))
}
