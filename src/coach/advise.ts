import { effective, playable, pushTable, resize, SHORT, SMALLEST_CHIP, type ProfileId } from '../bots/profiles.ts'
import { bigBlindSeat } from '../engine/blinds.ts'
import { rankOf, type Card } from '../engine/cards.ts'
import { CATEGORY, categoryOf, evaluate } from '../engine/evaluator.ts'
import { buildPots } from '../engine/pots.ts'
import { takeRake } from '../engine/rake.ts'
import { createRng } from '../engine/rng.ts'
import type { PlayerView } from '../engine/view.ts'
import { num, pct } from '../course/numbers.ts'
import { equity, type Combo, type EquityResult } from '../math/equity.ts'
import { bubbleFactor } from '../math/icm.ts'
import { callTerms, hitProbability, impliedOddsNeeded, requiredEquity } from '../math/odds.ts'
import { improvingOuts } from '../math/outs.ts'
import { callRange, extraForBehind } from '../strategy/push.ts'
import { BB_VS_BUTTON, openRange, parseRange, percentOf } from '../strategy/ranges.ts'
import { fit, holds, narrow, share as quota, SHARES, STRONG, suppose, type Supposed } from './assume.ts'
import { playPrize, pushPrize, type PrizeEv, type Rival } from './prize.ts'

export type Move = 'fold' | 'check' | 'call' | 'bet' | 'raise'
export const TOPICS = ['preflop-apertura', 'preflop-risposta', 'difesa-bb', 'prezzo', 'draw', 'valore', 'bluff', 'push-fold'] as const
/** Collega la decisione a una lezione. */
export type Topic = (typeof TOPICS)[number]

export interface Assumption { seat: number; text: string; combos: number; percent: number }

export interface Advice {
  /** Più di una se la differenza è dentro il margine: la prima è di poco la migliore. */
  best: Move[]
  /** Mosse che non sono la prima scelta, ma neanche un errore. */
  okay: Move[]
  /** L'importo normale, se puntare o rilanciare è tra le mosse consigliate o tollerate. */
  to: number | null
  /** Il più che un avversario può pareggiare: le fiches oltre questo importo tornano indietro. */
  reach: number
  /** EV calcolato, oppure regola pratica. */
  basis: 'calcolo' | 'regola'
  numbers: {
    /** Con più piatti, la quota di tutte le fiches in palio che spetta in media a chi chiede. */
    equity: number
    /** Scarto che la simulazione supera circa una volta su 20; 0 se i casi sono contati tutti. */
    error: number
    /** Equity che serve per andare in pari, rake compreso. Null se non c'è niente da chiamare, o se decide la tabella di apertura. */
    required: number | null
    callEv: number | null
    /** Piatto prima del call e fiches che il call rischia davvero. */
    pot: number
    call: number
    /** Quanto trattiene la sala se si vince adesso. */
    rake: number
    /** Carte che alla prossima street migliorano il punto; null prima del flop e al river. */
    outs: number | null
  }
  /** Solo nei tornei, quando la mossa decide quasi tutto: il premio atteso, in punti su 100. */
  prize?: {
    /** La mossa confrontata con il fold e, se è un raise, il suo importo. */
    move: 'call' | 'raise'
    to: number | null
    fold: number
    play: number
    error: number
    /** Equity che servirebbe contando solo le fiches; `numbers.required` conta i premi. Null se non c'è un raise davanti. */
    chips: number | null
  }
  /** Solo gli avversari contro cui si calcola l'equity: chi deve ancora rispondere a una puntata non c'è. */
  assumptions: Assumption[]
  why: string[]
  /** I conti, riga per riga, da rifare a mano. */
  calc: string[]
  topic: Topic
}

/** Le regole pratiche del coach. Dove una fonte o una lezione le dà, lo dice il commento; le altre sono scelte nostre. */
const RULES = {
  /** Distanza dal prezzo, in equity, sotto cui call e fold valgono uguale. */
  margin: 0.03,
  /** Se dopo il call resta da giocare meno di questa parte del piatto, l'EV del call basta a decidere. */
  littleLeft: 0.5,
  /** Una puntata che impegna più di questa parte delle fiches diventa un all-in. */
  most: 0.6,
  /** Quanta parte delle fiches che restano si può sperare di vincere quando un draw o un set si chiude. */
  implied: 1 / 3,
  /** Si punta per valore se, contro chi chiamerebbe, l'equity supera di tanto la parte che spetta a ognuno. */
  value: 1.2,
  /** Lo stesso per rilanciare, contro mani più forti: chi ha puntato e chiama un raise ne tiene circa metà. */
  raiseValue: 1.4,
  /** Da qui in su, al river e parlando per ultimi, non puntare è un errore. */
  clearValue: 1.6,
  /** Puntata, in parti di piatto; raise dopo il flop, in volte la puntata. */
  bet: 0.5,
  raise: 3,
  /** Outs per scala o colore da cui si può puntare senza avere ancora il punto. */
  semiBluff: 8,
  /** Lezione Preflop: aprire a 3 big blind, più uno per ogni limp; 3-bet da 3 volte in posizione, 4 fuori. */
  open: 3,
  inPosition: 3,
  outOfPosition: 4,
  /** Per ogni limp davanti si toglie un quinto della tabella, dalle mani più deboli. */
  perLimper: 0.8,
  /** Sopra questa percentuale di mani il range di chi apre è largo, e la 3-bet per valore si allarga. */
  wide: 25,
  /** Nei tornei, da quale bubble factor in su il coach lo scrive. */
  bubble: 1.3,
  /** Fino a quanti giocatori dietro un all-in per primi si controlla anche in premi: con di più i call da supporre sono troppi. */
  few: 3,
} as const
/** Contro chi apre con molte mani si rilancia anche con queste (lezione Preflop, small blind contro bottone). */
const WIDE_VALUE = 'TT+, AQs+, AKo'

interface Choice {
  best: Move[]; okay?: Move[]; basis: Advice['basis']; topic: Topic; why: string[]
  /** L'importo, se non è quello normale. */
  to?: number
  prize?: Advice['prize']
  /** I conti di un all-in per primi. */
  calc?: string[]
  /** Foldare non ha senso: nessuna mano mi batte. */
  sure?: true
}

/**
 * Il consiglio per chi deve parlare, dalla sola vista del suo posto. `known`: profili solo se l'utente li ha resi visibili.
 * `prizes`: i premi su 100 dal primo posto, solo nei tornei.
 */
export function advise(view: PlayerView, known: (ProfileId | null)[], prizes?: number[]): Advice {
  const supposed = suppose(view, known, prizes !== undefined)
  const plain = read(view, supposed, known, prizes)
  const spot = wholeStack(plain) ?? plain
  const choice = (view.street === 'preflop' ? preflop : postflop)(spot, plain)
  const { best, okay = [], basis, topic, why, prize } = prizes ? inTournament(spot, choice) : choice
  const to = [...best, ...okay].some((move) => move === 'bet' || move === 'raise') ? choice.to ?? usual(spot) : null
  const opening = topic === 'preflop-apertura' || (spot.short !== null && spot.short.raiser === null)
  const { share, error, required, ev, pot, call, rake, outs } = spot
  return {
    best, okay, to, basis, topic, why, ...(prize && { prize }),
    reach: Math.max(...spot.supposed.map(({ seat }) => view.seats[seat].committed + view.seats[seat].stack)),
    numbers: {
      equity: share, error, pot, call, rake, outs: outs?.total ?? null,
      required: opening || call === 0 ? null : required, callEv: opening || call === 0 ? null : ev,
    },
    assumptions: spot.inside.map(({ seat, text, range, percent }) => ({ seat, text, combos: range.length, percent })),
    calc: opening ? choice.calc ?? [] : spot.calc,
  }
}

type Spot = ReturnType<typeof read>

/** Torneo, prima del flop, con pochi big blind in gioco: quante fiches, e contro chi se qualcuno ha già rilanciato. Null se c'è più spazio. */
function shortStack(view: PlayerView) {
  const raiser = facing(view)?.raiser ?? null
  const stack = effective(view, view.seat, raiser === null ? others(view) : [raiser])
  return view.street === 'preflop' && stack <= SHORT * view.bigBlind ? { stack, raiser } : null
}
const others = (view: PlayerView) => view.seats.flatMap(({ folded }, seat) => (seat !== view.seat && !folded ? [seat] : []))

/** Con pochi big blind un raise normale si valuta come se chi l'ha fatto mettesse già tutto quello che può perdere contro di me. Null se non serve. */
function wholeStack({ view, short, supposed, known, prizes, inside }: Spot): Spot | null {
  if (!short || short.raiser === null || view.seats[short.raiser].total >= short.stack) return null
  const { stack, raiser } = short
  const seats = view.seats.map((s, seat) => (seat === raiser ? { ...s, total: stack, committed: stack, stack: playable(s) - stack } : s))
  const legal = { ...view.legal!, callAmount: stack - view.seats[view.seat].total }
  return read({ ...view, seats, currentBet: stack, legal }, supposed, known, prizes, inside)
}

/** Tutti i numeri della decisione. `within`: chi è già dentro, se non si capisce dalle puntate. */
function read(view: PlayerView, supposed: Supposed[], known: (ProfileId | null)[], prizes?: number[], within?: Supposed[]) {
  const me = view.seats[view.seat]
  const hole = me.hole as Combo
  const legal = view.legal!
  const { callAmount } = legal
  // Se c'è da chiamare si conta solo chi è già dentro: gli altri devono ancora rispondere, e si suppone che foldino.
  const inside = within ?? (callAmount === 0 ? supposed
    : supposed.filter(({ seat }) => view.seats[seat].allIn || view.seats[seat].committed === view.currentBet))
  const undecided = supposed.filter((s) => !inside.includes(s))
  const out = (seat: number) => view.seats[seat].folded || undecided.some((s) => s.seat === seat)
  const { pot, call } = callTerms(view.seats.map((s, seat) => ({ ...s, folded: out(seat) })), view.seat, callAmount)

  const matched = me.total + call
  const pots = buildPots(view.seats.map(({ total }, seat) => ({ amount: Math.min(total, matched) + (seat === view.seat ? call : 0), folded: out(seat) })))
  pots[0].amount += view.seats.reduce((sum, s) => sum + s.ante, 0)
  const played = pots.map(({ amount, eligible }) => {
    const rivals = inside.filter(({ seat }) => eligible.includes(seat))
    const odds = rivals.length ? against(hole, rivals.map(({ range }) => range), view.board) : null
    return { amount, rivals, ...(odds ?? { equity: 1, win: 1, standardError: 0 }) }
  })
  // Se al massimo posso dividerlo, quel piatto non paga rake quando ne prendo una parte.
  const rakes = view.rake ? takeRake(played.map(({ amount, win, equity: mine }) => ({ amount, split: win === 0 && mine > 0 })), view.rake) : pots.map(() => 0)
  const shares = played.map(({ amount, rivals, equity: mine, win, standardError }, i) => {
    // Un piatto diviso non paga rake.
    return { amount, net: amount - rakes[i], rivals, mine, split: mine - win, gross: win * (amount - rakes[i]) + (mine - win) * amount, spread: standardError * amount }
  })
  const sum = (pick: (share: (typeof shares)[number]) => number) => shares.reduce((total, share) => total + pick(share), 0)
  const net = sum((s) => s.net)
  const ev = sum((s) => s.gross) - call
  const share = shares.length === 1 ? shares[0].mine : Math.min(1, sum((s) => s.gross) / net)

  const left = me.stack - callAmount
  const theirs = Math.max(0, ...inside.map(({ seat }) => view.seats[seat].stack))
  const behind = Math.min(left, theirs)
  const short = prizes ? shortStack(view) : null
  const potAfter = pot + call
  // Prima del flop, se nessuno ha rilanciato, un call non decide niente: chi è all-in per il buio non conta come raise.
  const settled = view.street !== 'preflop' || facing(view) !== null
  const decides = prizes && callAmount > 0 && inside.length > 0 && settled && (short ? short.raiser !== null && view.seats[short.raiser].total >= short.stack : behind <= RULES.littleLeft * potAfter)
  const prize = decides ? inPrizes() : null
  /** Con un avversario solo l'equity decide da sola; con più d'uno contano anche i piatti e chi esce. */
  function inPrizes() {
    const alone = inside.length === 1 && played.length === 1
    const spot = { view, call, prizes: prizes! }
    const odds = { win: played[0].win, tie: 2 * (played[0].equity - played[0].win) }
    const ev = alone
      ? playPrize({ ...spot, rivals: inside, odds })
      : widening(inside.map(({ range }) => range), (ranges) => playPrize({ ...spot, hole, rng: createRng('premi'), rivals: inside.map(({ seat }, i) => ({ seat, range: ranges[i] })) }))
    // Se qualcuno ha già chiamato la regola non vale: il conto è già contro tutti.
    const extra = view.street === 'preflop' && inside.length === 1 ? extraForBehind(undecided.length, Math.min(playable(me), playable(view.seats[inside[0].seat])) / view.bigBlind) : 0
    return { ...ev, extra, odds: alone ? odds : null, gap: (alone ? share - ev.required : (ev.play - ev.fold) / (ev.win - ev.lose)) - extra }
  }
  const gap = prize?.gap ?? ev / net
  return {
    view, me, hole, legal, supposed, known, inside, undecided, pot, call, ev, share, prizes, short, prize, chips: call / net,
    required: prize ? Math.max(0, share - gap) : call / net,
    rake: rakes.reduce((a, b) => a + b, 0),
    error: (2 * Math.sqrt(sum((s) => s.spread ** 2))) / sum((s) => s.amount),
    /** Quanto l'equity supera il prezzo. */
    gap,
    /** Fiches che dopo il call si possono ancora puntare. */
    behind,
    potAfter,
    outs: view.board.length === 3 || view.board.length === 4 ? countOuts(hole, view.board) : null,
    calc: [...(within ? [`Conto come se ${view.seats[facing(view)!.raiser].id} avesse già messo ${view.currentBet}.`] : []), ...steps(view, shares, { pot, call, net, ev, undecided }), ...(prize ? prizeSteps(view, prize, inside, undecided.length) : [])].map((line) => (within ? line.replaceAll('del call', 'dell’all-in').replace('Se chiami', 'Se vai all-in').replace('se chiami', 'se vai all-in') : line)),
  }
}

/** Con tanti avversari ogni prova costa di più: se ne fanno meno, e l'errore resta sotto un punto. */
const against = (hero: Combo, opponents: Combo[][], board: Card[]): EquityResult => {
  const options = { rng: createRng('coach'), samples: opponents.length > 3 ? 5_000 : 20_000, exactLimit: 250_000 }
  return widening(opponents, (ranges) => equity({ hero, opponents: ranges, board }, options))
}
function widening<T>(opponents: Combo[][], run: (opponents: Combo[][]) => T): T {
  for (let percent = 10; ; percent += 10) {
    try {
      return run(opponents)
    } catch (error) {
      // Range così stretti che non possono esistere insieme: si allargano tutti finché c'è posto.
      if (percent > 100) throw error
      opponents = opponents.map((range) => resize(range, Math.max(percent, percentOf(range))))
    }
  }
}

const chips = (value: number) => num(value, 1)
const signed = (value: number) => `${value > 0 ? '+' : ''}${chips(value)}`

const points = (value: number) => num(value, 2)
/** La differenza tra i due numeri come sono scritti, così chi rifà il conto trova lo stesso. */
const gain = (play: number, fold: number) => `${points(play)} − ${points(fold)} = ${signedPoints((Math.round(play * 100) - Math.round(fold * 100)) / 100)} punti.`
const signedPoints = (value: number) => `${value > 0 ? '+' : ''}${points(value)}`

/** Il prezzo in premi, da rifare a mano. */
function prizeSteps(view: PlayerView, { fold, play, win, lose, tie, required, extra, odds, error }: PrizeEv & { extra: number; odds: { win: number; tie: number } | null }, inside: Supposed[], behind: number): string[] {
  return [
    ...(odds ? [
      `In premi, su 100 punti: se foldi e il piatto va a ${view.seats[inside[0].seat].id} ne vali ${points(fold)}, se vinci ${points(win)}, se perdi ${points(lose)}.`,
      `Prezzo in premi: (${points(fold)} − ${points(lose)}) / (${points(win)} − ${points(lose)}) = ${pct(required)}.`,
    ] : [`In premi, su 100 punti: se foldi ne vali ${points(fold)}, se chiami ${points(play)} (±${points(error)}). Gli esiti contro tutti insieme sono simulati.`]),
    ...(extra ? [`Più ${num(extra * 100, 1)} punti di equity, perché ${behind === 1 ? 'uno può' : `in ${behind} possono`} ancora chiamare${odds ? `: ne serve ${pct(required + extra)}` : ''}. È una regola nostra.`] : []),
    ...(odds ? [`Se chiami, in media: ${[[odds.win, win, ''], [odds.tie, tie, ' (se dividete)'], [1 - odds.win - odds.tie, lose, ' (se perdi)']]
      .filter(([chance, value], i) => i === 0 || ((chance as number) >= 0.0005 && (value as number) > 0)).map(([chance, value, when]) => `${pct(chance as number)} × ${points(value as number)}${when}`).join(' + ')} = ${points(play)}.`] : []),
    `Premio atteso del call: ${gain(play, fold)}`,
  ]
}

function steps(view: PlayerView, shares: { amount: number; net: number; rivals: Supposed[]; mine: number; split: number; gross: number }[],
  { pot, call, net, ev, undecided }: { pot: number; call: number; net: number; ev: number; undecided: Supposed[] }): string[] {
  if (call === 0) return []
  const taken = pot + call - net
  const names = (list: Supposed[]) => list.map(({ seat }) => view.seats[seat].id).join(', ')
  const back = (gross: number, mine: number, prize: number) => {
    // I pareggi non pagano rake: la differenza si scrive solo se si vede.
    const extra = gross - mine * prize
    return `${pct(mine)} × ${num(prize)}${extra >= 0.05 ? ` + ${chips(extra)} (i pareggi non pagano rake)` : ''} = ${chips(gross)}`
  }
  const single = shares.length === 1
  return [
    `In palio: ${num(pot)} nel piatto + ${num(call)} tue${taken ? ` − ${num(taken)} di rake` : ''} = ${num(net)}.`,
    `Prezzo: ${num(call)} / ${num(net)} = ${pct(call / net)}.`,
    ...(single
      ? [`Ti torna in media: ${back(shares[0].gross, shares[0].mine, shares[0].net)}.`]
      : shares.map(({ gross, mine, net: prize, rivals }, i) =>
        `${i === 0 ? 'Main pot' : `Side pot ${i}`}, ${rivals.length ? `contro ${names(rivals)}` : 'senza avversari'}: ${back(gross, mine, prize)}.`)),
    `EV del call: ${chips(ev + call)} − ${num(call)} = ${signed(ev)} fiches.`,
    ...(single ? [] : ['Ogni piatto è contato da solo: con più avversari all-in il risultato è un po’ approssimato.']),
    ...(undecided.length ? [`${undecided.length === 1 ? 'Deve' : 'Devono'} ancora rispondere ${names(undecided)}: il conto suppone che ${undecided.length === 1 ? 'foldi' : 'foldino'}.`] : []),
  ]
}

/** Le carte che migliorano il punto, divise per punto raggiunto, dal più forte. */
function countOuts(hole: Combo, board: Card[]) {
  const reached = [...improvingOuts(hole, board)].sort(([a], [b]) => b - a).map(([category, cards]) => ({ category, count: cards.length }))
  const total = reached.reduce((sum, { count }) => sum + count, 0)
  const made = categoryOf(evaluate([...hole, ...board]))
  const strong = made < CATEGORY.straight ? reached.filter(({ category }) => category >= CATEGORY.straight && category !== CATEGORY.fullHouse && category !== CATEGORY.quads) : []
  return { total, reached, draw: strong.reduce((sum, { count }) => sum + count, 0), next: hitProbability(total, 52 - 2 - board.length, 1) }
}
const TO_POINT = ['', 'la coppia', 'la doppia coppia', 'il tris', 'la scala', 'il colore', 'il full', 'il poker', 'la scala colore']

/** Porta l'importo dentro i limiti; se dopo resterebbe poco, tutto. */
function amount({ legal, prizes }: Spot, target: number): number {
  const { min, max } = legal.raise!
  const chip = prizes ? SMALLEST_CHIP : 1
  const to = Math.min(max, Math.max(min, Math.round(target / chip) * chip))
  return to >= max * RULES.most ? max : to
}

const limps = (view: PlayerView) => view.log.filter((e) => e.type === 'action' && e.street === 'preflop' && e.action === 'call').length
const place = (view: PlayerView, seat: number) => (seat - view.button - 1 + view.seats.length) % view.seats.length
/** Il rilancio a cui si risponde prima del flop: chi l'ha fatto, quanti l'hanno già chiamato, e se dal flop parlo dopo di lui. */
function facing(view: PlayerView) {
  const last = view.log.findLastIndex((e) => e.type === 'action' && e.action === 'raise')
  const event = view.log[last]
  if (event?.type !== 'action') return null
  const callers = view.log.slice(last).filter((e) => e.type === 'action' && e.action === 'call').length
  return { raiser: event.seat, callers, after: place(view, view.seat) > place(view, event.seat) }
}

/** L'importo normale di una puntata o di un raise adesso. */
function usual(spot: Spot): number {
  const { view, legal } = spot
  if (view.street !== 'preflop') return amount(spot, legal.canCheck ? view.pot * RULES.bet : view.currentBet * RULES.raise)
  const raise = facing(view)
  return amount(spot, raise ? view.currentBet * ((raise.after ? RULES.inPosition : RULES.outOfPosition) + raise.callers) : view.bigBlind * (RULES.open + limps(view)))
}

const flip = (gap: number): Move[] => (gap >= 0 ? ['call', 'fold'] : ['fold', 'call'])
const near = (gap: number) => Math.abs(gap) <= RULES.margin

/** Call o fold secondo l'EV. */
function byPrice(spot: Spot, topic: Topic): Choice {
  const { gap } = spot
  if (near(gap)) return { best: flip(gap), basis: 'calcolo', topic, why: ['La tua equity è a meno di 3 punti da quella che serve: call e fold valgono quasi uguale.'] }
  return gap > 0
    ? { best: ['call'], basis: 'calcolo', topic, why: ['La tua equity supera quella che serve.'] }
    : { best: ['fold'], basis: 'calcolo', topic, why: ['La tua equity non arriva a quella che serve.'] }
}

function preflop(spot: Spot, plain: Spot): Choice {
  const { view, legal, hole } = spot
  if (spot.short) return spot.short.raiser === null ? enterShort(spot, spot.short.stack) : answerShort(spot, plain, spot.short.stack)
  const raises = view.log.flatMap((e) => (e.type === 'action' && e.action === 'raise' ? [e] : []))
  return raises.length === 0 ? enter(spot) : answer(spot, raises.length, raises.at(-1)!.seat, view.seat === bigBlindSeat(view) && !entered(view), legal, hole)
}
const entered = (view: PlayerView) => view.log.some((e) => e.type === 'action' && e.seat === view.seat && e.action !== 'check')

/** Nessuno ha rilanciato: decide la tabella del posto. */
function enter(spot: Spot): Choice {
  const { view, legal, hole } = spot
  const topic: Topic = 'preflop-apertura'
  const limpers = limps(view)
  const size = legal.raise && usual(spot) === legal.raise.max ? 'Dopo un raise normale ti resterebbe poco: metti tutto.'
    : limpers ? 'L’importo consigliato: 3 big blind, più uno per ogni limp.' : 'L’importo consigliato: 3 big blind.'
  if (legal.canCheck) {
    return legal.raise && holds(parseRange(WIDE_VALUE), hole)
      ? { best: ['raise'], okay: ['check'], basis: 'regola', topic, why: ['È tra le mani migliori: rilancia per far pagare chi è entrato con meno.', size] }
      : { best: ['check'], okay: legal.raise ? ['raise'] : [], basis: 'regola', topic, why: ['Vedi il flop gratis: la mano non è tra quelle con cui conviene rilanciare dal big blind.'] }
  }
  const headsUp = view.seats.length === 2
  const { range } = headsUp ? openRange(0, 0, 3)! : openRange(view.seat, view.button, view.seats.length, view.deadSmall)!
  const kept = limpers ? resize(range, percentOf(range) * RULES.perLimper ** limpers) : range
  const missing = 'In due non c’è una tabella affidabile: uso quella del bottone.'
  if (holds(kept, hole)) {
    const why = [headsUp ? `${missing} La mano ne fa parte.` : `È nella tabella del tuo posto${limpers ? ', anche togliendo le mani più deboli per i limp' : ''}: entra ${legal.raise ? 'rilanciando' : 'con le fiches che hai'}.`]
    return legal.raise
      ? { best: ['raise'], okay: limpers ? ['call'] : [], basis: 'regola', topic, why: [...why, size] }
      : { best: ['call'], basis: 'regola', topic, why }
  }
  // La tabella suppone altre puntate: se il call mette quasi tutto conta il prezzo, ma solo se nessuno deve ancora parlare.
  // Se qualcuno deve ancora parlare contano solo le mie fiches: le sue sono ancora in gioco.
  const few = (spot.undecided.length ? spot.me.stack - legal.callAmount : spot.behind) <= RULES.littleLeft * spot.potAfter
  if (few && spot.undecided.length === 0) {
    const price = byPrice(spot, 'prezzo')
    return withRaise({ ...price, why: [...price.why, LITTLE_LEFT] }, legal, spot.share > 0.5)
  }
  if (headsUp) return { best: ['fold'], okay: legal.raise ? ['call', 'raise'] : ['call'], basis: 'regola', topic, why: [`${missing} La mano ne resta fuori, ma in due si gioca di più: entrare non è un errore.`] }
  if (holds(range, hole)) return { best: ['fold'], okay: ['call'], basis: 'regola', topic, why: ['È tra le mani più deboli della tabella del tuo posto, e davanti qualcuno è già entrato.'] }
  return few && spot.gap >= -RULES.margin
    ? { best: ['fold'], okay: ['call'], basis: 'regola', topic, why: ['Non è nella tabella del tuo posto. Con così poche fiches però il call non è un errore: conta il prezzo, e qualcuno deve ancora parlare.'] }
    : { best: ['fold'], basis: 'regola', topic, why: ['Non è nella tabella del tuo posto. Se una mano non vale un raise, foldala.'] }
}
const LITTLE_LEFT = 'Dopo il call resterebbe poco o niente da puntare: decide il conto. Le tabelle della lezione valgono con 100 big blind e raise normali.'

/** Qualcuno ha rilanciato. Se resta poco da giocare decide l'EV, altrimenti serve anche la regola della lezione. */
function answer(spot: Spot, raises: number, raiser: number, defending: boolean, legal: Spot['legal'], hole: Combo): Choice {
  const { view, share, gap, ev, behind, potAfter, pot, call, rake } = spot
  const topic: Topic = defending ? 'difesa-bb' : 'preflop-risposta'
  const price = byPrice(spot, topic)
  // Torneo, quasi tutto in gioco: decidono i premi.
  if (spot.prize) return withRaise({ ...price, why: [...price.why, ...(behind > 0 ? [STOPS] : [])] }, legal, share > 0.5 || isolates(hole))
  const headsUp = view.seats.length === 2
  const theirs = spot.supposed.find(({ seat }) => seat === raiser)!

  const { callers, after } = facing(view)!
  const wide = raises === 1 && percentOf(theirs.before) >= RULES.wide
  // Contro un raise su un raise, solo se la mano è davanti a quelle che si suppongono.
  if (legal.raise && holds(parseRange(wide ? WIDE_VALUE : STRONG), hole) && (raises === 1 || share > 0.5)) {
    return {
      best: ['raise'], okay: gap > -RULES.margin ? ['call'] : [], basis: 'regola', topic,
      why: [view.seats[raiser].allIn ? `${view.seats[raiser].id} è già all-in: rilanci per chi deve ancora parlare, che può chiamarti con mani peggiori.` : `Contro ${wide ? 'un range così largo' : 'queste mani'} rilanci per valore: possono chiamarti mani peggiori.`, usual(spot) === legal.raise.max ? 'Dopo un raise normale ti resterebbe poco: metti tutto.' : `L’importo consigliato: ${after ? '3 volte il raise, perché dal flop parli dopo' : '4 volte il raise, perché dal flop parli prima'}${callers ? ', più una per ogni call' : ''}.`],
    }
  }
  const steal = defending && raises === 1 && raiser === view.button
  const defence = resize(parseRange(BB_VS_BUTTON), percentOf(parseRange(BB_VS_BUTTON)) * Math.min(1, (RULES.open * view.bigBlind) / view.currentBet))
  // In due il conto da solo difenderebbe quasi tutto: fuori dalla difesa della lezione foldare non è un errore.
  if (headsUp && steal && behind > RULES.littleLeft * potAfter && gap >= -RULES.margin && !holds(defence, hole)) {
    return withRaise({ best: flip(gap), basis: 'regola', topic, why: [`È fuori dalle mani con cui il big blind si difende dal bottone. Il prezzo ${near(gap) ? 'è al limite' : 'basterebbe'}, ma con una mano debole dopo il flop si perdono spesso altre fiches: foldare non è un errore.`] }, legal, share > 0.5)
  }
  if (headsUp || behind <= RULES.littleLeft * potAfter) {
    const why = [...price.why, ...(!headsUp ? [LITTLE_LEFT] : behind > 0 ? [STOPS] : [])]
    return withRaise({ ...price, why }, legal, share > 0.5)
  }

  const caveat = ev > 0 ? ['L’equity da sola non basta: ci sono ancora fiches da puntare, e a volte dovrai foldare la mano migliore.'] : []
  const [high, low] = hole.map(rankOf).sort((a, b) => b - a)
  const set = hitProbability(2, 50, 3)
  const needs = impliedOddsNeeded(set, pot - rake, call)
  if (high === low && needs <= behind * RULES.implied) {
    return { best: ['call'], okay: ['raise', ...(raises > 1 || high < 9 ? ['fold' as const] : [])].filter((m) => m !== 'raise' || legal.raise) as Move[], basis: 'regola', topic,
      why: [`Con una coppia puoi trovare un set al flop: succede l’${pct(set)} delle volte. Ti basta vincere in media altre ${chips(needs)} fiches quando arriva, e in gioco ne restano ${num(behind)}.`] }
  }
  if (gap < -RULES.margin) return price

  const answers = steal ? defence
    : defending ? theirs.before : resize(theirs.before, percentOf(theirs.before) * SHARES.answer)
  const smallBlind = !view.deadSmall && (view.button + 1) % view.seats.length === view.seat && !entered(view)
  const three = legal.raise ? ['raise' as const] : []
  if (holds(answers, hole)) {
    if (smallBlind) return { best: ['fold'], okay: ['call', ...three], basis: 'regola', topic, why: [raises > 1 ? 'Davanti ci sono già più raise, e dallo small blind parlerai per primo a ogni street: se la mano non vale un altro raise, la scelta prudente è fold.'
      : 'Dallo small blind parlerai per primo a ogni street: di solito si sceglie tra 3-bet e fold, e questa mano non vale una 3-bet.', ...caveat] }
    const why = [steal ? 'È tra le mani con cui il big blind si difende dal bottone.' : `Regge contro le mani di ${view.seats[raiser].id}.`]
    return near(gap)
      ? { best: flip(gap), okay: three, basis: 'regola', topic, why: [...why, 'Il prezzo però è al limite.'] }
      : { best: ['call'], okay: three, basis: 'regola', topic, why }
  }
  const inTheirs = holds(theirs.before, hole)
  // Dal big blind contro gli altri posti le fonti non concordano: la regola prudente è fold, ma un call non è un errore
  // finché la mano sta almeno tra quelle che si difendono dal bottone, che apre di più.
  const disputed = defending && !steal && holds(defence, hole)
  const unsure = inTheirs || disputed
  return {
    best: ['fold'], okay: unsure ? ['call'] : [], basis: 'regola', topic,
    why: [
      steal ? 'È fuori dalle mani con cui il big blind si difende dal bottone contro un raise così.'
      : inTheirs ? `È tra le più deboli delle mani di ${view.seats[raiser].id}: contro le altre di solito sei dietro.`
      : raises > 1 ? `Non è tra le mani che suppongo per ${view.seats[raiser].id}: contro un raise su un altro raise serve qualcosa di meglio.`
      : raiser === bigBlindSeat(view) ? `Non è tra le mani che suppongo per ${view.seats[raiser].id}: contro un raise serve qualcosa di meglio.`
      : `Dal posto di ${view.seats[raiser].id} questa mano non si aprirebbe: contro un raise serve qualcosa di meglio.`,
      ...(disputed && !inTheirs ? ['Contro questo posto le fonti non concordano su quanto difendere: scelgo la più prudente.'] : []),
      ...caveat,
    ],
  }
}

/** L'all-in che mette in gioco tutto quello che gli altri possono pareggiare. */
const shove = ({ raise }: Spot['legal'], stack: number) => (raise ? Math.min(raise.max, Math.max(raise.min, stack)) : undefined)
const bigBlinds = (view: PlayerView, stack: number) => {
  const count = num(stack / view.bigBlind, Number.isInteger(stack / view.bigBlind) ? 0 : 1)
  return `${count} big blind in gioco`
}

/** Torneo, nessuno ha rilanciato e si gioca per pochi big blind: all-in o fold. Decide la tabella, in due il calcolo. */
function enterShort(spot: Spot, stack: number): Choice {
  const { view, legal, hole } = spot
  const live = others(view)
  const limpers = limps(view)
  const table = pushTable(live.length, limpers, stack / view.bigBlind, view.deadSmall)
  const inside = holds(table, hole)
  const headsUp = view.seats.length === 2 && limpers === 0
  const common = { basis: headsUp ? 'calcolo' as const : 'regola' as const, topic: 'push-fold' as const, to: shove(legal, stack) }
  const move = legal.raise ? 'raise' : 'call'
  const source = headsUp ? 'nelle mani che il calcolo in due mette in all-in' : `nella tabella degli all-in con ${live.length === 1 ? 'un giocatore' : `${live.length} giocatori`} dietro`
  const size = `Con ${bigBlinds(view, stack)}, cioè 12 o meno, si entra solo in all-in: un raise normale ti lascerebbe troppo poco per foldare dopo.`
  const why = [`${inside ? 'È' : 'Non è'} ${source}: ${quota(percentOf(table))} delle mani${limpers ? ', di meno perché qualcuno è già entrato' : ''}.`, size]
  if (legal.canCheck) {
    return inside && legal.raise
      ? { ...common, best: ['raise'], okay: ['check'], why }
      : { ...common, best: ['check'], why: ['Vedi il flop gratis: la mano non è tra quelle da mettere in all-in.'] }
  }
  // Dallo small blind entrare con un call è una strategia vera, che qui non si calcola.
  const small = (view.button + (view.seats.length === 2 ? 0 : 1)) % view.seats.length === view.seat
  // Se qualcuno è già entrato in call costa poco: basta che l'equity superi il prezzo.
  const limp = small && legal.raise !== null && (limpers === 0 ? live.length === 1 : spot.gap > 0)
  const noLimp = !limp ? [] : limpers === 0 ? ['Dallo small blind anche il call non è un errore, ma non so dirti quanto rende.']
    : [`Dallo small blind anche il call non è un errore: costa ${spot.call}, hai ${quota(spot.share * 100)} di equity e ne serve ${quota(spot.chips * 100)}.`]
  const choice = { ...common, okay: limp ? ['call' as const] : [], why: [...why, ...noLimp] }
  // Con pochi giocatori dietro si controlla anche in premi: se qualcuno è già entrato con un call, le sue mani non si sanno abbastanza.
  const ev = live.length <= RULES.few && limpers === 0 ? shoveInPrizes(spot, stack, table) : null
  if (!ev) return { ...choice, best: [inside ? move : 'fold'] }
  const { prize, calc } = ev
  const even = Math.abs(prize.play - prize.fold) <= prize.error
  const agree = !even && prize.play > prize.fold === inside
  return {
    // Se i premi dicono il contrario, prima la loro mossa; se sono pari, quella della tabella.
    ...choice, prize, calc, best: agree ? [inside ? move : 'fold'] : inside === even ? [move, 'fold'] : ['fold', move],
    why: agree ? choice.why : [...why, `Il conto in premi ${even ? 'dà alle due mosse quasi lo stesso valore' : 'però dice il contrario'} (${signedPoints(prize.play - prize.fold)} punti per l’all-in): nessuna delle due mosse è un errore.`, ...noLimp],
  }
}

/** Il premio atteso del mio all-in, contro chi chiama guardando il prezzo in fiches. */
function shoveInPrizes({ view, hole, legal, known, prizes }: Spot, stack: number, table: Combo[]) {
  const { seat: me, seats, bigBlind } = view
  const to = Math.min(stack, playable(seats[me]))
  const pushed = seats.map((s, seat) => (seat === me ? { ...s, total: to, stack: playable(s) - to } : s))
  // Chi parla dopo di me, in ordine.
  const order = seats.map((_, i) => (me + 1 + i) % seats.length).filter((seat) => seat !== me && !seats[seat].folded && !seats[seat].allIn)
  const callers = order.map((seat, i): Rival => {
    const { pot, call } = callTerms(pushed, seat, Math.min(seats[seat].stack, to - seats[seat].total))
    const range = callRange(table, requiredEquity(pot, call), { behind: order.length - 1 - i, stack: Math.min(to, playable(seats[seat])) / bigBlind })
    return { seat, range: fit(range, known[seat], 'enters') }
  })
  const { fold, play, error } = pushPrize({ view, hole, to, callers, prizes: prizes!, rng: createRng('premi') })
  const calls = callers.map(({ seat, range }) => `${seats[seat].id} con ${quota(percentOf(range))}`).join(', ')
  return {
    prize: { move: legal.raise ? 'raise' as const : 'call' as const, to: shove(legal, stack) ?? null, fold, play, error, chips: null },
    calc: [
      ...(calls ? [`Suppongo che al tuo all-in chiamino: ${calls}. Guardano le fiches, non i premi.`] : []),
      `In premi, su 100 punti: se foldi ne vali ${points(fold)} (conto che il piatto vada al big blind), se vai all-in ${points(play)} (±${points(error)}).`,
      `All-in contro fold: ${gain(play, fold)}`,
    ],
  }
}

/** Contro un all-in corto con altri in gioco, queste mani rilanciano anche nel cash: l'equity contro tutti insieme le farebbe sembrare deboli. */
const isolates = (hole: Combo) => holds(parseRange(STRONG), hole)

/** Torneo, contro un raise con pochi big blind in gioco. Se il raise non è un all-in, i conti sono già fatti come se lo fosse. */
function answerShort(spot: Spot, plain: Spot, stack: number): Choice {
  const { view, legal, gap, share, hole } = spot
  if (spot === plain) {
    return withRaise(byPrice(spot, 'push-fold'), legal, share > 0.5 || isolates(hole))
  }
  const raiser = view.seats[spot.short!.raiser!].id
  const move = legal.raise ? 'raise' : 'call'
  // Dal big blind un call che ha il prezzo è una difesa normale; da un altro posto consuma troppe fiches.
  const defends = move === 'raise' && view.seat === bigBlindSeat(view) && !entered(view) && plain.gap >= 0
  return {
    basis: 'regola', topic: 'push-fold', to: shove(legal, stack), okay: defends ? ['call'] : [],
    best: near(gap) ? (gap >= 0 ? [move, 'fold'] : ['fold', move]) : [gap > 0 ? move : 'fold'],
    why: [
      near(gap) ? 'Se andate all-in la tua equity è a meno di 3 punti da quella che serve: all-in e fold valgono quasi uguale.'
      : gap > 0 ? 'Se andate all-in la tua equity supera quella che serve: metti tutto.' : 'Se andate all-in la tua equity non arriva a quella che serve.',
      `Con ${bigBlinds(view, stack)} conto come se ${raiser} mettesse tutto: dopo un raise così folda di rado.${defends ? ' Dal big blind anche il call non è un errore: il prezzo basta.' : ''}`,
    ],
  }
}

/** Quello che cambia in un torneo: il prezzo in premi dove la mossa decide quasi tutto, il bubble factor nel resto. */
function inTournament(spot: Spot, choice: Choice): Choice {
  const { view, prize, prizes, inside, supposed, chips: price, legal, gap, call } = spot
  if (choice.prize) return choice
  if (prize) {
    const { fold, play, error, extra } = prize
    const needed = spot.share - prize.gap - extra
    const move = choice.to !== undefined && legal.raise ? 'raise' as const : 'call' as const
    const why = [...choice.why]
    if (needed > price + 0.01) why.push(`In fiches basterebbe ${pct(price)}, in premi serve ${pct(needed)}: le fiches che perdi valgono più di quelle che vinci${prize.lose === 0 ? ', e se perdi esci senza premio' : ''}.`)
    if (needed < price - 0.01) why.push(`In premi serve meno che in fiches (${needed > 0 ? pct(needed) : 'quasi niente'} contro ${pct(price)}): conta anche chi può uscire dal torneo in questa mano.`)
    if (extra) why.push(`${spot.undecided.length === 1 ? 'Uno deve ancora parlare e può' : `In ${spot.undecided.length} devono ancora parlare e possono`} chiamare: chiedo ${num(extra * 100, 1)} punti di equity in più.`)
    // Il margine per chi deve ancora parlare è una regola nostra: se è lui a cambiare la mossa, non decide il calcolo.
    const even = near(prize.gap + extra)
    const swayed = extra > 0 && ((prize.gap < -RULES.margin && (even || play > fold)) || (prize.gap + extra > RULES.margin && near(prize.gap)))
    const folds = swayed && choice.best.length === 1
    if (folds) why.push(`Il solo conto direbbe ${even ? `che ${move === 'raise' ? 'all-in' : 'call'} e fold valgono quasi uguale` : move === 'raise' ? 'all-in' : 'call'}: a far foldare è quella regola, quindi ${move === 'raise' ? 'l’all-in' : 'il call'} non è un errore.`)
    return {
      ...choice, why, ...(swayed && { basis: 'regola' as const }), okay: [...(choice.okay ?? []), ...(folds && !choice.okay?.includes(move) ? [move] : [])],
      prize: { move, to: move === 'raise' ? choice.to! : null, fold, play, error, chips: price },
    }
  }
  if (spot.short) return choice
  const stacks = view.seats.map(({ stack, total, ante }) => stack + total + ante)
  const factors = (call ? inside : supposed).map(({ seat }) => ({ seat, factor: bubbleFactor(stacks, prizes!, view.seat, seat) })).sort((a, b) => b.factor - a.factor)
  const { seat, factor } = factors[0]
  // Il prezzo se perdere una fiche costasse quanto costa perderle tutte: fino a lì foldare è prudenza, non un errore.
  const careful = (price * factor) / (price * factor + 1 - price)
  const allowed = call > 0 && !choice.sure && !choice.best.includes('fold') && gap <= careful - price
  return {
    ...choice, okay: [...(choice.okay ?? []), ...(allowed && !choice.okay?.includes('fold') ? ['fold' as const] : [])],
    why: [...choice.why, ...(factor > RULES.bubble ? [`[[Bubble factor]] ${num(factor, 1)} contro ${view.seats[seat].id}: in premi, perdere tutto contro di lui costa ${num(factor, 1)} volte quello che rende vincere.${allowed ? ' Foldare qui non è un errore.' : ''}`] : [])],
  }
}

const STOPS = 'Il conto si ferma qui: se ci sono altre puntate, cambia.'

/** Un raise al posto del call non è un errore se la mano è forte: quanto renda, il coach non lo calcola. */
const withRaise = (choice: Choice, { raise }: Spot['legal'], strong: boolean): Choice =>
  (raise && strong && choice.best[0] === 'call' ? { ...choice, okay: [...(choice.okay ?? []), raise.type] } : choice)

function postflop(spot: Spot): Choice {
  const { view, legal, hole, inside, known, share, gap, ev, outs, behind, pot, rake, call, potAfter } = spot
  const river = view.board.length === 5
  const made = categoryOf(evaluate([...hole, ...view.board]))
  const drawing = outs !== null && outs.draw >= 4 && made <= CATEGORY.pair
  const outsLine = outs && outs.total > 0
    ? [`${outs.total === 1 ? '1 out' : `${outs.total} outs`}: ${outs.reached.map(({ category, count }) => `${count} per ${TO_POINT[category]}`).join(', ')}. Con la prossima carta ne arriva uno ${quota(outs.next * 100)} delle volte, ma non è detto che basti a vincere.`]
    : []
  const later = !river && behind > 0 ? [STOPS] : []

  // Quanto vale la mano contro chi chiamerebbe una puntata, rispetto alla parte che spetta a ognuno.
  // Chi è all-in non può più chiamare: se lo sono tutti, un raise si rivolge a chi deve ancora rispondere.
  const alive = inside.filter(({ seat }) => !view.seats[seat].allIn)
  const callers = alive.length ? alive : spot.undecided
  const rivals = callers.length
  const answer = legal.canCheck ? 'call' : 'bet'
  const called = legal.raise
    ? against(hole, callers.map(({ seat, range }) => narrow(range, view.board, answer, known[seat])), view.board).equity
    : 0
  const edge = called * (rivals + 1)
  // Al river si può contare chi batte la mano: se non c'è nessuno, foldare non ha mai senso.
  const safe = river && unbeatable(hole, view.board)

  if (legal.canCheck) {
    if (!legal.raise) return { best: ['check'], basis: 'regola', topic: 'valore', why: ['Nessuno può più rispondere a una puntata.'] }
    const last = view.log.findLastIndex((e) => e.type === 'street')
    const closing = view.log.slice(last + 1).filter((e) => e.type === 'action').length >= view.seats.filter((s) => !s.folded && !s.allIn).length - 1
    if (edge >= RULES.value && !(drawing && made === CATEGORY.highCard)) {
      const clear = river && closing && edge >= RULES.clearValue
      return {
        best: ['bet'], okay: clear ? [] : ['check'], basis: 'regola', topic: 'valore',
        why: [`Punta per valore: contro le mani che chiamerebbero hai ancora ${quota(called * 100)} di equity.`, usual(spot) === legal.raise.max ? 'Ti resta poco rispetto al piatto: metti tutto.' : 'L’importo consigliato: circa metà del piatto.', ...outsLine],
      }
    }
    if (outs && drawing) {
      const alone = inside.length === 1 && outs.draw >= RULES.semiBluff
      return {
        best: alone ? ['check', 'bet'] : ['check'], okay: alone ? [] : ['bet'], basis: 'regola', topic: 'draw',
        why: [alone ? 'Hai un draw forte contro uno solo: puoi vedere la prossima carta gratis, oppure puntare. Se folda vinci subito, se chiama puoi ancora migliorare.' : 'Hai un draw: la prossima carta gratis ti va bene.', ...outsLine],
      }
    }
    const showdown = made > categoryOf(evaluate(view.board)) || made > CATEGORY.pair
    // Solo se il profilo si vede. Misurato: a ogni street e con ogni importo provato, contro di lei un bluff non rende più del check.
    const station = inside.length === 1 && known[inside[0].seat] === 'station'
    return {
      best: ['check'], okay: showdown || (inside.length === 1 && !station) ? ['bet'] : [], basis: 'regola', topic: showdown ? 'valore' : 'bluff',
      why: [
        showdown ? `Contro le mani che chiamerebbero una puntata hai ${quota(called * 100)} di equity: per puntare per valore ne serve nettamente più ${rivals === 1 ? 'della metà' : `della tua parte, ${quota(100 / (rivals + 1))}`}.`
        : station ? 'Non hai ancora un punto: puntare sarebbe un bluff, e una calling station folda poco. Contro di lei punta quando hai un punto.'
        : inside.length === 1 ? 'Non hai ancora un punto: puntare sarebbe un bluff. Contro uno solo a volte funziona, ma non so dirti quanto spesso folderebbe.'
        : 'Non hai ancora un punto, e in tanti è facile che uno chiami: un bluff qui di solito perde.',
        ...outsLine,
      ],
    }
  }

  const topic: Topic = drawing ? 'draw' : 'prezzo'
  if (legal.raise && (safe === 'wins' || (edge >= RULES.raiseValue && made > CATEGORY.highCard && gap > RULES.margin))) {
    return {
      best: ['raise'], okay: ['call'], basis: 'regola', topic: 'valore',
      why: [`Rilancia per valore: anche contro le mani che chiamerebbero hai ${quota(called * 100)} di equity.`, usual(spot) === legal.raise.max ? 'Dopo un raise normale resterebbe poco: metti tutto.' : 'L’importo consigliato: 3 volte la puntata.', ...outsLine],
    }
  }
  const price = withRaise(byPrice(spot, topic), legal, edge >= 1 || (outs !== null && outs.draw >= RULES.semiBluff))
  if (safe) return { ...price, best: ['call'], sure: true, why: ['Nessuna mano ti batte: foldare non conviene mai.'] }
  const why = [...price.why, ...outsLine, ...later]
  if (drawing && price.best[0] === 'fold' && price.best.length === 1 && behind > RULES.littleLeft * potAfter) {
    const needs = impliedOddsNeeded(share, pot - rake, call)
    if (needs <= behind * RULES.implied) return { ...price, okay: ['call'], why: [...why, `Un call regge solo se, quando chiudi il draw, vinci in media altre ${chips(needs)} fiches: in gioco ne restano ${num(behind)}.`] }
  }
  return { ...price, why: ev < 0 && !drawing ? price.why : why }
}

/** Al river: nessuna mano possibile mi batte. 'wins' se almeno una perde, 'ties' se il punto è di tutti. */
function unbeatable(hole: Combo, board: Card[]): 'wins' | 'ties' | false {
  const mine = evaluate([...hole, ...board])
  const seen = new Set([...hole, ...board])
  let wins = false
  for (let a = 0; a < 52; a++) {
    if (seen.has(a)) continue
    for (let b = a + 1; b < 52; b++) {
      if (seen.has(b)) continue
      const theirs = evaluate([a, b, ...board])
      if (theirs > mine) return false
      if (theirs < mine) wins = true
    }
  }
  return wins ? 'wins' : 'ties'
}
