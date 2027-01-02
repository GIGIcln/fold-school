// Push/fold a più giocatori, con i call multipli giocati davvero: da qui vengono le mani delle tabelle di src/strategy/push.ts.
// node scripts/pushfold.mjs <giocatori dietro> <stack> [secondi]: stack uguali in big blind, tolto l'ante, che paga il big blind. Stampa JSON.
import { evaluate } from '../src/engine/evaluator.ts'
import { GRID, handName, parseRange } from '../src/strategy/ranges.ts'
import { versus } from '../src/strategy/push.ts'

const [behind, stack, seconds = 40] = process.argv.slice(2).map(Number)
const NAMES = GRID.flat()
const N = NAMES.length
const COMBOS = NAMES.map((name) => parseRange(name))
const EQUITY = Float64Array.from({ length: N * N }, (_, i) => versus(NAMES[Math.floor(i / N)], NAMES[i % N]))
const HAND = new Uint8Array(52 * 52)
COMBOS.forEach((combos, hand) => combos.forEach(([a, b]) => { HAND[a * 52 + b] = HAND[b * 52 + a] = hand }))

// Posto 0 apre o folda; gli altri possono solo chiamare. Gli ultimi due sono small blind e big blind.
const players = behind + 1
const posted = (seat) => (seat === behind ? 1 : seat === behind - 1 ? 0.5 : 0)
// Una decisione: posto, quanti hanno già chiamato (0, 1, 2 o più), mano.
const spot = (seat, calls, hand) => ((seat * 3 + Math.min(2, calls)) * N + hand) * 2
const regret = new Float64Array(players * 3 * N * 2)
const played = new Float64Array(players * 3 * N * 2)
const share = (table, at) => {
  const [yes, no] = [Math.max(0, table[at]), Math.max(0, table[at + 1])]
  return yes + no > 0 ? yes / (yes + no) : 0.5
}

const deck = Uint8Array.from({ length: 52 }, (_, i) => i)
const hands = new Uint8Array(players)
function deal(mine) {
  let from = 0
  if (mine) for (const card of mine) {
    const at = deck.indexOf(card)
    deck[at] = deck[from]
    deck[from++] = card
  }
  for (let i = from; i < 2 * players + 5; i++) {
    const at = i + Math.floor(Math.random() * (52 - i))
    const card = deck[at]
    deck[at] = deck[i]
    deck[i] = card
  }
  for (let seat = 0; seat < players; seat++) hands[seat] = HAND[deck[2 * seat] * 52 + deck[2 * seat + 1]]
}
const score = (seat) => evaluate([deck[2 * seat], deck[2 * seat + 1], ...deck.subarray(2 * players, 2 * players + 5)])

/** Quanto vince o perde chi è in all-in, in big blind, contando da prima di metterci lo stack. */
function result(seat, allIn) {
  let dead = 1
  for (const blind of [behind - 1, behind]) if (!allIn.includes(blind)) dead += posted(blind)
  if (allIn.length === 1) return dead
  const pot = allIn.length * stack + dead
  if (allIn.length === 2) return EQUITY[hands[seat] * N + hands[allIn[0] === seat ? allIn[1] : allIn[0]]] * pot - stack
  const mine = score(seat)
  let tied = 0
  for (const other of allIn) {
    const theirs = score(other)
    if (theirs > mine) return -stack
    if (theirs === mine) tied++
  }
  return pot / tied - stack
}
function others(from, allIn, table) {
  for (let seat = from; seat < players; seat++) if (Math.random() < share(table, spot(seat, allIn.length - 1, hands[seat]))) allIn.push(seat)
  return allIn
}

// Ognuno corregge le sue scelte secondo quanto si pente di non aver fatto l'altra (CFR a campione); in media si arriva all'equilibrio.
const stop = Date.now() + seconds * 1000
let round = 0
while (++round % 1024 || Date.now() < stop) {
  deal()
  const allIn = []
  for (let seat = 0; seat < players; seat++) {
    const at = spot(seat, Math.max(0, allIn.length - 1), hands[seat])
    const yes = share(regret, at)
    const [go, fold] = [result(seat, others(seat + 1, [...allIn, seat], regret)), -posted(seat)]
    const average = yes * go + (1 - yes) * fold
    regret[at] += go - average
    regret[at + 1] += fold - average
    played[at] += round * yes
    played[at + 1] += round * (1 - yes)
    if (Math.random() < yes) allIn.push(seat)
    else if (seat === 0) break
  }
}

const TRIES = 60_000
const measure = (hand) => {
  let [sum, squares] = [0, 0]
  for (let i = 0; i < TRIES; i++) {
    deal(COMBOS[hand][i % COMBOS[hand].length])
    const won = result(0, others(1, [0], played))
    sum += won
    squares += won * won
  }
  return [sum / TRIES, Math.sqrt((squares / TRIES - (sum / TRIES) ** 2) / TRIES)]
}
const range = (seat, calls) => NAMES.map((_, hand) => +share(played, spot(seat, calls, hand)).toFixed(3))
console.log(JSON.stringify({
  behind, stack, round, push: range(0, 0), value: NAMES.map((_, hand) => measure(hand).map((x) => +x.toFixed(4))),
  call: Array.from({ length: behind }, (_, i) => range(i + 1, 0)), over: Array.from({ length: behind }, (_, i) => range(i + 1, 1)),
}))
