import { fullDeck, parseCards, rankOf, suitOf } from '../engine/cards.ts'
import { CATEGORY } from '../engine/evaluator.ts'
import type { HandState } from '../engine/hand.ts'
import { takeRake } from '../engine/rake.ts'
import { createRng } from '../engine/rng.ts'
import { viewFor } from '../engine/view.ts'
import { allCombos, equity, type Combo } from '../math/equity.ts'
import { callEv, callTerms, hitProbability, impliedOddsNeeded, requiredEquity, ruleOfTwoAndFour } from '../math/odds.ts'
import { improvingOuts, outsAgainst } from '../math/outs.ts'
import { repeatCall } from '../math/variance.ts'
import { RAKE } from '../table/session.ts'
import type { Exercise, Lesson } from './exercises.ts'
import { num, pct } from './numbers.ts'
import { play, setup } from './stage.ts'

const ROUND = 'Arrotonda al punto intero: uno scarto di 1 va bene.'
const whole = (share: number) => Math.round(share * 100)
const hands = (text: string) => text.split(' ')

// Combinazioni
const RANKS = '23456789TJQKA'
/** Combinazioni di una mano come "AK" o "QQ", tolte le carte già viste. */
const combosOf = (hand: string, seen = ''): Combo[] => {
  const wanted = [...hand].map((r) => RANKS.indexOf(r) + 2).sort((a, b) => a - b).join()
  return allCombos(parseCards(seen)).filter((combo) => combo.map(rankOf).sort((a, b) => a - b).join() === wanted)
}
const all = allCombos([])
const suited = (combos: Combo[]) => combos.filter(([a, b]) => suitOf(a) === suitOf(b)).length
const pairs = all.filter(([a, b]) => rankOf(a) === rankOf(b)).length
const aces = combosOf('AA').length
const ak = combosOf('AK')

// Outs: li conta il codice, per tipo di punto raggiunto
const DECK = fullDeck().length
const outsFor = (hole: string, board: string, ...points: number[]) => {
  const outs = improvingOuts(parseCards(hole), parseCards(board))
  return points.reduce((sum, point) => sum + (outs.get(point)?.length ?? 0), 0)
}
const { pair, trips, straight, flush } = CATEGORY
const flushDraw = { hole: 'Th 9h', board: 'Kh 5h 2c' }
const openEnded = { hole: '9c 8d', board: '7h 6s 2c' }
const gutshot = { hole: '9c 8d', board: '6h 5s Kd' }
const overcards = { hole: 'Ac Qd', board: '9h 6s 2c' }
const flushOuts = outsFor(flushDraw.hole, flushDraw.board, flush)
const openOuts = outsFor(openEnded.hole, openEnded.board, straight)
const gutOuts = outsFor(gutshot.hole, gutshot.board, straight)
const oneSided = outsFor('Ac Kd', 'Qh Js 4c', straight)
const overOuts = outsFor(overcards.hole, overcards.board, pair)
const draws = (hole: string, board: string) => ({ rows: [{ label: 'Tu', cards: parseCards(hole) }, { label: 'Board', cards: parseCards(board) }] })
const monster = { hole: 'Jh Th', board: '9h 8c 2h' }
const monsterOuts = outsFor(monster.hole, monster.board, straight, flush)
const combined = { hole: 'Qh Jh', board: 'Kh 9c 4h' }
const eights = { hole: '8c 8d', board: 'Ks 5h 2c' }
const spades = { hole: 'As 4s', board: 'Ks 9s 2d' }
const inside = { hole: 'Jc Td', board: '8h 7s 2c' }

const dirty = { hole: 'Ah 8h', his: '7s 7d', board: 'Qh 7h 3c' }
const hearts = improvingOuts(parseCards(dirty.hole), parseCards(dirty.board)).get(flush)!
const ahead = outsAgainst(parseCards(dirty.hole), parseCards(dirty.his), parseCards(dirty.board)).win
const cleanHearts = hearts.filter((card) => ahead.includes(card)).length

// Probabilità
const unseenFlop = DECK - 2 - 3
const unseenOpen = unseenFlop - 2 // con le carte dell'avversario scoperte
const unseenTurn = DECK - 2 - 4
const nextCard = hitProbability(flushOuts, unseenFlop, 1)
const twoCards = hitProbability(flushOuts, unseenFlop, 2)
const river = (outs: number) => hitProbability(outs, unseenTurn, 1)
const compare = (outs: number) =>
  `**${outs} outs:** con una carta ${pct(hitProbability(outs, unseenFlop, 1))} vero e ${pct(ruleOfTwoAndFour(outs, 1), 0)} stimato; con due carte ${pct(hitProbability(outs, unseenFlop, 2))} vero e ${pct(ruleOfTwoAndFour(outs, 2), 0)} stimato.`

// Pot odds: il piatto e il prezzo li dà il tavolo
const table = (script: string, stacks: [number, number], hole = flushDraw.hole, board = flushDraw.board): HandState =>
  play(setup({ stacks, button: 1, blinds: [1, 2], names: ['Tu', 'Ada'], holes: [hole], board }), script)
const see = (state: HandState) => viewFor(state, 0)
const price = (state: HandState) => {
  const view = see(state)
  const { pot, call } = callTerms(view.seats, 0, view.legal!.callAmount)
  return { pot, call, needed: requiredEquity(pot, call) }
}
const shove = table('r30 c k b30', [200, 60])
const { pot, call, needed } = price(shove)
const rake = takeRake([{ amount: pot + call, split: false }], RAKE)[0]
const potBet = table('r20 c k b40', [200, 200], openEnded.hole, openEnded.board)
const full = price(potBet)
const bets: [string, number][] = [['un terzo del piatto', 1 / 3], ['metà piatto', 1 / 2], ['due terzi', 2 / 3], ['tutto il piatto', 1], ['il doppio del piatto', 2]]
const afterBet = (before: number, bet: number) => ({ pot: before + bet, call: bet, needed: requiredEquity(before + bet, bet) })
const half = afterBet(80, 40)
const third = afterBet(90, 30)
const dear = afterBet(60, 60)
const cheap = afterBet(100, 20)

// Equity: tutti casi enumerati, il generatore non serve
const exact = (hole: string, board: string, range: Combo[]) =>
  equity({ hero: parseCards(hole) as Combo, opponents: [range], board: parseCards(board) }, { rng: createRng('') }).equity
const againstAk = exact(flushDraw.hole, flushDraw.board, [parseCards('As Kd') as Combo])
const counted = (hole: string, board: string, names: string[]) => {
  const range = names.map((name) => combosOf(name, `${hole} ${board}`))
  const beats = range.filter((combos) => exact(hole, board, combos) === 1).reduce((sum, combos) => sum + combos.length, 0)
  const total = range.flat().length
  return { sizes: range.map((combos) => combos.length), beats, total, equity: exact(hole, board, range.flat()) }
}
const topPair = { hole: 'As Jd', board: 'Ad 9s 6c 4h 2d', range: hands('AQ AT 87') }
const showdown = counted(topPair.hole, topPair.board, topPair.range)
const kings = { hole: 'Kh Qd', board: 'Ks 8d 5c 3h 2s', range: hands('AK 88 KJ KT') }
const bluffCatch = counted(kings.hole, kings.board, kings.range)

// EV
const gain = callEv(twoCards, pot, call)
const evExercise = { equity: 0.4, pot: 150, call: 50 }
const evQuiz = { equity: 0.5, pot: 60, call: 20 }

// Implied odds
const turnBet = afterBet(60, 30)
const misses = unseenTurn - flushOuts
const missing = impliedOddsNeeded(river(flushOuts), turnBet.pot, turnBet.call)
const thin = afterBet(40, 20)
const behind = 40
const thinNeeded = impliedOddsNeeded(river(gutOuts), thin.pot, thin.call)

// Varianza: stesso call, stesso piccolo vantaggio, mille giocatori. Un test controlla che i seed
// scelti diano risultati tipici, vicini al conto esatto.
const edge = { equity: 0.27, pot, call }
const edgeEv = callEv(edge.equity, edge.pot, edge.call)
const PLAYERS = 1000
const spreads = [10, 100, 1000].map((times) => ({ times, ...repeatCall(edge, times, PLAYERS, createRng(`sessioni/${times}`)) }))
const signed = (value: number) => (value > 0 ? '+' : '') + num(value)

const count = (id: string, prompt: string, answer: number, unit: string, why: string, scene?: Exercise['scene']): Exercise =>
  ({ id, kind: 'number', prompt, answer, unit, why, scene })
const percent = (id: string, prompt: string, share: number, why: string, scene?: Exercise['scene']): Exercise =>
  ({ id, kind: 'number', prompt: `${prompt} ${ROUND}`, answer: whole(share), unit: '%', tolerance: 1, why, scene })

export const MATEMATICA: Lesson = {
  id: 'matematica',
  title: 'Matematica',
  summary: 'Quante volte vinci, quanto ti costa provarci e quando conviene.',
  steps: [
    {
      id: 'mate-combinazioni',
      title: 'Le combinazioni',
      body: [
        { p: `Le tue due carte possono arrivare in ${num(all.length)} modi diversi. Ognuno è una [[combinazione]]: conta anche il seme. Non è la combinazione di cinque carte che forma il punto: qui si parla solo delle due coperte.` },
        { list: [
          `**Una coppia precisa, come A-A:** ${aces} combinazioni.`,
          `**Due carte diverse dello stesso seme**, dette [[suited]], come AKs: ${suited(ak)}, una per seme.`,
          `**Due carte diverse di semi diversi**, dette [[offsuit]], come AKo: ${ak.length - suited(ak)}.`,
        ] },
        { p: `Quindi A-K, tra suited e offsuit, ha ${ak.length} combinazioni contro le ${aces} di A-A: è molto più frequente. Una coppia qualsiasi ti arriva il ${pct(pairs / all.length)} delle volte, A-A una volta su ${num(all.length / aces)}.` },
        { p: 'Le carte che vedi tolgono combinazioni agli altri. Una carta così si chiama [[blocker]].' },
        { steps: [
          `Gli assi sono 4: A-A si può formare in ${aces} modi.`,
          `Se un asso ce l’hai tu, ne restano 3: A-A si può formare in ${combosOf('AA', 'As').length} modi.`,
        ] },
      ],
      exercise: count('mate-es-combinazioni', 'Hai A e K. Quante combinazioni di A-A può avere un avversario?', combosOf('AA', 'As Kh').length, 'combinazioni',
        'Restano A♥, A♦ e A♣: si possono unire a due a due in tre modi. Il tuo K non cambia niente per A-A.',
        { rows: [{ label: 'Tu', cards: parseCards('As Kh') }] }),
    },
    {
      id: 'mate-outs',
      title: 'Gli outs',
      body: [
        { p: 'Gli [[outs]] sono le carte ancora da vedere che ti danno un punto che di solito basta a vincere. Si contano soprattutto quando hai un [[draw]]: una mano incompleta a cui manca una carta.' },
        { rows: [{ label: 'Tu', cards: parseCards(flushDraw.hole) }, { label: 'Board', cards: parseCards(flushDraw.board) }], caption: 'Quattro cuori: te ne manca uno per il colore.' },
        { steps: ['I cuori nel mazzo sono 13.', 'Quattro li vedi già: due tuoi e due sul board.', `13 − 4 = ${flushOuts} outs.`] },
        { p: 'I casi da ricordare:' },
        { list: [
          `[[flush draw|Flush draw]], quattro carte dello stesso seme: ${flushOuts} outs.`,
          `[[open-ended|Open-ended]], quattro carte in fila aperte ai due lati, come 6-7-8-9: ${openOuts} outs, i quattro 5 e i quattro 10. Attento a J-Q-K-A e A-2-3-4: sono in fila, ma si chiudono da un lato e hanno solo ${oneSided} outs.`,
          `[[gutshot|Gutshot]], scala a cui manca una carta in mezzo, come 5-6-8-9: ${gutOuts} outs, i quattro 7.`,
          `Due [[overcard]], cioè due carte più alte del board, per fare coppia: ${overOuts} outs. Sono i più deboli, perché una coppia spesso non basta.`,
        ] },
        { p: 'Se hai due draw insieme, somma gli outs ma **conta una volta sola** le carte che li chiudono entrambi.' },
      ],
      exercise: count('mate-es-outs', 'Quanti outs hai per fare scala o colore?', monsterOuts, 'outs',
        `Per il colore ${flushOuts} cuori. Per la scala quattro Q e quattro 7, ma Q♥ e 7♥ le hai già contate: ${flushOuts} + 8 − 2 = ${monsterOuts}.`, draws(monster.hole, monster.board)),
    },
    {
      id: 'mate-sporchi',
      title: 'Outs che valgono meno',
      body: [
        { p: 'Una carta può migliorare il tuo punto e, insieme, migliorare di più quello di un altro. Prima di contare un out chiediti: se esce, sono davvero davanti?' },
        { rows: [{ label: 'Tu', cards: parseCards('9c 8d') }, { label: 'Board', cards: parseCards('7h 6h 2s') }], caption: `Hai una open-ended: ${outsFor('9c 8d', '7h 6h 2s', straight)} outs. Ma sul board ci sono due cuori.` },
        { list: [
          'Il 5♥ e il 10♥ ti danno la scala, ma portano il terzo cuore: chi ha due cuori in mano fa colore e ti batte.',
          'Una carta che forma una coppia sul board può dare un full a chi ha già un tris o una doppia coppia.',
          'Se ti serve una coppia, qualcuno può averne già una più alta, o due.',
        ] },
        { p: 'Non sai che carte hanno gli altri, quindi non esiste un conto esatto. In pratica conta per intero gli outs sicuri e togline qualcuno se il board è pericoloso.' },
      ],
      exercise: count('mate-es-sporchi', 'Mettiamo di vedere le carte di Bruno: ha già un tris. Dei 9 cuori che ti danno il colore, quanti ti portano davanti al turn?', cleanHearts, 'carte',
        'Il 3♥ ti dà il colore ma forma una coppia sul board: Bruno fa full, 7-7-7-3-3. E anche con il colore fatto non è finita: al river il board può ancora formare una coppia.',
        { rows: [{ label: 'Tu', cards: parseCards(dirty.hole) }, { label: 'Bruno', cards: parseCards(dirty.his) }, { label: 'Board', cards: parseCards(dirty.board) }] }),
    },
    {
      id: 'mate-probabilita',
      title: 'Dagli outs alla probabilità',
      body: [
        { p: `Al flop vedi 5 carte su ${DECK}: ne restano ${unseenFlop}. Quelle in mano agli altri contano come non viste, perché potrebbero essere qualsiasi.` },
        { p: `Con un flush draw, ${flushOuts} outs:` },
        { steps: [
          `Colore al turn: ${flushOuts} / ${unseenFlop} = ${pct(nextCard)}.`,
          `Niente colore né al turn né al river: ${unseenFlop - flushOuts}/${unseenFlop} × ${misses}/${unseenTurn} = ${pct(1 - twoCards)}.`,
          `Colore entro il river: 100% − ${pct(1 - twoCards)} = ${pct(twoCards)}.`,
        ] },
        { p: 'Al tavolo questi conti non li fai. Usi la [[regola del 2 e del 4]], che è una stima:' },
        { list: ['**una carta da vedere:** outs × 2;', '**due carte da vedere:** outs × 4.'] },
        { p: 'Ecco quanto sbaglia, partendo dal flop:' },
        { list: [gutOuts, openOuts, flushOuts, monsterOuts].map(compare) },
        { p: `Con pochi outs va benissimo. Con due carte e tanti outs promette troppo.` },
        { p: '**Attento a usare il 4 al flop quando al turn si punta ancora.** Il 4 vale solo se vedrai tutte e due le carte senza pagare altro, per esempio perché sei all-in tu, o lo sono tutti gli avversari rimasti. Se al turn può arrivare un’altra puntata, per adesso stai comprando una carta sola: usa il 2.' },
      ],
      exercise: count('mate-es-regola', 'Al flop hai una open-ended. Ada è all-in e tu chiami: vedrai turn e river senza pagare altro. Che probabilità ti dà la regola?',
        whole(ruleOfTwoAndFour(openOuts, 2)), '%',
        `${openOuts} outs × 4. Il valore esatto è ${pct(hitProbability(openOuts, unseenFlop, 2))}: la stima è ottima.`, draws(openEnded.hole, openEnded.board)),
    },
    {
      id: 'mate-pot-odds',
      title: 'Le pot odds',
      body: [
        { p: 'Sapere quante volte vinci non basta: conta anche il prezzo. Le [[pot odds]] confrontano quello che paghi con quello che c’è in palio.' },
        { view: see(shove), caption: `Nel piatto c’erano ${pot - call} fiches. Ada va all-in con le ultime ${call}.` },
        { steps: [
          `Piatto adesso, con la puntata di Ada: ${pot - call} + ${call} = ${pot}.`,
          `Il tuo call: ${call}.`,
          `Piatto finale: ${pot} + ${call} = ${pot + call}.`,
          `Ti serve vincere almeno ${call} / ${pot + call} = ${pct(needed, 0)} delle volte.`,
        ] },
        { p: `Si dice anche che il piatto ti dà ${num(pot / call)} a 1: rischi ${call} per vincerne ${pot}.` },
        { p: 'Se hai abbastanza fiches per chiamare tutto, la percentuale dipende da quanto è grande la puntata rispetto al piatto. Se la puntata è:' },
        { list: bets.map(([name, size]) => `${name}, ti serve il ${pct(requiredEquity(1 + size, size), 0)};`).map((line, i) => (i === bets.length - 1 ? line.replace(';', '.') : line)) },
        { p: `Ora il confronto. Ada è all-in, quindi vedrai due carte: il flush draw si chiude il ${pct(twoCards)} delle volte e te ne basta il ${pct(needed, 0)}. **Il call conviene.** Se invece Ada avesse altre fiches da puntare al turn, conteresti su una carta sola, il ${pct(nextCard)}: da solo non basterebbe.` },
        { p: `Il [[rake]], la parte di piatto che la sala trattiene, alza un po’ il prezzo. Al nostro tavolo è il ${RAKE.percent}%, al massimo ${RAKE.cap} fiches: qui il ${RAKE.percent}% di ${pot + call}, cioè ${rake} fiches. Se vinci ne prendi ${pot + call - rake}, e ti serve ${call} / ${pot + call - rake} = ${pct(call / (pot + call - rake), 0)}. Per tenere semplici i conti, negli altri esempi lo ignoriamo.` },
      ],
      exercise: percent('mate-es-pot-odds', `Ada punta ${full.call} in un piatto che era di ${full.pot - full.call}. Quante volte devi vincere, almeno, perché il call vada in pari? Ignora il rake.`, full.needed,
        `Il piatto ora è ${full.pot}, il tuo call ${full.call}: ${full.call} / ${full.pot + full.call} = ${pct(full.needed)}. Un errore facile è dividere per ${full.pot} e dimenticare il proprio call.`, { view: see(potBet) }),
    },
    {
      id: 'mate-equity',
      title: 'L’equity',
      body: [
        { p: 'L’[[equity]] è la parte di piatto che ti spetterebbe in media se si arrivasse allo showdown senza altre puntate.' },
        { p: 'Si confronta con le pot odds **quando non si punterà più**: siete al river, oppure tu o tutti gli avversari rimasti siete all-in. Se al turn può arrivare un’altra puntata, l’equity fino al river promette troppo: lo stesso errore del 4 al flop.' },
        { p: 'Gli outs la stimano, ma non sono la stessa cosa: puoi vincere anche senza chiudere il draw, e puoi chiuderlo e perdere.' },
        { rows: [{ label: 'Tu', cards: parseCards(flushDraw.hole) }, { label: 'Ada', cards: parseCards('As Kd') }, { label: 'Board', cards: parseCards(flushDraw.board) }],
          caption: `Se vedi anche le carte di Ada, quelle ignote sono ${unseenOpen} e non ${unseenFlop}: il colore arriva il ${pct(hitProbability(flushOuts, unseenOpen, 2))} delle volte. La tua equity è del ${pct(againstAk)}: a volte vinci senza colore, a volte fai colore e Ada fa full.` },
        { p: 'Le carte di Ada però non le vedi. Puoi solo pensare a tutte le mani che giocherebbe così: è il suo [[range]]. L’equity è la media contro tutte quelle, e **vale quanto vale la tua ipotesi**.' },
        { p: 'Al river non escono più carte, quindi basta contare le combinazioni che batti. Quelle con cui pareggi valgono metà.' },
        { rows: [{ label: 'Tu', cards: parseCards(topPair.hole) }, { label: 'Board', cards: parseCards(topPair.board) }], caption: 'Secondo te Ada può avere A-Q, A-10 oppure 8-7, una scala mai arrivata. Ogni combinazione è ugualmente probabile.' },
        { steps: [
          `A-Q ti batte: ${showdown.sizes[0]} combinazioni, 2 assi rimasti per 4 donne.`,
          `A-10 perde: ${showdown.sizes[1]} combinazioni.`,
          `8-7 perde: ${showdown.sizes[2]} combinazioni.`,
          `Ne batti ${showdown.beats} su ${showdown.total}: equity ${pct(showdown.equity, 0)}.`,
        ] },
      ],
      exercise: percent('mate-es-equity', `Sei al river. Secondo te Ada può avere A-K (${bluffCatch.sizes[0]} combinazioni), 8-8 (${bluffCatch.sizes[1]}), K-J (${bluffCatch.sizes[2]}) o K-10 (${bluffCatch.sizes[3]}), e ogni combinazione è ugualmente probabile. Qual è la tua equity?`, bluffCatch.equity,
        `Batti K-J e K-10: ${bluffCatch.beats} combinazioni su ${bluffCatch.total}, cioè ${pct(bluffCatch.equity)}. A-K ha il kicker più alto e 8-8 ha un tris.`, draws(kings.hole, kings.board)),
    },
    {
      id: 'mate-ev',
      title: 'Il valore atteso',
      body: [
        { p: 'L’[[EV]], valore atteso, dice quante fiches guadagni o perdi in media con una decisione. È il conto che mette insieme equity e prezzo.' },
        { p: `Torniamo all’all-in di Ada: ${pot} fiches nel piatto, ${call} da chiamare. Per semplicità diciamo che vinci solo quando arriva il colore.` },
        { steps: [
          `Vinci il ${pct(twoCards)} delle volte un piatto finale di ${pot + call}: ${num(twoCards, 2)} × ${pot + call} = ${num(twoCards * (pot + call), 1)}.`,
          `Togli il call, che paghi sempre: ${num(twoCards * (pot + call), 1)} − ${call} = ${signed(Math.round(gain))}.`,
        ] },
        { p: `Ogni volta che fai questo call guadagni in media circa ${num(gain)} fiches. In una mano sola non succede mai: o ne vinci ${pot} o ne perdi ${call}. La media si vede solo ripetendo.` },
        { p: 'Il fold ha EV zero: non metti e non prendi niente. **Quello che hai già messo nel piatto non è più tuo** e non deve entrare nel conto. Un call conviene se il suo EV è sopra lo zero, anche se perdi più spesso di quanto vinci.' },
      ],
      exercise: count('mate-es-ev', `Nel piatto ci sono ${evExercise.pot} fiches, puntata compresa. Il call costa ${evExercise.call} e la tua equity è del ${pct(evExercise.equity, 0)}. Quanto guadagni in media con il call? Ignora il rake.`,
        Math.round(callEv(evExercise.equity, evExercise.pot, evExercise.call)), 'fiches',
        `${num(evExercise.equity, 1)} × ${evExercise.pot + evExercise.call} = ${num(evExercise.equity * (evExercise.pot + evExercise.call))}, meno i ${evExercise.call} del call. Perdi sei volte su dieci e ci guadagni lo stesso.`),
    },
    {
      id: 'mate-implied',
      title: 'Le implied odds',
      body: [
        { p: 'A volte il prezzo di adesso non basta, ma se chiudi il draw puoi vincere altre fiches dopo. Sono le [[implied odds]].' },
        { p: `Sei al turn con un flush draw. Nel piatto ce ne sono ${turnBet.pot}, puntata compresa, e il call costa ${turnBet.call}. Ti serve il ${pct(turnBet.needed, 0)}, ma con una carta sola chiudi il ${pct(river(flushOuts))} delle volte. Quanto deve pagarti Ada al river?` },
        { steps: [
          `Su ${unseenTurn} carte possibili, ${misses} volte non chiudi e perdi ${turnBet.call}: ${misses} × ${turnBet.call} = ${num(misses * turnBet.call)}.`,
          `${flushOuts} volte chiudi e vinci ${turnBet.pot}: ${flushOuts} × ${turnBet.pot} = ${num(flushOuts * turnBet.pot)}.`,
          `Mancano ${num(misses * turnBet.call)} − ${num(flushOuts * turnBet.pot)} = ${num(misses * turnBet.call - flushOuts * turnBet.pot)}, da dividere per le ${flushOuts} volte buone: ${num(missing, 1)}. Ti servono almeno ${num(Math.ceil(missing))} fiches in media.`,
        ] },
        { p: '“In media” comprende le volte in cui Ada vede il terzo cuore e fa fold. Quindi chiediti:' },
        { list: [
          '**Ci sono abbastanza fiches?** Puoi vincere al massimo lo stack più piccolo tra il tuo e il suo.',
          '**Mi pagherà?** Un colore sul board si vede subito, una scala con una carta in mezzo molto meno.',
          '**Se chiudo, vinco davvero?** Con un colore basso puoi pagare tu un colore più alto.',
        ] },
        { p: 'È una stima, non un calcolo. Se per giustificare un call devi immaginare che ti paghino sempre, meglio il fold.' },
      ],
      exercise: {
        id: 'mate-es-implied', kind: 'choice',
        prompt: `Sei al turn con una gutshot: ${gutOuts} outs, una carta da vedere. Nel piatto ci sono ${thin.pot} fiches, puntata compresa, e il call costa ${thin.call}. Dopo la puntata ad Ada restano ${behind} fiches. Il call conviene?`,
        options: ['Sì: con le implied odds un draw conviene sempre', 'Sì: basta vincerle altre 20 fiches', 'No: anche vincendo tutte le sue fiches non basta'],
        answer: thinNeeded > behind ? 2 : 1,
        why: `Su ${unseenTurn} carte, ${unseenTurn - gutOuts} volte perdi ${thin.call} fiches e ${gutOuts} volte ne vinci ${thin.pot}. Per andare in pari dovresti vincerne altre ${num(Math.ceil(thinNeeded))} ogni volta che chiudi, e Ada ne ha ${behind}.`,
      },
    },
    {
      id: 'mate-varianza',
      title: 'La varianza',
      body: [
        { p: 'Puoi decidere bene e perdere, decidere male e vincere. Quanto i risultati ballano intorno alla media si chiama [[varianza]].' },
        { p: `Prendiamo un call con un vantaggio piccolo: ${edge.pot} fiches nel piatto, ${edge.call} da pagare, equity del ${pct(edge.equity, 0)} contro il ${pct(needed, 0)} che serve. Senza rake, in media rende ${num(edgeEv, 1)} fiches. Il computer lo ha fatto ripetere a ${num(PLAYERS)} giocatori, tutti con lo stesso vantaggio:` },
        { list: spreads.map(({ times, losing, low, high }) =>
          `**Dopo ${num(times)} volte** la media attesa è ${signed(edgeEv * times)}. In perdita: ${pct(losing, 0)} dei giocatori. Nove su dieci stanno tra ${signed(low)} e ${signed(high)}.`) },
        { p: 'Tutti hanno giocato allo stesso modo. Con il tempo il vantaggio emerge, ma ci vuole molto: mille decisioni come questa non stanno in una serata.' },
        { p: `E il rake pesa proprio sui vantaggi piccoli: con quello del nostro tavolo questo call scenderebbe da ${num(edgeEv, 1)} a ${num(callEv(edge.equity, edge.pot - rake, edge.call), 1)} fiches in media.` },
        { list: [
          'Una sessione vinta non dimostra che giochi bene, e una persa non dimostra che giochi male.',
          '**Giudica la decisione, non il risultato:** con quello che sapevi in quel momento, il conto tornava?',
          'La varianza non aggiusta le decisioni sbagliate: a lungo andare un EV negativo perde.',
        ] },
      ],
      exercise: {
        id: 'mate-es-varianza', kind: 'choice',
        prompt: 'Ti serviva il 25% e avevi il 38% di equity. Hai chiamato e hai perso. Che cosa concludi?',
        options: ['Il call era sbagliato: hai perso', 'La decisione era buona, il risultato no', 'La prossima volta vincerai, perché ora ti spetta'],
        answer: callEv(0.38, 90, 30) > 0 ? 1 : 0,
        why: 'Con il 38% perdi comunque più di sei volte su dieci, e il call rende lo stesso. Le carte non ricordano la mano prima: nessuna vittoria ti “spetta”.',
      },
    },
  ],
  quiz: [
    count('mate-q-coppia', 'In quante combinazioni si può formare Q-Q, se non vedi nessuna donna?', combosOf('QQ').length, 'combinazioni', 'Quattro donne prese a due a due: sei modi.'),
    count('mate-q-ak', 'Quante combinazioni ha A-K in tutto, tra suited e offsuit?', ak.length, 'combinazioni', `Quattro assi per quattro re: ${suited(ak)} suited e ${ak.length - suited(ak)} offsuit.`),
    count('mate-q-set-board', 'Sul flop c’è un K e tu non ne hai. Quante combinazioni di K-K può avere Ada?', combosOf('KK', '9c 8d Ks 7d 2c').length, 'combinazioni',
      'Restano tre re, che si uniscono a due a due in tre modi.', draws('9c 8d', 'Ks 7d 2c')),
    count('mate-q-gutshot', 'Quanti outs hai per fare scala?', outsFor(inside.hole, inside.board, straight), 'outs', 'Ti serve un 9, in mezzo tra 8 e 10. I 9 sono quattro.', draws(inside.hole, inside.board)),
    count('mate-q-colore', 'Quanti outs hai per fare colore?', outsFor(spades.hole, spades.board, flush), 'outs', 'Tredici picche meno le quattro che vedi.', draws(spades.hole, spades.board)),
    count('mate-q-colore-gutshot', 'Quanti outs hai per fare scala o colore?', outsFor(combined.hole, combined.board, straight, flush), 'outs',
      'Nove cuori per il colore e quattro 10 per la scala. Il 10♥ è in tutti e due i gruppi e si conta una volta: 9 + 4 − 1.', draws(combined.hole, combined.board)),
    count('mate-q-tris', 'Quanti outs hai per fare tris?', outsFor(eights.hole, eights.board, trips), 'outs', 'Di 8 ne restano due.', draws(eights.hole, eights.board)),
    {
      id: 'mate-q-ordine-outs', kind: 'order', prompt: 'Metti questi draw in ordine, da quello con più outs a quello con meno.',
      items: ([['Flush draw', flushOuts], ['Gutshot', gutOuts], ['Due overcard', overOuts], ['Open-ended', openOuts]] as [string, number][]).sort((a, b) => b[1] - a[1]).map(([name]) => name),
      why: `Sono ${flushOuts}, ${openOuts}, ${overOuts} e ${gutOuts}. Le due overcard però danno solo una coppia: quegli outs valgono meno degli altri.`,
    },
    count('mate-q-regola-turn', 'Sei al turn con un flush draw. Che probabilità ti dà la regola del 2?', whole(ruleOfTwoAndFour(flushOuts, 1)), '%',
      `${flushOuts} × 2. È una stima: il valore esatto è ${pct(river(flushOuts))}.`, draws(spades.hole, `${spades.board} 7h`)),
    {
      id: 'mate-q-per-quattro', kind: 'choice', prompt: 'Sei al flop. Quando puoi moltiplicare gli outs per 4?',
      options: ['Solo se vedrai turn e river senza dover pagare ancora', 'Sempre, perché mancano due carte', 'Solo con un flush draw'], answer: 0,
      why: 'Il 4 stima la probabilità su due carte. Se al turn può arrivare un’altra puntata, il prezzo di adesso compra solo la prossima carta, e si usa il 2.',
    },
    {
      id: 'mate-q-regola-alta', kind: 'choice', prompt: `Con ${monsterOuts} outs e due carte da vedere la regola del 4 dice ${pct(ruleOfTwoAndFour(monsterOuts, 2), 0)}. Com’è questa stima?`,
      options: ['È esatta', 'È troppo bassa: la probabilità vera è più del 70%', `È troppo alta: la probabilità vera è circa il ${pct(hitProbability(monsterOuts, unseenFlop, 2), 0)}`],
      answer: hitProbability(monsterOuts, unseenFlop, 2) < ruleOfTwoAndFour(monsterOuts, 2) ? 2 : 1,
      why: 'Con tanti outs la regola conta due volte i casi in cui ne escono due. Resta comunque un draw molto forte.',
    },
    percent('mate-q-meta', `Il piatto è di ${half.pot - half.call} e Ada punta ${half.call}. Quante volte devi vincere, almeno, per chiamare in pari? Ignora il rake.`, half.needed,
      `${half.call} / (${half.pot} + ${half.call}) = ${pct(half.needed, 0)}. Contro una puntata di metà piatto è sempre così.`),
    percent('mate-q-terzo', `Il piatto è di ${third.pot - third.call} e Ada punta ${third.call}. Quante volte devi vincere, almeno, per chiamare in pari? Ignora il rake.`, third.needed,
      `${third.call} / (${third.pot} + ${third.call}) = ${pct(third.needed, 0)}. Più la puntata è piccola, meno spesso devi vincere.`),
    {
      id: 'mate-q-caro', kind: 'choice', prompt: `Sei al turn con un flush draw. Il piatto è di ${dear.pot - dear.call} e Ada va all-in per ${dear.call}. Le pot odds bastano per chiamare?`,
      scene: draws(spades.hole, `${spades.board} 7h`),
      options: [
        `Sì: serve il ${pct(dear.needed, 0)} e chiudi circa il ${pct(hitProbability(flushOuts, unseenFlop, 2), 0)} delle volte`,
        `No: serve il ${pct(dear.needed, 0)} e chiudi circa il ${pct(river(flushOuts), 0)} delle volte`,
        `Sì: serve il ${pct(river(flushOuts), 0)} e chiudi circa il ${pct(dear.needed, 0)} delle volte`,
      ],
      answer: river(flushOuts) < dear.needed ? 1 : 2,
      why: 'Resta una carta sola da vedere. E Ada è all-in: non ci sono altre fiches da vincere dopo, quindi niente implied odds.',
    },
    {
      id: 'mate-q-conviene', kind: 'choice', prompt: `Sei al turn con un flush draw. Il piatto è di ${cheap.pot - cheap.call} e Ada punta ${cheap.call}. Le pot odds bastano per chiamare?`,
      scene: draws(spades.hole, `${spades.board} 7h`),
      options: [
        `No: serve il ${pct(river(flushOuts), 0)} e chiudi circa il ${pct(cheap.needed, 0)} delle volte`,
        'No: con un draw si chiama solo al flop',
        `Sì: serve il ${pct(cheap.needed, 0)} e chiudi circa il ${pct(river(flushOuts), 0)} delle volte`,
      ],
      answer: river(flushOuts) > cheap.needed ? 2 : 0,
      why: `${cheap.call} / ${cheap.pot + cheap.call} = ${pct(cheap.needed)}. Il prezzo è basso perché la puntata è piccola rispetto al piatto.`,
    },
    count('mate-q-ev', `Nel piatto ci sono ${evQuiz.pot} fiches, puntata compresa. Il call costa ${evQuiz.call} e la tua equity è del ${pct(evQuiz.equity, 0)}. Quanto guadagni in media con il call? Ignora il rake.`,
      Math.round(callEv(evQuiz.equity, evQuiz.pot, evQuiz.call)), 'fiches', `Metà di ${evQuiz.pot + evQuiz.call} è ${num(evQuiz.equity * (evQuiz.pot + evQuiz.call))}, meno i ${evQuiz.call} del call.`),
    {
      id: 'mate-q-ev-fold', kind: 'choice', prompt: 'Hai già messo 40 fiches nel piatto. Ada punta e devi decidere. Qual è l’EV del fold?',
      options: ['−40: le perdi facendo fold', '0: quelle fiches non sono più tue', '+40: le salvi facendo fold'], answer: 1,
      why: 'Quelle 40 sono nel piatto qualunque cosa tu faccia. Decidi solo sulle fiches che metti da adesso in poi: chiamare “perché ormai ho messo tanto” è un errore classico.',
    },
    {
      id: 'mate-q-implied', kind: 'choice', prompt: 'In quale caso hai le implied odds migliori?',
      options: ['Un flush draw, e Ada è già all-in', 'Una gutshot, e Ada ha ancora molte fiches', 'Un flush draw, e ad Ada restano 5 fiches'], answer: 1,
      why: 'Contano le fiches che puoi ancora vincere, e un avversario all-in non ne ha più. Inoltre una scala con la carta in mezzo si nota poco. Attento però: implied odds migliori non vuol dire che il call convenga, perché una gutshot si chiude di rado.',
    },
    {
      id: 'mate-q-fortuna', kind: 'choice', prompt: 'Ti serviva il 33%, avevi solo una gutshot al turn e hai chiamato l’all-in di Ada. È arrivata la scala. Com’è stata la tua giocata?',
      options: ['Una decisione giusta, perché hai vinto', 'Né giusta né sbagliata: dipende dalla fortuna', 'Una decisione sbagliata, andata bene'],
      answer: river(gutOuts) < 0.33 ? 2 : 0,
      why: `La scala arrivava l’${pct(river(gutOuts))} delle volte. Ripetendola perderesti molte fiches: il risultato di una mano non cambia il conto.`,
    },
  ],
}
