import { createInterface } from 'node:readline'
import { parseArgs } from 'node:util'
import { assignProfiles, playBotTurn, PROFILES } from '../bots/profiles.ts'
import { applyAction, createHand, type HandState } from '../engine/hand.ts'
import { createRng, shuffledDeck } from '../engine/rng.ts'
import { viewFor } from '../engine/view.ts'
import { callHint, eventLine, HELP, madeHand, parseAction, resultLines, showCards } from './testo.ts'

const HERO = 0
const BUY_IN = 200

function readOptions(): { seed: string; seatCount: number } {
  try {
    const { values } = parseArgs({ options: { seed: { type: 'string' }, posti: { type: 'string', default: '6' } } })
    if (/^[2-9]$/.test(values.posti)) return { seed: values.seed ?? String(Date.now()), seatCount: Number(values.posti) }
  } catch {
    // Opzione sconosciuta o senza valore: stesso messaggio.
  }
  console.error('Uso: npm run gioca -- [--posti N] [--seed testo]\n--posti va da 2 a 9 (di solito 6); con lo stesso --seed le carte sono le stesse.')
  process.exit(1)
}

const { seed, seatCount } = readOptions()
const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]()

/** Chiede una mossa finché è valida; null per uscire. */
async function askHero(state: HandState): Promise<HandState | null> {
  const view = viewFor(state, HERO)
  const { canCheck, callAmount, raise } = view.legal!
  const me = view.seats[HERO]
  const made = view.board.length ? ` (${madeHand(me.hole!, view.board)})` : ''
  const options = [
    canCheck ? 'k check' : `f fold | c call ${callAmount} (${callHint(view.seats, HERO, callAmount)})`,
    raise && `${raise.type === 'bet' ? 'b bet' : 'r raise'} da ${raise.min} a ${raise.max}`,
  ].filter(Boolean).join(' | ')
  console.log(`\n  Le tue carte: ${showCards(me.hole!)}${made}   Piatto: ${view.pot}   Stack: ${me.stack}`)
  for (;;) {
    process.stdout.write(`  ${options} > `)
    const { value, done } = await lines.next()
    if (done || value.trim().toLowerCase() === 'q') return null
    try {
      return applyAction(state, parseAction(value, view))
    } catch (error) {
      console.log(`  ${(error as Error).message}`)
    }
  }
}

console.log(`Fold School, prova del motore. Bui 1/2, seed "${seed}".\n${HELP}`)
const rng = createRng(`${seed}/bot`)
let players = Array.from({ length: seatCount }, (_, i) => ({ id: i === HERO ? 'Tu' : `Bot${i}`, stack: BUY_IN }))
const profiles = assignProfiles(seed, seatCount)
console.log(profiles.flatMap((id, seat) => (id ? [`${players[seat].id}: ${PROFILES[id].name}`] : [])).join(' | '))

game: for (let hand = 0; ; hand++) {
  const button = hand % seatCount
  let state = createHand({ players, button, smallBlind: 1, bigBlind: 2, deck: shuffledDeck(`${seed}/${hand}`) })
  console.log(`\n=== Mano ${hand + 1} — bottone: ${players[button].id} ===`)
  let printed = 0
  const flush = () => {
    const view = viewFor(state, HERO)
    for (const event of view.log.slice(printed)) console.log(eventLine(event, view))
    printed = view.log.length
  }
  flush()
  while (state.toAct !== null) {
    const next = state.toAct === HERO ? await askHero(state) : playBotTurn(state, profiles[state.toAct]!, rng)
    if (!next) break game
    state = next
    flush()
  }
  console.log(`\n${resultLines(viewFor(state, HERO)).join('\n')}`)
  console.log(state.seats.map((s) => `${s.id} ${s.stack}`).join(' | '))
  players = state.seats.map(({ id, stack }) => {
    if (stack === 0) console.log(`${id} ${id === 'Tu' ? 'ricompri' : 'ricompra'} ${BUY_IN}`)
    return { id, stack: stack || BUY_IN }
  })
}
console.log('\nCiao.')
process.exit(0)
