import { bigBlindSeat } from '../engine/blinds.ts'
import { rankOf, suitOf } from '../engine/cards.ts'
import { applyAction, type Action, type HandState } from '../engine/hand.ts'
import { createRng, type Rng } from '../engine/rng.ts'
import { viewFor, type PlayerView } from '../engine/view.ts'
import { allCombos, equity, type Combo } from '../math/equity.ts'
import { icm } from '../math/icm.ts'
import { callTerms, requiredEquity } from '../math/odds.ts'
import { callRange, pushRange } from '../strategy/push.ts'
import { BB_VS_BUTTON, handName, openRange, parseRange, percentOf } from '../strategy/ranges.ts'

export const PROFILE_IDS = ['roccia', 'station', 'solido', 'maniaco'] as const
export type ProfileId = (typeof PROFILE_IDS)[number]

/** Quante mani su cento gioca una calling station in 9 posti: misurato, lo controlla `profiles-nine.test.ts`. */
export const STATION_ENTERS_AT_9 = 37

/**
 * Quante volte su cento foldano, da soli nel big blind contro il bottone, a una puntata di metà piatto al flop,
 * dopo un raise a 5 e il loro check. Misurato, lo controlla `profiles-cbet.test.ts`.
 */
export const FOLDS_TO_CBET: Record<ProfileId, number> = { roccia: 51, station: 14, solido: 45, maniaco: 61 }

/**
 * Cento mani a 6 posti, in fiches: il rake che paga in media ognuno, e lo scarto tipo dei risultati di un solido.
 * Misurati su 36.000 mani tra bot; `table-costs.test.ts` li ricontrolla su 3.000.
 */
export const TABLE_PER_100 = { rake: 28, deviation: 260 }

/**
 * Come si presentano. Gli intervalli, in mani su cento a 6 posti, sono una scelta di progetto per renderli
 * distinguibili: caricature, non statistiche di giocatori veri. `profiles.test.ts` controlla che i bot ci stiano.
 */
export const PROFILES: Record<ProfileId, { name: string; enters: [number, number]; raises: [number, number]; after: string }> = {
  roccia: { name: 'Roccia', enters: [8, 16], raises: [3, 9], after: 'punta solo con punti forti e [[fold|folda]] presto' },
  station: { name: 'Calling station', enters: [45, 65], raises: [2, 8], after: 'chiama molto, punta di rado e quasi mai in [[bluff]]' },
  solido: { name: 'Solido', enters: [18, 28], raises: [14, 22], after: 'punta per [[valore]], ogni tanto in bluff, e guarda il prezzo prima di chiamare' },
  maniaco: { name: 'Maniaco', enters: [55, 75], raises: [35, 55], after: 'punta e rilancia spesso, anche con poco' },
}

/** Le manopole di ogni profilo. Le prime quattro moltiplicano la larghezza delle tabelle preflop. */
interface Style {
  /** Con che mani entra se nessuno ha rilanciato, e con quali di queste rilancia. */
  enter: number
  open: number
  /** Lo stesso contro un raise. */
  defend: number
  reraise: number
  /** Dopo il flop punta se la sua equity supera di tante volte la parte che gli spetta, con questa frequenza. */
  value: number
  valueOften: number
  /** Quanto spesso punta senza averne motivo. */
  bluff: number
  /** Come `value`, per rilanciare una puntata. */
  raise: number
  /** Equity in più, o in meno, rispetto al prezzo per chiamare. */
  margin: number
  /** Quanta equity si toglie per ogni puntata o raise altrui dopo il flop: chi punta di solito ha qualcosa. */
  respect: number
  /** Puntata, in parti di piatto. */
  size: number
  /** Nei tornei, con pochi big blind: quante mani spinge rispetto alla tabella. */
  push: number
  /** Nei tornei, davanti a un all-in guarda i premi e non solo le fiches. */
  prizes?: true
}

const STYLES: Record<ProfileId, Style> = {
  roccia: { enter: 0.6, open: 0.28, defend: 0.5, reraise: 0.12, value: 1.5, valueOften: 0.8, bluff: 0.01, raise: 1.75, margin: 0.1, respect: 0.1, size: 0.6, push: 0.5 },
  station: { enter: 2.6, open: 0.2, defend: 2.2, reraise: 0.08, value: 1.65, valueOften: 0.35, bluff: 0.02, raise: 1.85, margin: -0.1, respect: 0.02, size: 0.4, push: 0.7 },
  solido: { enter: 1, open: 1, defend: 0.9, reraise: 0.3, value: 1.25, valueOften: 0.75, bluff: 0.15, raise: 1.65, margin: 0.03, respect: 0.06, size: 0.5, push: 1, prizes: true },
  maniaco: { enter: 2.8, open: 2.2, defend: 2.2, reraise: 1.1, value: 1.15, valueOften: 0.75, bluff: 0.35, raise: 1.5, margin: 0, respect: 0.03, size: 0.6, push: 1.8 },
}

/** Quante mani spinge ogni profilo con pochi big blind, rispetto alla tabella. */
export const pushes = (profile: ProfileId) => STYLES[profile].push

const ALL = allCombos([])

/** Quanto vale una mano prima del flop. Un punteggio nostro, che serve solo a scegliere quali mani aggiungere o togliere alle tabelle. */
function strength(combo: Combo): number {
  const [low, high] = combo.map(rankOf).sort((a, b) => a - b)
  if (low === high) return 20 + 2 * high
  const gap = Math.min(high - low - 1, 4)
  return 1.6 * high + low - gap + (suitOf(combo[0]) === suitOf(combo[1]) ? 4 : 0)
}
const key = ([a, b]: Combo) => Math.max(a, b) * 52 + Math.min(a, b)
const NAMES = new Map(ALL.map((combo) => [key(combo), handName(combo)]))
const nameOf = (combo: Combo) => NAMES.get(key(combo))!
/** A pari punteggio decide il nome, così i semi di una mano stanno sempre vicini. */
const BY_STRENGTH = ALL.toSorted((a, b) => strength(b) - strength(a) || nameOf(a).localeCompare(nameOf(b)))

/** Allarga o restringe un range fino a circa `percent`: toglie le mani più deboli o aggiunge le più forti tra quelle fuori. L'ultima mano entra con tutti i suoi semi. */
export function resize(range: Combo[], percent: number): Combo[] {
  const wanted = Math.max(1, Math.round((percent / 100) * ALL.length))
  const inside = new Set(range.map(key))
  const sorted = [...BY_STRENGTH.filter((c) => inside.has(key(c))), ...BY_STRENGTH.filter((c) => !inside.has(key(c)))]
  let end = Math.min(wanted, sorted.length)
  while (end < sorted.length && nameOf(sorted[end]) === nameOf(sorted[end - 1])) end++
  return sorted.slice(0, end)
}

const scale = (range: Combo[], factor: number) => (factor === 1 ? range : resize(range, percentOf(range) * factor))

/** Con che mani si apre da un posto. Dove manca la tabella: in due quella del bottone per tutti e due, al big blind quella di chi parla per primo in 9. */
function table(view: PlayerView, seat: number): Combo[] {
  const seats = view.seats.length
  if (seats === 2) return openRange(0, 0, 3)!.range
  return (openRange(seat, view.button, seats, view.deadSmall) ?? openRange(3, 0, 9)!).range
}

/** Quanto si stringe contro un raise: niente fino a 3 big blind, poi sempre di più. */
const tighten = (level: number) => Math.min(1, (3 / level) ** 0.9)

const preflopActions = (view: PlayerView) => view.log.flatMap((e) => (e.type === 'action' && e.street === 'preflop' ? [e] : []))

/** Porta l'importo dentro i limiti e, se resterebbero poche fiches, le mette tutte. `chip`: la fiche più piccola che si usa. */
function raiseTo(view: PlayerView, target: number, chip: number): Action {
  const { type, min, max } = view.legal!.raise!
  const to = Math.max(min, Math.round(target / chip) * chip)
  return { type, to: to >= max * 0.7 ? max : to }
}

const stay = (view: PlayerView): Action => (view.legal!.canCheck ? { type: 'check' } : { type: 'call' })

/** Nei tornei, con questi big blind o meno si entra solo in all-in. */
export const SHORT = 12
/** Nei tornei si punta a multipli della fiche più piccola. */
export const SMALLEST_CHIP = 25

type Seat = PlayerView['seats'][number]
/** Prima del flop, quello che un posto può giocare in tutta la mano; l'ante è già fuori. */
export const playable = (seat: Seat) => seat.stack + seat.total
/** Quante fiches si possono giocare un posto e il più lungo degli altri. */
export const effective = ({ seats }: PlayerView, seat: number, others: number[]) =>
  Math.min(playable(seats[seat]), Math.max(...others.map((i) => playable(seats[i]))))
/** La tabella degli all-in, a passi di mezzo big blind: in due si calcola, e così si riusa. Chi è già entrato folda di rado, quindi conta doppio. */
export const pushTable = (live: number, limpers: number, bigBlinds: number, deadSmall: boolean) =>
  pushRange(Math.min(8, live + limpers), Math.max(0.5, Math.round(bigBlinds * 2) / 2), deadSmall)

/** Se quel posto è entrato per primo in all-in con pochi big blind, le mani della tabella; altrimenti null. */
export function shortPush(view: PlayerView, seat: number): Combo[] | null {
  const moves = preflopActions(view)
  const at = moves.findIndex((e) => e.action === 'raise')
  if (moves[at]?.seat !== seat) return null
  const before = moves.slice(0, at)
  const live = view.seats.flatMap((_, i) => (i !== seat && !before.some((e) => e.seat === i && e.action === 'fold') ? [i] : []))
  const stack = effective(view, seat, live)
  if (stack > SHORT * view.bigBlind || moves[at].to < stack) return null
  return pushTable(live.length, before.filter((e) => e.action === 'call').length, stack / view.bigBlind, view.deadSmall)
}

/** Con che mani suppone che abbia rilanciato per ultimo: più grande il raise, meno mani. */
const raisedWith = (theirs: Combo[], level: number) => Math.max(5, percentOf(theirs) * Math.max(0.3, level))

/**
 * Equity per chiamare contando i premi e non le fiches. Semplificato: se foldo o perdo, tutto il piatto va a chi ha rilanciato.
 * `prizes` sono quelli ancora in palio per chi è nella mano, dal primo posto.
 */
function prizePrice(view: PlayerView, rival: number, { pot, call }: { pot: number; call: number }, prizes: number[]): number {
  const mine = view.seats[view.seat].stack
  const both = mine + view.seats[rival].stack + view.pot
  const worth = (chips: number) =>
    icm(view.seats.map(({ stack }, i) => (i === view.seat ? chips : i === rival ? both - chips : stack)), prizes)[view.seat]
  const [folded, lost] = [worth(mine), worth(mine - call)]
  return (folded - lost) / (worth(mine + pot) - lost)
}

/** Equity per chiamare: in fiches, o in premi per chi li guarda quando qualcuno rischia tutto. */
function price(view: PlayerView, style: Style, rival: number, terms: { pot: number; call: number }, prizes?: number[]): number {
  const allIn = view.seats[rival].allIn || terms.call >= view.seats[view.seat].stack
  return prizes && style.prizes && allIn ? prizePrice(view, rival, terms, prizes) : requiredEquity(terms.pot, terms.call)
}

/** Torneo, nessuno ha rilanciato: con pochi big blind si va all-in o si lascia. Null se c'è più spazio. */
function enterShort(view: PlayerView, style: Style, has: (range: Combo[]) => boolean): Action | null {
  const { seat, seats, legal, bigBlind } = view
  const live = seats.flatMap((s, i) => (i !== seat && !s.folded ? [i] : []))
  const stack = effective(view, seat, live)
  if (stack > SHORT * bigBlind) return null
  const limpers = preflopActions(view).filter((e) => e.action === 'call').length
  if (!has(scale(pushTable(live.length, limpers, stack / bigBlind, view.deadSmall), style.push))) return legal!.canCheck ? { type: 'check' } : { type: 'fold' }
  return allIn(view, stack)
}

/** Mette in gioco tutto quello che gli altri possono pareggiare. */
function allIn(view: PlayerView, to: number): Action {
  const raise = view.legal!.raise
  return raise ? { type: raise.type, to: Math.min(raise.max, Math.max(raise.min, to)) } : stay(view)
}

/** Il prezzo che di solito ha pagato chi ha chiamato un all-in corto. */
export const CALLED = 0.45

/** Torneo, contro un raise con pochi big blind in gioco tra me e chi l'ha fatto: all-in, call di un all-in o fold. Null se c'è più spazio. */
function answerShort(view: PlayerView, style: Style, raiser: number, prizes: number[], rng: Rng): Action | null {
  const { seat, seats, bigBlind, currentBet } = view
  const stack = effective(view, seat, [raiser])
  if (stack > SHORT * bigBlind) return null
  const open = table(view, raiser)
  const theirs = scale(shortPush(view, raiser) ?? resize(open, raisedWith(open, tighten(currentBet / bigBlind))), style.defend)
  // Si conta come se chi ha rilanciato mettesse già tutto quello che può perdere contro di me.
  const full = seats.map((s, i) => (i === raiser && s.total < stack ? { ...s, total: stack, stack: playable(s) - stack } : s))
  const terms = callTerms(full, seat, Math.min(seats[seat].stack, full[raiser].total - seats[seat].total))
  const needed = (style.prizes ? prizePrice(view, raiser, terms, prizes) : requiredEquity(terms.pot, terms.call)) * (1 + style.margin)
  // Chi è all-in solo per aver pagato il buio non ha scelto niente, e si gioca poche fiches: non conta.
  const chose = new Set(preflopActions(view).map((e) => e.seat))
  const others = seats.flatMap((s, i) => (i !== seat && i !== raiser && !s.folded && (!s.allIn || chose.has(i)) ? [i] : []))
  const inside = others.filter((i) => seats[i].allIn || seats[i].total >= currentBet)
  const hand = seats[seat].hole as Combo
  const calls = inside.length === 0
    ? callRange(theirs, needed, { behind: others.length, stack: stack / bigBlind }).some((combo) => key(combo) === key(hand))
    // Chi ha già chiamato ha una mano buona contro chi ha rilanciato: si gioca contro tutti.
    : equity({ hero: hand, opponents: [theirs, ...inside.map(() => callRange(theirs, CALLED))], board: [] }, { rng, samples: 400, exactLimit: 0 }).equity >= needed
  if (!calls) return { type: 'fold' }
  return seats[raiser].allIn ? stay(view) : allIn(view, stack)
}

function preflop(view: PlayerView, style: Style, rng: Rng, prizes?: number[]): Action {
  const { legal, bigBlind, currentBet, seat } = view
  const hand = key(view.seats[seat].hole as Combo)
  const has = (range: Combo[]) => range.some((combo) => key(combo) === hand)
  const moves = preflopActions(view)
  const raiser = moves.findLast((e) => e.action === 'raise')?.seat
  const chip = prizes ? SMALLEST_CHIP : 1
  const short = prizes && (raiser === undefined ? enterShort(view, style, has) : answerShort(view, style, raiser, prizes, rng))
  if (short) return short

  if (raiser === undefined) {
    const mine = table(view, seat)
    const limpers = moves.filter((e) => e.action === 'call').length
    if (legal!.raise && has(scale(mine, style.open))) return raiseTo(view, bigBlind * (3 + limpers), chip)
    return legal!.canCheck || has(scale(mine, style.enter)) ? stay(view) : { type: 'fold' }
  }

  const theirs = table(view, raiser)
  const level = tighten(currentBet / bigBlind)
  const { pot, call } = callTerms(view.seats, seat, legal!.callAmount)
  if (call >= view.seats[seat].stack * 0.4) {
    // Si gioca quasi tutto: contano equity e prezzo. Chi chiama tanto suppone che gli altri rilancino con più mani.
    const range = resize(theirs, raisedWith(theirs, level) * style.defend)
    const since = moves.slice(moves.findLastIndex((e) => e.action === 'raise'))
    // Contro chi ha rilanciato e chiunque altro sia già dentro: di tutti contano le fiches, quindi anche le carte.
    const inside = view.seats.filter((s, i) => i !== seat && !s.folded && (s.allIn || since.some((e) => e.seat === i && e.action !== 'fold')))
    const mine = equity({ hero: view.seats[seat].hole as Combo, opponents: inside.map(() => range), board: [] }, { rng, samples: 400, exactLimit: 0 }).equity
    return mine >= price(view, style, raiser, { pot, call }, prizes) * (1 + style.margin) ? stay(view) : { type: 'fold' }
  }

  const entered = moves.some((e) => e.seat === seat && e.action !== 'check')
  const fromBigBlind = bigBlindSeat(view) === seat
  // Contro il bottone la difesa ha una tabella; contro gli altri si restringe in proporzione a quanto aprono.
  const base = entered ? table(view, seat)
    : fromBigBlind ? scale(parseRange(BB_VS_BUTTON), Math.min(1, percentOf(theirs) / percentOf(openRange(0, 0, 3)!.range)))
    : scale(theirs, 0.6)
  if (legal!.raise && has(scale(base, style.reraise * level))) return raiseTo(view, currentBet * 3, chip)
  // Per chiamare c'è un limite a quanto ci si stringe, vicino a quello degli all-in qui sopra: così tra i due casi non c'è un salto.
  return has(scale(base, style.defend * Math.max(0.25, level))) ? stay(view) : { type: 'fold' }
}

/** Che mani suppone in mano a un avversario, da come ha giocato prima del flop. */
function supposed(view: PlayerView, seat: number, prizes?: number[]): Combo[] {
  const moves = preflopActions(view).filter((e) => e.seat === seat).map((e) => e.action)
  if (moves.includes('raise')) return (prizes && shortPush(view, seat)) || table(view, seat)
  return moves.includes('call') ? BY_STRENGTH.slice(0, ALL.length * 0.45) : ALL
}

function postflop(view: PlayerView, style: Style, rng: Rng, prizes?: number[]): Action {
  const { legal, seat, board, currentBet } = view
  const live = view.seats.flatMap((s, i) => (i !== seat && !s.folded ? [i] : []))
  const spot = { hero: view.seats[seat].hole as Combo, opponents: live.map((i) => supposed(view, i, prizes)), board }
  const betters = view.log.flatMap((e) => (e.type === 'action' && e.street !== 'preflop' && live.includes(e.seat) && (e.action === 'bet' || e.action === 'raise') ? [e.seat] : []))
  const bets = betters.length
  const chip = prizes ? SMALLEST_CHIP : 1
  const { equity: mine, win, tie } = equity(spot, { rng, samples: 400, exactLimit: 0 })
  // Se in nessuna prova perde, la prudenza non serve: non deve foldare un punto imbattibile, neanche se è di tutti.
  const safe = win + tie > 0.9999
  const believed = safe ? mine : mine - style.respect * bets
  // 1 è la parte che spetterebbe a tutti se le mani fossero uguali.
  const edge = believed * (live.length + 1)
  const target = currentBet + (view.pot + legal!.callAmount) * style.size

  if (legal!.canCheck) {
    const bluffs = live.length <= 2 && rng.next() < style.bluff
    return legal!.raise && (bluffs || (edge > style.value && rng.next() < style.valueOften)) ? raiseTo(view, target, chip) : { type: 'check' }
  }
  if (legal!.raise && edge > style.raise && rng.next() < style.valueOften) return raiseTo(view, target, chip)
  const { pot, call } = callTerms(view.seats, seat, legal!.callAmount)
  const needed = price(view, style, betters.at(-1)!, { pot, call }, prizes)
  // La prudenza è intera da mezzo piatto in su: una puntata minuscola non spaventa e costa poco.
  const caution = safe ? 0 : (style.margin + style.respect * bets) * Math.min(1, needed / 0.25)
  return (prizes && safe) || mine >= needed + caution ? { type: 'call' } : { type: 'fold' }
}

/** La mossa di un bot, dalla sola vista del suo posto. `prizes`: i premi dal primo posto, solo nei tornei. */
export function profileBot(view: PlayerView, profile: ProfileId, rng: Rng, prizes?: number[]): Action {
  return (view.street === 'preflop' ? preflop : postflop)(view, STYLES[profile], rng, prizes)
}

/** Fa agire il bot di turno passandogli solo la sua vista. */
export function playBotTurn(state: HandState, profile: ProfileId, rng: Rng): HandState {
  return applyAction(state, profileBot(viewFor(state, state.toAct!), profile, rng))
}

/** Un profilo per bot, dal seed; al posto 0 siedo io. I primi quattro sono tutti diversi, poi si mescola chi siede dove. */
export function assignProfiles(seed: string, seats: number): (ProfileId | null)[] {
  const rng = createRng(`${seed}/profili`)
  const shuffled = <T>(list: readonly T[]) => {
    const rest = [...list]
    return list.map(() => rest.splice(rng.int(rest.length), 1)[0])
  }
  const bots = [...shuffled(PROFILE_IDS), ...shuffled(PROFILE_IDS)].slice(0, seats - 1)
  return [null, ...shuffled(bots)]
}
