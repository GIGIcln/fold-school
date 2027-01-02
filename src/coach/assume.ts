import { CALLED, effective, PROFILES, pushes, resize, SHORT, shortPush, type ProfileId } from '../bots/profiles.ts'
import { bigBlindSeat } from '../engine/blinds.ts'
import type { Card } from '../engine/cards.ts'
import { CATEGORY, categoryOf, evaluate } from '../engine/evaluator.ts'
import type { PlayerView } from '../engine/view.ts'
import { allCombos, type Combo } from '../math/equity.ts'
import { callRange } from '../strategy/push.ts'
import { BB_VS_BUTTON, handName, openRange, parseRange, percentOf } from '../strategy/ranges.ts'

/**
 * Quante mani suppone il coach, da come uno gioca. Sono scelte nostre, tutte qui: nessuna fonte le misura.
 * L'utente le vede in ogni consiglio, insieme alle combinazioni che ne escono.
 */
export const SHARES = {
  /** Su cento mani: chi entra senza rilanciare e il big blind che rilancia chi ha fatto limp. */
  limp: 35,
  bigBlindRaise: 10,
  /** Parte del range di chi ha rilanciato con cui si resta in gioco: nelle tabelle di PokerSkill il bottone, contro il cutoff, gioca il 19,5% contro il suo 28,2%. */
  answer: 0.7,
  /** Quanto resta a chi aveva già scelto di entrare e poi chiama un altro raise. */
  answerAgain: 0.5,
  /** Dopo il flop, la parte alta del range di prima, più i draw. Al river chi punta tiene anche i draw mancati: sono i bluff. */
  afterFlop: { bet: 0.5, raise: 0.25, call: 0.7 },
} as const
/** Il secondo raise, e dal terzo in poi. */
const THREE_BET = 'TT+, AJs+, KQs, AQo+'
const FOUR_BET = 'QQ+, AKs, AKo'
/** Le mani che di solito rilanciano ancora: chi chiama e basta non le ha. */
export const STRONG = 'QQ+, AKs, AKo'

/** Dopo il flop, quanto cambia le parti qui sopra un profilo che si vede. Prima del flop si usano gli intervalli mostrati al tavolo. */
const AFTER_FLOP: Record<ProfileId, { bets: number; calls: number; bluffs: boolean }> = {
  roccia: { bets: 0.6, calls: 0.75, bluffs: false },
  station: { bets: 0.7, calls: 1.3, bluffs: false },
  solido: { bets: 1, calls: 1, bluffs: true },
  maniaco: { bets: 1.6, calls: 1.2, bluffs: true },
}
const middle = ([low, high]: [number, number]) => (low + high) / 2
/** Allarga o restringe un range di prima del flop, senza superare il massimo di mani che quel profilo gioca. */
export function fit(range: Combo[], profile: ProfileId | null, what: 'enters' | 'raises'): Combo[] {
  if (!profile) return range
  const factor = middle(PROFILES[profile][what]) / middle(PROFILES.solido[what])
  return factor > 1 ? resize(range, Math.max(percentOf(range), Math.min(PROFILES[profile].enters[1], percentOf(range) * factor))) : scale(range, factor)
}

/** Sotto queste combinazioni un range sarebbe una certezza che non abbiamo. */
const FEWEST = 12
/** Outs per scala o colore da cui un draw tiene in gioco: open-ended e flush draw. */
const DRAW = 8

export interface Supposed {
  seat: number
  /** Le mani possibili, tolte le carte che vedo. */
  range: Combo[]
  /** Quelle di prima del flop, tutte: anche con le carte che vedo. */
  before: Combo[]
  percent: number
  text: string
}

const key = (combo: Combo) => Math.max(...combo) * 52 + Math.min(...combo)
export const holds = (range: Combo[], hand: Combo) => range.some((combo) => key(combo) === key(hand))
const top = (percent: number) => resize([], percent)
const scale = (range: Combo[], factor: number) => (factor === 1 ? range : resize(range, Math.min(100, percentOf(range) * factor)))
const drop = (range: Combo[], text: string) => {
  const gone = new Set(parseRange(text).map(handName))
  return range.filter((combo) => !gone.has(handName(combo)))
}

/** Con che mani apre un posto. In due non c'è una tabella: si suppone quella del bottone. */
export function opening(view: PlayerView, seat: number): Combo[] {
  const seats = view.seats.length
  if (seats === 2) return openRange(0, 0, 3)!.range
  return openRange(seat, view.button, seats, view.deadSmall)?.range ?? top(SHARES.bigBlindRaise)
}

/** "il 16%", "l’8%". */
export function share(percent: number): string {
  const whole = Math.round(percent)
  if (whole < 1) return 'meno dell’1%'
  return /^(1|11|8\d?)$/.test(String(whole)) ? `l’${whole}%` : `il ${whole}%`
}

/** Le mani di prima del flop e, in parole, da dove vengono. */
function beforeFlop(view: PlayerView, seat: number, profile: ProfileId | null, tournament: boolean): { range: Combo[]; why: string } {
  let range: Combo[] | null = null
  let why = view.street === 'preflop' ? 'non ha ancora scelto, può avere qualsiasi mano' : 'prima del flop non ha dovuto scegliere, poteva avere qualsiasi mano'
  let raises = 0
  let raiser = seat
  let first = seat
  let level = 0
  /** Torneo: con pochi big blind, chi risponde a un raise mettendo tutto sceglie le mani dal prezzo. */
  const allIn = (to: number) => tournament && effective(view, seat, [raiser]) <= SHORT * view.bigBlind && to >= effective(view, seat, [raiser])
  const answers = () => fit(callRange(shortPush(view, first) ?? opening(view, first), CALLED), profile, 'enters')
  for (const event of view.log) {
    if (event.type !== 'action' || event.street !== 'preflop') continue
    const mine = event.seat === seat
    if (event.action === 'raise') {
      const short = mine && raises > 0 && allIn(event.to)
      raises++
      if (raises === 1) first = event.seat
      raiser = event.seat
      level = event.to
      if (!mine) continue
      const push = tournament && raises === 1 ? shortPush(view, seat) : null
      if (push || short) {
        range = push ? scale(push, profile ? pushes(profile) : 1) : answers()
        why = push ? 'è entrato in all-in con pochi big blind, vale la tabella degli all-in' : 'ha risposto a un raise con un all-in, con pochi big blind'
        continue
      }
      range = fit(raises === 1 ? opening(view, seat) : parseRange(raises === 2 ? THREE_BET : FOUR_BET), profile, 'raises')
      why = raises > 1 ? 'ha rilanciato un raise'
        : view.seats.length === 2 ? 'ha rilanciato, e in due supponiamo la tabella del bottone'
        : seat === bigBlindSeat(view) ? 'ha rilanciato dal big blind' : 'ha rilanciato per primo, vale la tabella del suo posto'
    } else if (event.action === 'call' && mine) {
      if (raises > 0 && allIn(level)) {
        range = answers()
        why = 'ha chiamato un all-in con pochi big blind'
      } else if (raises === 0) {
        range = fit(top(SHARES.limp), profile, 'enters')
        why = 'ha fatto call senza rilanciare'
      } else if (range) {
        range = scale(range, SHARES.answerAgain)
        why = 'aveva già scelto di giocare, poi ha chiamato un raise'
      } else {
        const defends = raises === 1 && view.seats.length > 2 && raiser === view.button && seat === bigBlindSeat(view)
        const base = defends ? parseRange(BB_VS_BUTTON)
          : raises === 1 ? scale(opening(view, raiser), SHARES.answer) : parseRange(THREE_BET)
        // Una station rilancia di rado: chiama anche con le mani più forti. Contro una 3-bet non si toglie niente a nessuno.
        range = fit(raises > 1 || profile === 'station' ? base : drop(base, STRONG), profile, 'enters')
        why = defends ? 'ha difeso il big blind contro il bottone' : 'ha chiamato un raise'
      }
    }
  }
  return { range: range ?? allCombos([]), why }
}

/** Vero se mancano una carta alla scala o al colore, con almeno otto outs. */
function hasDraw(combo: Combo, board: Card[], shared: Map<Card, number>): boolean {
  const cards = [...combo, ...board, 0]
  let outs = 0
  for (const [card, common] of shared) {
    if (card === combo[0] || card === combo[1]) continue
    cards[cards.length - 1] = card
    const score = evaluate(cards)
    if (categoryOf(score) >= CATEGORY.straight && score > common && ++outs >= DRAW) return true
  }
  return false
}

/** Quello che resta di un range dopo una mossa su questo board: la parte più alta, più i draw. Al river i draw mancati restano solo a chi punta. */
export function narrow(range: Combo[], board: Card[], move: 'bet' | 'raise' | 'call', profile: ProfileId | null = null): Combo[] {
  const style = AFTER_FLOP[profile ?? 'solido']
  const share = Math.min(0.95, SHARES.afterFlop[move] * (move === 'call' ? style.calls : style.bets))
  const scored = range.map((combo) => ({ combo, score: evaluate([...combo, ...board]) })).sort((a, b) => b.score - a.score)
  const last = scored[Math.min(scored.length, Math.max(FEWEST, Math.ceil(scored.length * share))) - 1].score
  // I draw si guardano prima dell'ultima carta: al river sono quelli mancati.
  const drawing = move === 'call' ? board.length < 5 : style.bluffs && (move === 'bet' || board.length < 5)
  const known = board.slice(0, 4)
  // La carta dopo, con il punto che darebbe a tutti.
  const next = drawing && new Map(Array.from({ length: 52 }, (_, card) => card).filter((card) => !known.includes(card)).map((card) => [card, evaluate([...known, card])]))
  return scored.filter(({ combo, score }) => score >= last || (next && hasDraw(combo, known, next))).map(({ combo }) => combo)
}

/** Che mani suppone il coach per ogni avversario ancora in gioco. `known`: i profili, solo se l'utente li vede. */
export function suppose(view: PlayerView, known: (ProfileId | null)[], tournament = false): Supposed[] {
  const mine = view.seats[view.seat].hole as Combo
  const possible = allCombos([...mine, ...view.board]).length
  return view.seats.flatMap(({ id, folded }, seat) => {
    if (seat === view.seat || folded) return []
    const profile = known[seat]
    const { range: start, why } = beforeFlop(view, seat, profile, tournament)
    const free = (range: Combo[]) => range.filter((combo) => !combo.some((card) => mine.includes(card) || view.board.includes(card)))
    let range = free(start)
    for (let percent = percentOf(start); range.length < FEWEST; percent += 1) range = free(resize(start, percent))

    const board: Card[] = []
    const moves: string[] = []
    for (const event of view.log) {
      if (event.type === 'street') board.push(...event.cards)
      else if (event.type === 'action' && event.street !== 'preflop' && event.seat === seat && event.action !== 'check' && event.action !== 'fold') {
        range = narrow(range, board, event.action, profile)
        moves.push(`${{ bet: 'puntato', raise: 'rilanciato', call: 'chiamato' }[event.action]} al ${event.street}`)
      }
    }
    const percent = (range.length / possible) * 100
    const story = [why, moves.length && `poi ha ${moves.join(', ')}`].filter(Boolean).join('; ')
    const as = profile ? ` Conto che è ${PROFILES[profile].name.toLowerCase()}.` : ''
    return [{ seat, range, before: start, percent, text: `Suppongo che ${id} abbia ${range.length} combinazioni, ${share(percent)}: ${story}.${as}` }]
  })
}
