import { createInterface } from 'node:readline'
import { parseArgs } from 'node:util'
import { simpleBot } from '../bots/simple.ts'
import { cardName, type Card } from '../engine/cards.ts'
import { describe, evaluate } from '../engine/evaluator.ts'
import { applyAction, createHand, type Action, type HandEvent, type HandState } from '../engine/hand.ts'
import { createRng, shuffledDeck } from '../engine/rng.ts'
import { viewFor, type PlayerView } from '../engine/view.ts'
import { callTerms, requiredEquity } from '../math/odds.ts'

const { values } = parseArgs({ options: { seed: { type: 'string' }, posti: { type: 'string', default: '6' } } })
const seed = values.seed ?? String(Date.now())
const seatCount = Number(values.posti)
if (!Number.isInteger(seatCount) || seatCount < 2 || seatCount > 9) {
  console.error('--posti deve essere un numero da 2 a 9')
  process.exit(1)
}

const HERO = 0
const BUY_IN = 200
const HELP = 'f = fold, k = check, c = call, b 20 = bet a 20, r 20 = raise a 20 in totale, a = all-in, q = esci'
const STREETS = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River', finished: 'Fine' }
const SUITS: Record<string, string> = { c: '♣', d: '♦', h: '♥', s: '♠' }

const show = (cards: Card[]) => cards.map((c) => cardName(c).replace('T', '10').replace(/[cdhs]$/, (s) => SUITS[s])).join(' ')

const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]()

function describeEvent(event: HandEvent, view: PlayerView): string {
  if (event.type === 'street') return `\n${STREETS[event.street]}: ${show(event.cards)}`
  const name = view.seats[event.seat].id
  if (event.type === 'blind') return `${name}: ${event.blind === 'small' ? 'small' : 'big'} blind ${event.amount}`
  const size = event.action === 'call' ? ` ${event.amount}` : event.action === 'bet' || event.action === 'raise' ? ` a ${event.to}` : ''
  return `${name}: ${event.action}${size}${event.allIn ? ' (all-in)' : ''}`
}

/** Traduce il testo digitato; null se non si capisce. Che sia legale lo decide il motore. */
function parseAction(text: string, view: PlayerView): Action | null {
  const [key, amount] = text.trim().toLowerCase().split(/\s+/)
  const raise = view.legal!.raise
  if (key === 'f') return { type: 'fold' }
  if (key === 'k') return { type: 'check' }
  if (key === 'c') return { type: 'call' }
  if (key === 'b') return { type: 'bet', to: Number(amount) }
  if (key === 'r') return { type: 'raise', to: Number(amount) }
  if (key === 'a') return raise ? { type: raise.type, to: raise.max } : { type: 'call' }
  return null
}

/** Chiede una mossa finché è valida; null per uscire. */
async function askHero(state: HandState): Promise<HandState | null> {
  const view = viewFor(state, HERO)
  const { canCheck, callAmount, raise } = view.legal!
  const me = view.seats[HERO]
  const made = view.board.length ? ` (${describe(evaluate([...me.hole!, ...view.board]))})` : ''
  const { pot, call } = callTerms(view.seats.map((s) => s.total), HERO, callAmount)
  const odds = Math.round(requiredEquity(pot, call) * 100)
  const options = [
    canCheck ? 'k check' : `f fold | c call ${callAmount} (pot odds: in pari col ${odds}% di equity)`,
    raise && `${raise.type === 'bet' ? 'b bet' : 'r raise'} da ${raise.min} a ${raise.max}`,
  ].filter(Boolean).join(' | ')
  console.log(`\n  Le tue carte: ${show(me.hole!)}${made}   Piatto: ${view.pot}   Stack: ${me.stack}`)
  for (;;) {
    process.stdout.write(`  ${options} > `)
    const { value, done } = await lines.next()
    if (done || value.trim().toLowerCase() === 'q') return null
    const action = parseAction(value, view)
    if (!action) {
      console.log(`  ${HELP}`)
      continue
    }
    try {
      return applyAction(state, action)
    } catch (error) {
      console.log(`  ${(error as Error).message}`)
    }
  }
}

function showResult(view: PlayerView) {
  const result = view.result!
  console.log()
  for (const seat of result.shown) {
    const { id, hole } = view.seats[seat]
    console.log(`${id} mostra ${show(hole!)}: ${describe(evaluate([...hole!, ...view.board]))}`)
  }
  if (result.refund) console.log(`${view.seats[result.refund.seat].id} riprende ${result.refund.amount} non chiamati`)
  result.pots.forEach((pot, i) => {
    const label = result.pots.length === 1 ? 'Piatto' : i === 0 ? 'Main pot' : `Side pot ${i}`
    console.log(`${label} ${pot.amount}: ${pot.winners.map((w) => `${view.seats[w.seat].id} vince ${w.amount}`).join(', ')}`)
  })
}

console.log(`LearnPoker, prova del motore. Bui 1/2, seed "${seed}".\n${HELP}`)
const rng = createRng(`${seed}/bot`)
let players = Array.from({ length: seatCount }, (_, i) => ({ id: i === HERO ? 'Tu' : `Bot${i}`, stack: BUY_IN }))

game: for (let hand = 0; ; hand++) {
  const button = hand % seatCount
  let state = createHand({ players, button, smallBlind: 1, bigBlind: 2, deck: shuffledDeck(`${seed}/${hand}`) })
  console.log(`\n=== Mano ${hand + 1} — bottone: ${players[button].id} ===`)
  let printed = 0
  const flush = () => {
    const view = viewFor(state, HERO)
    for (const event of view.log.slice(printed)) console.log(describeEvent(event, view))
    printed = view.log.length
  }
  flush()
  while (state.toAct !== null) {
    if (state.toAct === HERO) {
      const next = await askHero(state)
      if (!next) break game
      state = next
    } else {
      state = applyAction(state, simpleBot(viewFor(state, state.toAct), rng))
    }
    flush()
  }
  showResult(viewFor(state, HERO))
  console.log(state.seats.map((s) => `${s.id} ${s.stack}`).join(' | '))
  players = state.seats.map(({ id, stack }) => {
    if (stack === 0) console.log(`${id} ricompra ${BUY_IN}`)
    return { id, stack: stack || BUY_IN }
  })
}
console.log('\nCiao.')
process.exit(0)
