import { advise, type Advice, type Move } from '../coach/advise.ts'
import { parseCards } from '../engine/cards.ts'
import type { HandState } from '../engine/hand.ts'
import { createRng } from '../engine/rng.ts'
import { viewFor, type PlayerView } from '../engine/view.ts'
import { equity, type Combo } from '../math/equity.ts'
import { bubbleFactor, icm } from '../math/icm.ts'
import { callTerms, hitProbability, impliedOddsNeeded, requiredEquity } from '../math/odds.ts'
import { callRange, extraForBehind, pushRange } from '../strategy/push.ts'
import { percentOf, rangeText } from '../strategy/ranges.ts'
import { BOT_NAMES } from '../table/session.ts'
import { createTournament, deal, LEVELS, levelOf, places, prizeOf, PRIZES, type Tournament } from '../table/tournament.ts'
import type { Exercise, GridView, Lesson } from './exercises.ts'
import { num, pct } from './numbers.ts'
import { play, setup } from './stage.ts'

const START = createTournament('lezione', 'lezione').players[0].stack
const SEATS = BOT_NAMES.length + 1
const NAMES = ['Tu', ...BOT_NAMES]

// Gli esempi si giocano all'ottavo livello: con le fiches di partenza sono 10 big blind a testa
const LEVEL = 8
const { smallBlind: SMALL, bigBlind: BIG } = LEVELS[LEVEL - 1]
const ANTE = BIG
const SHORT = START / BIG

/** Io sono il posto 0. In nove: bottone 0, CO 1, UTG+1 5, UTG 6, big blind 7. */
const table = (button: number, hole: string, script = '', stacks: number[] = new Array(SEATS).fill(START)): HandState =>
  play(setup({ stacks, button, blinds: [SMALL, BIG], ante: ANTE, names: NAMES.slice(0, stacks.length), holes: [hole] }), script)
const folds = (count: number) => 'f '.repeat(count)
const see = (state: HandState) => viewFor(state, 0)
/** Chi ha rilanciato per ultimo: il nome nel testo è quello che si vede al tavolo. */
const raiser = (state: HandState) => {
  const event = state.log.findLast((e) => e.type === 'action' && e.action === 'raise')
  return event?.type === 'action' ? state.seats[event.seat].id : ''
}

/** Il consiglio del coach con i premi, come al tavolo da torneo. */
const coach = (view: PlayerView): Advice => advise(view, view.seats.map(() => null), PRIZES)
/** Risponde il coach, così la lezione e il tavolo dicono la stessa cosa. */
function whatNow(id: string, prompt: string, state: HandState, moves: Move[], why: (advice: Advice) => string): Exercise {
  const view = see(state)
  const advice = coach(view)
  const { callAmount } = view.legal!
  const label: Record<Move, string> = {
    fold: 'Fold', check: 'Check', call: `Call ${num(callAmount)}`, bet: 'Bet', raise: 'All-in',
  }
  return { id, kind: 'choice', prompt, scene: { view }, options: moves.map((move) => label[move]), answer: moves.indexOf(advice.best[0]), why: why(advice) }
}
const choice = (id: string, prompt: string, options: string[], answer: number, why: string): Exercise => ({ id, kind: 'choice', prompt, options, answer, why })
const amount = (id: string, prompt: string, answer: number, unit: string, why: string): Exercise => ({ id, kind: 'number', prompt, answer, unit, why })
const rounded = (id: string, prompt: string, share: number, why: string): Exercise =>
  ({ id, kind: 'number', prompt: `${prompt} Arrotonda al punto intero: uno scarto di 1 va bene.`, answer: Math.round(share * 100), unit: '%', tolerance: 1, why })
/** Il prezzo in fiches e in premi, con l'equity della mano. */
const both = ({ numbers, prize }: Advice) => `In fiches basterebbe il ${pct(prize!.chips!, 0)}, in premi serve il ${pct(numbers.required!, 0)}. Contro le mani che suppone il coach hai circa il ${pct(numbers.equity, 0)}.`

// Venetian, Ante Up Championship, foglio del 22 ottobre 2026
const VENETIAN = { entry: 1100, house: 140, stack: 40_000, minutes: 40 }
/** Mani di 200 tornei tra bot: mediana, e intervallo di 8 tornei su 10. Misurati con scripts/tornei.mjs il 02/01/2027. */
const HANDS = { median: 98, from: 73, to: 115 }
const FEE = { entry: 100, house: 10 }
const pool = (FEE.entry - FEE.house) * SEATS
const SMALL_FEE = { entry: 55, house: 5 }

// Livelli
const blinds = (level: number) => `${num(LEVELS[level - 1].smallBlind)}/${num(LEVELS[level - 1].bigBlind)}`
const firstHand = (level: number) => (level - 1) * 10 + 1
const deep = (level: number) => START / LEVELS[level - 1].bigBlind

// Il piatto prima della prima mossa, e quanto costa un giro
const dealt = table(0, 'Jc 8d')
const round = SMALL + BIG + ANTE
const shortBlind = 1500
const paidAnte = setup({ stacks: [START, START, shortBlind], blinds: [SMALL, BIG], ante: ANTE }).seats[2].ante

// Lo stesso raise a 3 big blind con stack diversi
const OPEN = 3 * BIG
const setChance = hitProbability(2, 50, 3)
/** Chiamo dal bottone un raise di UTG: quanti big blind devo vincere dopo il flop perché il solo set basti, e quanti ne restano. */
const setNeeds = impliedOddsNeeded(setChance, OPEN + round, OPEN) / BIG
const potAfterCall = (2 * OPEN + SMALL + ANTE) / BIG
const threeBets = [0, 1, 2].reduce(({ pot, spent }) => ({ pot: pot * 2, spent: spent + pot / 2 }), { pot: potAfterCall, spent: 0 }).spent
/** Apro dal bottone, il big blind va all-in e tocca a me: il prezzo del call. */
const reshoved = (() => {
  const all = 12 * BIG
  const view = see(table(0, '', `${folds(6)} r${OPEN} f r${all}`, [all, ...new Array(SEATS - 1).fill(all + ANTE)]))
  const { pot, call } = callTerms(view.seats, 0, view.legal!.callAmount)
  return { pot, call, needed: requiredEquity(pot, call) }
})()

// Tabelle degli all-in. Il big blind ha già pagato l'ante: contro di lui lo small blind se ne gioca uno di meno
const BASE = '**[[baseline|Baseline]] semplificata**, scritta da noi: conta le fiches e non i premi. Stack uguali, ante pagato dal big blind, percentuali vicine a quelle di PokerSkill (29/12/2026).'
const SOLVED = '**Baseline semplificata**, calcolata dall’app: conta le fiches e non i premi. Stack uguali, percentuale vicina a quella di PokerSkill (29/12/2026). Il big blind ha già pagato l’ante, quindi i big blind in gioco sono'
const PLACES: [string, number][] = [['UTG', 8], ['LJ', 5], ['HJ', 4], ['CO', 3], ['BTN', 2], ['SB', 1]]
const size = (range: Combo[]) => `${num(range.length)} combinazioni: ${pct(percentOf(range) / 100)} delle mani.`
const pushGrid = (label: string, behind: number, stack: number): GridView => {
  const range = pushRange(behind, behind === 1 ? stack - 1 : stack)
  return { label, range: rangeText(range), caption: `${size(range)} ${behind === 1 ? `${SOLVED} ${stack - 1}.` : BASE}` }
}
const pushShare = (behind: number, stack: number) => pct(percentOf(pushRange(behind, behind === 1 ? stack - 1 : stack)) / 100, 0)

// Chiamare dal big blind
const fromUtg = (hole: string) => table(7, hole, `r${START} ${folds(7)}`)
const fromButton = (hole: string) => table(7, hole, `${folds(6)} r${START} f`)
const price = (() => {
  const view = see(fromUtg(''))
  const { pot, call } = callTerms(view.seats, 0, view.legal!.callAmount)
  return { pot, call, needed: requiredEquity(pot, call) }
})()
/** Solo per l'all-in di UTG c'è una percentuale da confrontare. */
const callGrid = (label: string, behind: number, compared: string): GridView => {
  const range = callRange(pushRange(behind, SHORT), price.needed)
  return { label, range: rangeText(range), caption: `${size(range)} **Baseline semplificata**, calcolata dall’app: le mani che contro quella tabella hanno l’equity che serve. Conta le fiches e non i premi. ${compared}` }
}
/** Equity di una mano spinta da UTG, se il big blind chiama. */
const whenCalled = (hole: string) =>
  pct(equity({ hero: parseCards(hole) as Combo, opponents: [callRange(pushRange(8, SHORT), price.needed)], board: [] }, { rng: createRng('chiamato'), samples: 20_000 }).equity, 0)
const callShare = (behind: number) => pct(percentOf(callRange(pushRange(behind, SHORT), price.needed)) / 100, 0)

const thirty = new Array(SEATS).fill(30 * BIG)
const opened = table(0, '4s 4d', `r${OPEN} ${folds(5)}`, thirty)
const firstPush = table(5, 'As Td', `r${START}`)

// La bolla: in quattro con gli stessi stack, lo small blind va all-in contro di me
const four = new Array(4).fill(START)
const bubble = (hole: string) => table(2, hole, `f f r${START}`, four)
const example = bubble('Ks 2d')
const exampleAdvice = coach(see(example))
const exampleCall = callTerms(see(example).seats, 0, see(example).legal!.callAmount)
const after = (mine: number) => icm([START - ANTE - BIG + mine, START + ANTE + BIG - mine, START, START], PRIZES)[0]
const [foldWorth, winWorth] = [after(0), after(exampleCall.pot)]
// Lo stesso, ma con Ada quasi fuori
const nearlyOut = [START, 2000, 20_000, 8000]
const waiting = table(2, 'As Kd', `f r${nearlyOut[2]} f`, nearlyOut)
const evenFactor = bubbleFactor(four, PRIZES, 0, 1)
const leader = [2 * START, START, START, START]
const [leaderFactor, chasedFactor] = [bubbleFactor(leader, PRIZES, 0, 1), bubbleFactor(leader, PRIZES, 1, 0)]

// L'ICM passo per passo
const LEFT = [5000, 3000, 2000]
const chips = LEFT.reduce((a, b) => a + b)
const finishing = PRIZES.map((_, place) => icm(LEFT, PRIZES.map((__, i) => (i === place ? 1 : 0)))[0])
const [mine, ada, bruno] = LEFT
const share = (stack: number, total = chips) => stack / total
const worth = icm(LEFT, PRIZES)[0]
const doubled = icm([2 * START, 0, START, START], PRIZES)[0]
const three = new Array(3).fill(START)
const [threeNow, threeWon, threeLost] = [icm(three, PRIZES)[0], icm([2 * START, 0, START], PRIZES)[0], icm([0, 2 * START, START], PRIZES)[0]]
/** In tre chi perde tutto è terzo, e il terzo è a premio. */
const threeNeeds = (threeNow - threeLost) / (threeWon - threeLost)

// Eliminazioni: Ada e Bruno escono nella stessa mano, quando restano in quattro
const OUT = { ada: 6000, bruno: 3000 }
const [adaPlace, brunoPlace] = places([20_000, OUT.ada, OUT.bruno, 11_000], [29_000, 0, 0, 11_000]).slice(1).map((place) => place!)
/** I bui della mano dopo, secondo l'app. `stacks`: in ordine di posto, 0 a chi è uscito; `last`: chi ha pagato l'ultimo big blind. */
function nextHand(stacks: number[], last: number) {
  const players = stacks.map((stack, seat) => ({ id: NAMES[seat], stack }))
  const before: Tournament = { ...createTournament('bui', 'bui'), players, lastBig: NAMES[last], handNumber: 70 }
  const { config, log } = deal(before).hand!
  const paid = (blind: 'small' | 'big') => {
    const event = log.find((e) => e.type === 'blind' && e.blind === blind)
    return event?.type === 'blind' ? config.players[event.seat].id : null
  }
  return { small: paid('small'), big: paid('big'), button: config.players[config.button].id }
}
const five = new Array(5).fill(START)
const bigBlindOut = nextHand(five.map((stack, seat) => (seat === 2 ? 0 : stack)), 2)
const smallBlindOut = nextHand(five.map((stack, seat) => (seat === 1 ? 0 : stack)), 2)
const lastTwo = nextHand([START, START], 1)
const option = (options: string[], wanted: string) => options.indexOf(wanted)
const blindsText = ({ small, big }: ReturnType<typeof nextHand>) => `${small ? `Small blind ${small}` : 'Nessuno lo small blind'}, big blind ${big}`
const afterBig = ['Small blind Ada, big blind Carla', 'Small blind Carla, big blind Dino', 'Nessuno lo small blind, big blind Carla']
const afterSmall = ['Small blind Bruno, big blind Carla', 'Nessuno lo small blind, big blind Bruno', 'Small blind Carla, big blind Dino']

const noPrize = (SEATS - PRIZES.length) / SEATS

export const TORNEI: Lesson = {
  id: 'tornei',
  title: 'Tornei',
  summary: 'Livelli, ante, giocare con poche fiches e perché vicino ai premi si folda di più.',
  steps: [
    {
      id: 'tor-premi',
      title: 'Che cos’è un torneo',
      body: [
        { p: 'Paghi un’iscrizione, una volta sola, e ricevi delle fiches. Tutti partono con le stesse. Chi le finisce è eliminato, e si va avanti finché uno le ha tutte.' },
        { p: '**Le fiches non sono soldi.** Non le puoi cambiare alla cassa: servono a restare in gioco. I soldi sono nei premi, e i premi dipendono da quando esci. Chi esce presto non prende niente.' },
        { p: `Il torneo di questa app ha un tavolo solo da ${SEATS} posti e paga i primi tre: **${PRIZES[0]}%** al primo, **${PRIZES[1]}%** al secondo, **${PRIZES[2]}%** al terzo. Essere tra i posti pagati si dice [[in the money]]. Non si può fare una [[ricompra]].` },
        { p: 'La sala non prende il [[rake]] da ogni piatto: trattiene una parte dell’iscrizione. Un esempio vero, dal foglio dell’Ante Up Championship del Venetian di Las Vegas, del 22 ottobre 2026:' },
        { steps: [
          `Iscrizione: ${num(VENETIAN.entry)} $.`,
          `Alla sala: ${VENETIAN.house} $, cioè ${VENETIAN.house} / ${num(VENETIAN.entry)} = ${pct(VENETIAN.house / VENETIAN.entry)}.`,
          `Nei premi: ${num(VENETIAN.entry)} − ${VENETIAN.house} = ${VENETIAN.entry - VENETIAN.house} $.`,
        ] },
        { p: 'Ogni torneo ha un foglio così, che si chiama struttura. Prima di iscriverti guarda quattro cose: quanto trattiene la sala, quanti posti sono pagati, quanto durano i livelli, se si possono ricomprare fiches.' },
      ],
      exercise: amount('tor-es-premi', `Siete in ${SEATS}. Ognuno paga ${FEE.entry} €, di cui ${FEE.house} alla sala. I premi sono ${PRIZES.join(', ')}%. Quanti euro prende il secondo?`, (pool * PRIZES[1]) / 100, '€',
        `Nei premi vanno ${FEE.entry - FEE.house} × ${SEATS} = ${pool} €. Il ${PRIZES[1]}% è ${(pool * PRIZES[1]) / 100}.`),
    },
    {
      id: 'tor-livelli',
      title: 'I livelli',
      body: [
        { p: 'Nel cash game i bui restano fermi. In un torneo salgono a ogni [[livello]], così le stesse fiches valgono sempre meno e prima o poi qualcuno deve rischiare.' },
        { p: `In sala un livello dura un tempo fisso: nel torneo del Venetian citato prima, ${VENETIAN.minutes} minuti. In questa app dura **10 mani**. Parti con ${num(START)} fiches; se non ne vinci e non ne perdi, ecco quanti big blind diventano:` },
        { list: [1, 3, 5, 6, 8, 10].map((level) => `**Livello ${level}**, dalla mano ${firstHand(level)}: bui ${blinds(level)}, hai ${num(deep(level), Number.isInteger(deep(level)) ? 0 : 1)} big blind${level === 10 ? '.' : ';'}`) },
        { p: 'Il livello nuovo vale dalla mano dopo, mai a metà di una mano.' },
        { p: `Aspettare le carte buone quindi ha un costo. Ma non è una corsa: abbiamo fatto giocare 200 tornei ai bot, e metà sono durati almeno ${HANDS.median} mani. Otto su dieci sono durati tra ${HANDS.from} e ${HANDS.to}.` },
      ],
      exercise: amount('tor-es-livelli', `Nel torneo di questa app stai giocando la mano numero 47 e hai ${num(8000)} fiches. Quanti big blind sono?`, 8000 / LEVELS[levelOf(47) - 1].bigBlind, 'big blind',
        `Le mani da 41 a 50 sono il livello ${levelOf(47)}, bui ${blinds(levelOf(47))}: ${num(8000)} / ${LEVELS[levelOf(47) - 1].bigBlind} = ${8000 / LEVELS[levelOf(47) - 1].bigBlind}.`),
    },
    {
      id: 'tor-stack',
      title: 'Conta in big blind',
      body: [
        { p: `“Ho ${num(START)} fiches” non vuol dire niente. Con bui ${blinds(1)} sono ${deep(1)} big blind e hai tempo; con bui ${blinds(8)} sono ${deep(8)} e sei corto. **Prima di ogni mano dividi il tuo stack per il big blind.**` },
        { steps: [`${num(18_000)} fiches, bui ${blinds(7)}.`, `${num(18_000)} / ${num(LEVELS[6].bigBlind)} = ${num(18_000 / LEVELS[6].bigBlind, 1)} big blind.`] },
        { p: 'Poi guarda gli altri. Contro uno che ha meno fiches di te puoi vincere o perdere solo quelle che ha lui: è lo [[stack effettivo]].' },
        { p: `Tu ne hai ${num(40_000)}, e a parlare dopo di te resta solo uno che ne ha ${num(9000)}. Con il big blind a ${num(BIG)}, in gioco ci sono **${9000 / BIG} big blind, non ${40_000 / BIG}**. Si decide su quel numero.` },
      ],
      exercise: amount('tor-es-stack', `Bui ${blinds(LEVEL)}. Hai ${num(30_000)} fiches e resta da parlare solo Ada, che ne ha ${num(8000)}. Quanti big blind sono davvero in gioco?`, Math.min(30_000, 8000) / BIG, 'big blind',
        `Conta lo stack più corto: ${num(8000)} / ${num(BIG)} = ${8000 / BIG}. Le tue altre ${num(22_000)} non le puoi perdere contro di lei.`),
    },
    {
      id: 'tor-ante',
      title: 'L’ante',
      body: [
        { p: 'Oltre ai bui, in molti tornei c’è l’[[ante]]. Metterne uno a testa a ogni mano è lento, quindi spesso lo paga il big blind per tutto il tavolo: è il [[big blind ante]]. In questa app è pari a un big blind e c’è dal primo livello.' },
        { view: see(dealt), positions: true, caption: `Bui ${blinds(LEVEL)}. Nel piatto ci sono già ${num(round)} fiches: ${num(SMALL)} di Ada, ${num(BIG)} di Bruno come big blind e altre ${num(ANTE)} sue di ante. L’ante è già nel piatto, quindi davanti a Bruno vedi solo ${num(BIG)}.` },
        { p: 'L’ante non è una puntata: per restare in gioco devi pareggiare il big blind, non il big blind più l’ante. Però c’è di più da vincere, e cambia due cose.' },
        { list: [
          `**Il prezzo di un call scende.** Il bottone rilancia a 2 big blind, lo small blind folda e tocca a te al big blind: senza ante ti serve il ${pct(requiredEquity(2 * BIG + SMALL + BIG, BIG), 0)} di equity, con l’ante il ${pct(requiredEquity(2 * BIG + SMALL + BIG + ANTE, BIG), 0)}.`,
          `**Aspettare costa di più.** In un giro completo paghi una volta lo small blind, una il big blind e una l’ante: ${num(SMALL / BIG, 1)} + 1 + 1 = ${num(round / BIG, 1)} big blind.`,
        ] },
        { p: 'E se il big blind non ha abbastanza fiches per tutto? **Qui paga prima il buio, poi l’ante con quello che resta.** Il foglio del Venetian dice lo stesso. Le procedure della TDA, l’associazione dei direttori di torneo, nel 2019 dicevano il contrario; la versione di oggi non l’abbiamo letta. Può cambiare da sala a sala: chiedi.' },
        { p: 'Un’altra scelta nostra: chi è all-in con meno di un ante e vince prende comunque l’ante intero. Non abbiamo trovato una regola scritta, quindi anche questo chiedilo in sala.' },
      ],
      exercise: amount('tor-es-ante', `Bui ${blinds(LEVEL)}, ante ${num(ANTE)} pagato dal big blind. Tocca a te il big blind e hai solo ${num(shortBlind)} fiches. Con la regola di questa app, quante ne vanno nell’ante?`, paidAnte, 'fiches',
        `Prima il buio, ${num(BIG)}. Ne restano ${num(shortBlind - BIG)}, che vanno tutte nell’ante: sei già all-in.`),
    },
    {
      id: 'tor-profondita',
      title: 'A 100, a 30 e a 12 big blind',
      body: [
        { p: 'Le stesse due carte si giocano in modo diverso secondo quante fiches ci sono dietro.' },
        { p: '**Intorno a 100 big blind** si gioca come nel cash game: le tabelle della lezione Preflop sono fatte per questo.' },
        { p: '**Intorno a 30** le fiches finiscono presto. Fai raise a 3 big blind e chiama solo il big blind:' },
        { steps: [
          `Nel piatto: 3 tue, 3 sue, ${num(SMALL / BIG, 1)} dello small blind e 1 di ante. In tutto ${num(potAfterCall, 1)}.`,
          `Tre puntate da metà piatto, una per street: ${[1, 2, 4].map((times) => num((potAfterCall * times) / 2, 2)).join(' + ')} = ${num(threeBets, 2)}.`,
          `Te ne restavano ${30 - OPEN / BIG}: hai messo quasi tutto.`,
        ] },
        { p: `Per questo le mani che hanno bisogno di vincere tanto perdono valore. Prendi una coppia piccola che spera in un [[tris|set]]: arriva l’${pct(setChance)} delle volte. Se chiami 3 big blind, quando arriva devi vincerne in media altri ${num(setNeeds)}. Con 100 a testa ne restano 97, e può succedere. Con 30 ne restano 27: dovresti vincerne quasi due terzi ogni volta.` },
        { p: '**Con 12 o meno** un raise normale non funziona più. Fai raise a 3 dal bottone, il big blind va all-in:' },
        { steps: [
          `Nel piatto ci sono ${num(reshoved.pot / BIG, 1)} big blind, te ne servono altri ${reshoved.call / BIG}.`,
          `${reshoved.call / BIG} / ${num((reshoved.pot + reshoved.call) / BIG, 1)} = ${pct(reshoved.needed, 0)}.`,
        ] },
        { p: 'Con un prezzo così spesso devi chiamare anche se non ti piace, e se foldi hai buttato un quarto delle fiches. Allora conviene mettere tutto subito: così possono foldare gli altri. È il prossimo passo.' },
        { p: 'Tra 12 e 100 non c’è un confine netto. Il coach sopra i 12 usa le regole del cash, anche quando le fiches sono poche: prendi i suoi consigli preflop a 20 o 30 big blind come indicazioni.' },
      ],
      exercise: whatNow('tor-es-profondita', `Avete tutti 30 big blind. ${raiser(opened)} apre da UTG con un raise a ${num(OPEN)}, gli altri foldano. Sei al bottone con 4-4. Che cosa fai?`,
        opened, ['call', 'fold'],
        () => `Con 100 big blind sarebbe un call, sperando nel set. Qui te ne restano 27 e per andare in pari dovresti vincerne in media circa ${num(setNeeds)} ogni volta che arriva. È troppo.`),
    },
    {
      id: 'tor-push',
      title: 'Push/fold',
      body: [
        { p: 'Con 12 big blind o meno, se nessuno è entrato, la scelta è una sola: **all-in o fold**. Si chiama [[push/fold]]. Secondo PokerSkill è la linea più pulita sotto i 12 circa.' },
        { p: `Un all-in vince in due modi: foldano tutti, oppure ti chiamano e vinci allo showdown. Il primo vale più di quanto sembra: bui e ante sono ${num(round / BIG, 1)} big blind, e se ne hai ${SHORT} il tuo stack cresce del ${pct(round / START, 0)} senza vedere un flop.` },
        { p: `Conta quanti devono ancora parlare. In nove, tutti con **${SHORT} big blind**:` },
        { grids: PLACES.map(([name, behind]) => pushGrid(name, behind, SHORT)) },
        { p: 'Tutti con **5 big blind**:' },
        { grids: PLACES.map(([name, behind]) => pushGrid(name, behind, 5)) },
        { p: 'Da ricordare:' },
        { list: [
          `**Meno giocatori dietro, più mani.** Con ${SHORT} big blind si va dal ${pushShare(8, SHORT)} da UTG al ${pushShare(2, SHORT)} dal bottone.`,
          `**Meno fiches, più mani.** Da UTG si passa dal ${pushShare(8, SHORT)} con ${SHORT} al ${pushShare(8, 5)} con 5.`,
          `**Prima le coppie e gli assi.** Poi le carte alte e quelle vicine dello stesso seme. Se spingi da UTG con J-10 suited e il big blind chiama, hai ancora circa il ${whenCalled('Js Ts')} di equity, quasi come con A-7 suited (${whenCalled('As 7s')}).`,
        ] },
        { p: 'Dallo small blind esiste anche il semplice call. Il coach non lo segna come errore, ma non sa dirti quanto rende.' },
        { p: 'Le tabelle suppongono stack uguali e non guardano i premi. Quando dietro hai al massimo tre giocatori il coach rifà il conto anche in premi, e se i due non vanno d’accordo te lo dice.' },
      ],
      exercise: whatNow('tor-es-push', `In nove, ${SHORT} big blind a testa. Sei UTG con A-9 offsuit. Che cosa fai?`, table(6, 'As 9d'), ['raise', 'fold'],
        () => 'Con otto giocatori dietro gli assi offsuit partono da A-10. Dal bottone la stessa mano è un all-in: lì restano solo i bui.'),
    },
    {
      id: 'tor-chiamare',
      title: 'Chiamare un all-in',
      body: [
        { p: '**Per chiamare serve una mano più forte che per spingere.** Chi spinge può vincere anche perché foldano tutti; chi chiama deve vincere allo showdown.' },
        { p: `UTG va all-in con ${SHORT} big blind, foldano tutti e sei al big blind:` },
        { steps: [
          `Nel piatto: ${num(START - ANTE)} di UTG, ${num(SMALL)} dello small blind, ${num(BIG)} tue di buio e ${num(ANTE)} di ante. In tutto ${num(price.pot)}. Le ultime ${num(ANTE)} di UTG non contano: tu non puoi pareggiarle.`,
          `Devi aggiungere ${num(price.call)}: ${num(price.call)} / ${num(price.pot + price.call)} = ${pct(price.needed, 0)}.`,
        ] },
        { p: 'Il prezzo è lo stesso chiunque spinga. A cambiare sono le mani di chi spinge, e quindi le tue:' },
        { grids: [callGrid('BB contro UTG', 8, 'PokerSkill (29/12/2026) dà il 12,8%.'), callGrid('BB contro BTN', 2, 'Per questo caso non abbiamo una fonte con cui confrontarla.')] },
        { p: `Contro UTG chiami con il ${callShare(8)} delle mani, contro il bottone con il ${callShare(2)}.` },
        { p: `**Se dietro di te c’è ancora qualcuno, chiama con meno mani:** può svegliarsi con una mano forte. Il coach chiede un punto di equity in più per ogni giocatore che deve ancora parlare, fino a tre, quando ci sono ${SHORT} big blind; il doppio con 5. È una regola nostra, provata con una simulazione.` },
        { p: 'Le tabelle guardano solo le fiches. Il coach aggiunge i premi, e di solito chiede qualcosa di più: nei prossimi due passi vedi perché.' },
      ],
      exercise: whatNow('tor-es-chiamare', `In nove, ${SHORT} big blind a testa. ${raiser(firstPush)}, UTG, va all-in. Tocca subito a te con A-10 offsuit. Che cosa fai?`, firstPush, ['call', 'fold'],
        ({ numbers }) => `Da UTG, al posto di ${raiser(firstPush)}, avresti spinto anche tu. Ma chiamare è un’altra cosa: contro le sue mani hai circa il ${pct(numbers.equity, 0)}, te ne serve il ${pct(numbers.required!, 0)}, di cui ${num(extraForBehind(7, SHORT) * 100)} punti per i sette che devono ancora parlare.`),
    },
    {
      id: 'tor-bolla',
      title: 'La bolla',
      body: [
        { p: 'Siete rimasti in quattro e i premi sono tre. Il prossimo che esce non prende niente, gli altri sono tutti a premio. È la [[bolla]], e cambia il valore di ogni fiche.' },
        { view: see(example), positions: true, caption: `Stack uguali, ${SHORT} big blind a testa. ${raiser(example)}, allo small blind, va all-in. Sei al big blind con K-2 offsuit.` },
        { steps: [
          `In fiches: ${num(exampleCall.call)} / ${num(exampleCall.pot + exampleCall.call)} = ${pct(exampleAdvice.prize!.chips!, 0)}. Contro le mani di ${raiser(example)} hai il ${pct(exampleAdvice.numbers.equity, 0)}: sarebbe un call.`,
          `In premi, su 100: se foldi la tua parte vale ${num(foldWorth, 1)}, se vinci ${num(winWorth, 1)}, se perdi 0.`,
          `${num(foldWorth, 1)} / ${num(winWorth, 1)} = ${pct(foldWorth / winWorth, 0)}. Non ci arrivi: **fold**.`,
        ] },
        { p: 'Se vinci raddoppi le fiches ma non il premio. Se perdi, perdi tutto.' },
        { p: `Quanto pesa si misura con il [[bubble factor]]: quante volte quello che perdi supera quello che vinci. Qui, tra stack uguali, è ${num(evenFactor, 1)}. Nel cash game è sempre 1.` },
        { list: [
          `**Chi ha più fiches può premere.** Se uno ha il doppio degli altri tre, contro di loro il suo bubble factor è ${num(leaderFactor, 1)}. Il loro contro di lui è ${num(chasedFactor, 1)}: se perdono sono fuori.`,
          '**Se uno è quasi senza fiches, aspetta.** Può uscire lui al posto tuo, e allora sei a premio senza aver rischiato.',
          '**Spingere resta possibile, chiamare diventa difficile.** Chi spinge può vincere senza mostrare le carte.',
        ] },
        { p: 'Non vuol dire foldare sempre: con le mani buone si gioca, e chi aspetta troppo viene mangiato dai bui.' },
        { p: '**Attento ai bot.** Nel torneo di questa app solo il solido guarda i premi, e solo quando un call mette qualcuno all-in. Roccia, calling station e maniaco contano le fiches: ti chiameranno anche quando per loro è un errore. Con persone vere può andare diversamente.' },
      ],
      exercise: whatNow('tor-es-bolla', `Siete in quattro e i premi sono tre. Ada ha solo ${num(nearlyOut[1])} fiches e ha foldato. ${raiser(waiting)}, che ne ha più di tutti, va all-in. Sei al big blind con A-K offsuit. Che cosa fai?`, waiting, ['fold', 'call'],
        (advice) => `${both(advice)} E alla prossima mano il big blind tocca ad Ada: buio e ante le prendono tutte le ${num(nearlyOut[1])} fiches.`),
    },
    {
      id: 'tor-icm',
      title: 'L’ICM, passo per passo',
      body: [
        { p: 'Il conto che trasforma le fiches in premi si chiama [[ICM]]. L’idea: **arrivi primo con probabilità pari alla tua parte di fiches.** Poi si toglie il primo e si rifà lo stesso conto per il secondo posto, e così via.' },
        { p: `Siete in tre: tu ${num(mine)}, Ada ${num(ada)}, Bruno ${num(bruno)}. Premi ${PRIZES.join(', ')}.` },
        { steps: [
          `Primo: ${num(mine)} / ${num(chips)} = ${pct(share(mine))}.`,
          `Secondo, se vince Ada (${pct(share(ada), 0)} delle volte): ${num(mine)} / ${num(chips - ada)} = ${pct(share(mine, chips - ada))}.`,
          `Secondo, se vince Bruno (${pct(share(bruno), 0)}): ${num(mine)} / ${num(chips - bruno)} = ${pct(share(mine, chips - bruno))}.`,
          `Secondo, in tutto: ${pct(share(ada), 0)} × ${pct(share(mine, chips - ada))} + ${pct(share(bruno), 0)} × ${pct(share(mine, chips - bruno))} = ${pct(finishing[1])}.`,
          `Terzo: quello che resta, ${pct(finishing[2])}.`,
          `Premio atteso: ${finishing.map((chance, i) => `${pct(chance)} × ${PRIZES[i]}`).join(' + ')} = ${num(worth, 1)}.`,
        ] },
        { p: `Hai metà delle fiches, ma la tua parte dei premi è il ${num(worth, 1)}%, non il ${PRIZES[0]}%. Il motivo: anche chi ha poche fiches è già sicuro del terzo premio.` },
        { p: `Ora il caso della bolla, quattro stack uguali. Ognuno vale ${num(100 / four.length)}. Se vinci un all-in e raddoppi, non vali ${num(200 / four.length)} ma ${num(doubled, 1)}. Se perdi, zero. Per andare in pari serve ${num(100 / four.length)} / ${num(doubled, 1)} = ${pct(100 / four.length / doubled, 0)} di equity, invece del 50%.` },
        { p: 'Il limite sta nelle ipotesi:' },
        { list: [
          '**suppone che siate tutti ugualmente bravi.** A chi gioca meglio degli altri dà troppo poco, a chi gioca peggio dà troppo;',
          '**non guarda chi sta per pagare i bui.** Chi li paga alla mano dopo sta peggio di quanto dice il conto;',
          '**da tre giocatori in su le probabilità dei singoli posti sono imprecise.** Il premio atteso invece è una buona approssimazione.',
        ] },
        { p: 'Al tavolo nessuno fa questi conti. Ti serve il risultato: **lontano dai premi pensa alle fiches, vicino ai premi chiedi di più per chiamare, e in due torna a contare solo le fiches.**' },
      ],
      exercise: rounded('tor-es-icm', `Siete in tre con stack uguali, premi ${PRIZES.join(', ')}. La tua parte vale ${num(threeNow, 1)}. Se vinci un all-in e raddoppi vale ${num(threeWon, 1)}, se perdi sei terzo e vale ${num(threeLost)}. Senza contare bui e ante, che equity ti serve per andare in pari?`, threeNeeds,
        `Rischi ${num(threeNow, 1)} − ${num(threeLost)} = ${num(threeNow - threeLost, 1)} per arrivare a ${num(threeWon, 1)} − ${num(threeLost)} = ${num(threeWon - threeLost, 1)}: ${num(threeNow - threeLost, 1)} / ${num(threeWon - threeLost, 1)} = ${pct(threeNeeds)}. Meno che sulla bolla, perché un premio ce l’hai già.`),
    },
    {
      id: 'tor-eliminazioni',
      title: 'Chi esce, e i bui che girano',
      body: [
        { p: 'Quando finisci le fiches prendi il posto che resta: se eravate in cinque, sei quinto. Se escono in due nella stessa mano, **arriva più in alto chi aveva più fiches all’inizio della mano**, dopo aver messo l’ante. È la regola 22 della TDA. Se ne avevano uguali, qui si dividono posto e premi: è una scelta nostra.' },
        { p: 'Con i posti che si svuotano serve una regola per i bui: il big blind avanza sempre al giocatore dopo, e nessuno lo salta o lo paga due volte di fila. Il resto si adatta. Si chiama [[bottone morto]]:' },
        { list: [
          '**è uscito chi aveva il big blind:** nella mano dopo lo small blind sarebbe toccato a lui, quindi non lo paga nessuno;',
          '**è uscito chi aveva lo small blind:** il bottone finisce sul suo posto, che è vuoto. Dal flop in poi parla per ultimo chi siede subito prima;',
          '**in due:** chi non ha il big blind ha il bottone e lo small blind. Parla per primo preflop e per ultimo dal flop, come in ogni [[heads-up]].',
        ] },
        { p: `In due siete tutti e due a premio: il secondo prende ${PRIZES[1]} di sicuro, e vi giocate gli altri ${PRIZES[0] - PRIZES[1]}. **Il bubble factor torna a 1**, quindi contano solo le fiches.` },
        { p: `E si gioca larghissimo: con ${SHORT} big blind a testa chi è allo small blind va all-in con il ${pushShare(1, SHORT)} delle mani. Aspettare un asso vuol dire pagare almeno un buio a ogni mano. Sopra i 12 big blind, invece, per il gioco in due non abbiamo una tabella affidabile, e il coach lo dice.` },
      ],
      exercise: choice('tor-es-eliminazioni', `Siete in quattro, i premi sono tre. Nella stessa mano escono Ada, che dopo l’ante aveva ${num(OUT.ada)} fiches, e Bruno, che ne aveva ${num(OUT.bruno)}. Chi prende il terzo premio?`,
        ['Lo dividono a metà', 'Bruno', 'Ada'], prizeOf(adaPlace) === PRIZES[2] && prizeOf(brunoPlace) === 0 ? 2 : prizeOf(adaPlace) === prizeOf(brunoPlace) ? 0 : 1,
        'Ada aveva più fiches, quindi è terza. Bruno è quarto e resta senza premio. Si divide solo se ne avevano uguali.'),
    },
    {
      id: 'tor-cash',
      title: 'Torneo e cash a confronto',
      body: [
        { p: 'Regole della mano e punti sono gli stessi. Il resto cambia:' },
        { list: [
          '**Fiches.** Nel cash valgono denaro, una per una. Nel torneo no, e vicino ai premi quelle che perdi pesano più di quelle che vinci.',
          '**Bui.** Nel cash sono fermi, nel torneo salgono: aspettare costa sempre di più.',
          '**Stack.** Nel cash puoi ricomprare fiches tra una mano e l’altra. Nel torneo giochi con quello che hai, e spesso è poco.',
          '**Uscire.** Dal cash ti alzi quando vuoi, con le tue fiches. Da un torneo no: se te ne vai non incassi niente.',
          '**Costo.** Nel cash è il rake di ogni piatto. Nel torneo lo paghi tutto all’inizio, con l’iscrizione.',
          '**Showdown.** Nei tornei, se qualcuno è all-in e non ci sono altre puntate, si scoprono subito le carte.',
        ] },
        { p: 'Anche la testa lavora in modo diverso. In un torneo la cosa più probabile è uscire senza niente, spesso dopo ore.' },
        { steps: [
          `Qui i premiati sono ${PRIZES.length} su ${SEATS}: se siete tutti ugualmente bravi, ${SEATS - PRIZES.length} volte su ${SEATS} torni a mani vuote, il ${pct(noPrize, 0)}.`,
          `Con ${FEE.entry} € di iscrizione, di cui ${FEE.house} alla sala, in media, sempre se siete ugualmente bravi, ognuno perde ${FEE.house} € a torneo.`,
        ] },
        { p: 'Quello che hai letto in “Testa e soldi” vale tutto: l’iscrizione è già spesa quando ti siedi, e un torneo andato male non si recupera iscrivendosi subito al prossimo.' },
      ],
      exercise: choice('tor-es-cash', 'Hai pagato 100 € di iscrizione e ricevuto 10.000 fiches. Dopo un’ora ne hai 20.000 e vorresti andare via. Quanto incassi?',
        ['Niente: conta solo il piazzamento', '200 €', '100 €, l’iscrizione'], 0, 'Nel torneo le fiches non si cambiano in denaro. Nel cash game, con lo stack raddoppiato, ti saresti potuto alzare.'),
    },
  ],
  quiz: [
    amount('tor-q-montepremi', `Siete in ${SEATS}. L’iscrizione costa ${SMALL_FEE.entry} €, di cui ${SMALL_FEE.house} alla sala. Quanti euro vanno in tutto nei premi?`, (SMALL_FEE.entry - SMALL_FEE.house) * SEATS, '€', `${SMALL_FEE.entry} − ${SMALL_FEE.house} = ${SMALL_FEE.entry - SMALL_FEE.house}, per ${SEATS} giocatori.`),
    rounded('tor-q-a-vuoto', `Siete in ${SEATS}, tutti ugualmente bravi, e sono pagati i primi tre. Quante volte su cento torni a casa senza premio?`, noPrize, `${SEATS - PRIZES.length} posti su ${SEATS} non prendono niente: ${pct(noPrize)}.`),
    amount('tor-q-quanti-bb', `Hai ${num(18_000)} fiches e i bui sono ${blinds(10)}. Quanti big blind hai?`, 18_000 / LEVELS[9].bigBlind, 'big blind', `${num(18_000)} / ${num(LEVELS[9].bigBlind)} = ${18_000 / LEVELS[9].bigBlind}. Sei in zona push/fold.`),
    choice('tor-q-bui', 'Perché in un torneo non puoi aspettare A-A e K-K?', ['Perché il dealer ti elimina se foldi troppo', 'Perché i bui salgono e le stesse fiches valgono sempre meno big blind', 'Perché A-A nei tornei vince meno spesso'], 1, 'Ogni giro costa bui e ante, e a ogni livello costano di più. Le carte invece non cambiano.'),
    amount('tor-q-giro', `Siete in nove, bui ${blinds(LEVEL)} e ante ${num(ANTE)} pagato dal big blind. Se foldi sempre, quante fiches perdi in un giro completo di nove mani?`, round, 'fiches', `${num(SMALL)} di small blind, ${num(BIG)} di big blind e ${num(ANTE)} di ante. Con ${num(START)} fiches duri quattro giri.`),
    choice('tor-q-ante', `Il big blind, ${num(BIG)}, ha pagato anche l’ante di ${num(ANTE)}. Nessuno ha rilanciato. Quanto costa il call dal bottone?`, [num(BIG), num(BIG + ANTE), num(ANTE / 2 + BIG)], [BIG, BIG + ANTE].indexOf(see(table(0, '', folds(6))).legal!.callAmount), 'L’ante va nel piatto ma non è una puntata. Da pareggiare c’è solo il big blind.'),
    whatNow('tor-q-a9-btn', `In nove, ${SHORT} big blind a testa. Hanno foldato tutti e sei al bottone con A-9 offsuit. Che cosa fai?`, table(0, 'As 9d', folds(6)), ['fold', 'raise'], () => 'Dietro ci sono solo i bui. Da UTG la stessa mano era un fold.'),
    whatNow('tor-q-k8-co', `In nove, ${SHORT} big blind a testa. Hanno foldato tutti e sei al cutoff con K-8 offsuit. Che cosa fai?`, table(1, 'Ks 8d', folds(5)), ['raise', 'fold'], () => 'Con tre giocatori dietro i re offsuit partono da K-9. Un posto più avanti, dal bottone, nella tabella c’è anche K-8.'),
    whatNow('tor-q-qj-utg', `In nove, ${SHORT} big blind a testa. Sei UTG con Q-J suited. Che cosa fai?`, table(6, 'Qs Js'), ['fold', 'raise'], () => `È nella tabella di UTG, che spinge il ${pushShare(8, SHORT)} delle mani. E se il big blind ti chiama hai ancora circa il ${whenCalled('Qs Js')} di equity.`),
    whatNow('tor-q-kj-bb', `In nove, ${SHORT} big blind a testa. ${raiser(fromUtg('Ks Jd'))}, UTG, va all-in e foldano tutti fino a te, al big blind con K-J offsuit. Che cosa fai?`, fromUtg('Ks Jd'), ['fold', 'call'], (advice) => `${both(advice)} Le mani di UTG sono poche e buone.`),
    whatNow('tor-q-kt-bb', `In nove, ${SHORT} big blind a testa. Il bottone va all-in, lo small blind folda e sei al big blind con K-10 offsuit. Che cosa fai?`, fromButton('Ks Td'), ['fold', 'call'], (advice) => `${both(advice)} Il bottone spinge il ${pushShare(2, SHORT)} delle mani, molte più deboli della tua.`),
    {
      ...rounded('tor-q-prezzo', 'Sei al big blind e il bottone è andato all-in. Contando solo le fiches, che equity ti serve per chiamare?', price.needed, `Le tue ${num(price.call)} diviso il piatto finale: ${num(price.call)} / ${num(price.pot + price.call)} = ${pct(price.needed)}. Delle fiches del bottone contano solo le ${num(START - ANTE)} che puoi pareggiare.`),
      scene: { view: see(fromButton('7c 2d')) },
    },
    choice('tor-q-spingere', 'Perché con la stessa mano puoi spingere ma non chiamare un all-in?', ['Perché il call costa di più', 'Perché chiamare è vietato con meno di 10 big blind', 'Perché chi spinge vince anche quando foldano tutti'], 2, 'Chi chiama ha un modo solo per vincere, lo showdown, e davanti ha un avversario che ha scelto una mano buona.'),
    whatNow('tor-q-bolla-a2', `Bolla: siete in quattro, i premi sono tre, ${SHORT} big blind a testa. ${raiser(example)}, allo small blind, va all-in e sei al big blind con A-2 offsuit. Che cosa fai?`, bubble('As 2d'), ['call', 'fold'], (advice) => `${both(advice)} Contando solo le fiches sarebbe un call.`),
    whatNow('tor-q-bolla-88', `Bolla: siete in quattro, i premi sono tre, ${SHORT} big blind a testa. ${raiser(example)}, allo small blind, va all-in e sei al big blind con 8-8. Che cosa fai?`, bubble('8s 8d'), ['call', 'fold'], (advice) => `${both(advice)} Anche sulla bolla le mani buone si giocano.`),
    choice('tor-q-capo', 'Sulla bolla uno ha il doppio delle fiches degli altri tre, che sono pari. Chi rischia di più quando si scontra con lui?', ['Lui: ha più fiches da perdere', 'Gli altri: se perdono sono fuori senza premio', 'Nessuno: il rischio è uguale'], chasedFactor > leaderFactor ? 1 : 0, `Il bubble factor degli altri contro di lui è ${num(chasedFactor, 1)}, il suo contro di loro ${num(leaderFactor, 1)}. Se perde resta in gioco con metà delle fiches.`),
    choice('tor-q-limiti', 'Che cosa non considera l’ICM?', ['Chi sta per pagare i bui', 'I premi', 'Le fiches degli altri'], 0, 'Usa solo stack e premi, e suppone che siate tutti ugualmente bravi. Chi sta per pagare i bui sta un po’ peggio di quanto dice.'),
    choice('tor-q-bb-uscito', 'Siete in cinque, in quest’ordine: tu, Ada, Bruno, Carla, Dino. Bruno ha pagato il big blind ed è stato eliminato. Chi paga i bui nella mano dopo?', afterBig, option(afterBig, blindsText(bigBlindOut)), 'Il big blind passa a Carla. Lo small blind sarebbe toccato a Bruno, che non c’è più: per questa mano non lo paga nessuno.'),
    choice('tor-q-sb-uscito', 'Siete in cinque, in quest’ordine: tu, Ada, Bruno, Carla, Dino. Ada aveva lo small blind, Bruno il big blind. Ada è stata eliminata. Chi paga i bui nella mano dopo?', afterSmall, option(afterSmall, blindsText(smallBlindOut)), 'Il big blind avanza sempre di un giocatore, da Bruno a Carla. Bruno, che l’ha appena pagato, paga lo small blind.'),
    choice('tor-q-in-due', 'Restate in due, tu e Ada, e nell’ultima mano il big blind era di Ada. Nella prossima chi ha il bottone?', ['Tu', 'Ada', 'Nessuno: in due non c’è'], lastTwo.button === 'Ada' ? 1 : 0, 'Il big blind ora tocca a te, e in due il bottone è dell’altro, che paga lo small blind e parla per primo preflop.'),
  ],
}
