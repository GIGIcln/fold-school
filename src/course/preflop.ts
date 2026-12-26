import { parseCards } from '../engine/cards.ts'
import type { HandState } from '../engine/hand.ts'
import { createRng } from '../engine/rng.ts'
import { viewFor } from '../engine/view.ts'
import { allCombos, equity, type Combo } from '../math/equity.ts'
import { callTerms, hitProbability, impliedOddsNeeded, requiredEquity } from '../math/odds.ts'
import { BB_VS_BUTTON, GRID, handName, openRange, parseRange, percentOf } from '../strategy/ranges.ts'
import { BLINDS } from '../table/session.ts'
import type { Exercise, GridView, Lesson } from './exercises.ts'
import { num, pct } from './numbers.ts'
import { play, setup } from './stage.ts'

const NAMES = ['Tu', 'Ada', 'Bruno', 'Carla', 'Dino', 'Elsa']
const BIG = BLINDS.bigBlind

// Il tavolo: sei posti, 200 fiches a testa. `behind` è quanti parlano ancora dopo di me, bui compresi.
const table = (button: number, hole: string, script = ''): HandState =>
  play(setup({ stacks: new Array(6).fill(200), button, blinds: [BLINDS.smallBlind, BIG], names: NAMES, holes: [hole] }), script)
const see = (state: HandState) => viewFor(state, 0)
/** Tutti foldano fino a me, con `behind` giocatori ancora da parlare. */
const firstIn = (behind: number, hole: string) => table((behind + 4) % 6, hole, 'f '.repeat(5 - behind))
const POSITIONS: [string, number][] = [['UTG', 5], ['HJ', 4], ['CO', 3], ['BTN', 2], ['SB', 1]]
const PLACE: Record<number, string> = { 5: 'sei UTG', 4: 'sei HJ', 3: 'sei al cutoff (CO)', 2: 'sei al bottone (BTN)', 1: 'sei allo small blind (SB)' }

// Le tabelle: la posizione conta solo per quanti sono dietro
const opening = (behind: number, seats = 6) => openRange((seats + 2 - behind) % seats, 0, seats)!
const inside = (text: string, hand: string) => parseRange(text).some((combo) => handName(combo) === hand)
const share = (text: string) => `${num(percentOf(parseRange(text)), 1)}%`
const size = (text: string) => parseRange(text).length
const BASE = '**[[baseline|Baseline]] semplificata**, scritta da noi per 100 big blind, con percentuali vicine a quelle di PokerSkill (22/12/2026).'
const grid = (label: string, behind: number, seats = 6): GridView => {
  const { text } = opening(behind, seats)
  return { label, range: text, caption: `${num(size(text))} combinazioni, il ${share(text)} delle mani. ${BASE}` }
}
/** L'asso offsuit più basso con cui si apre. */
const lowestAce = (behind: number) => {
  const low = GRID.flat().filter((hand) => hand.startsWith('A') && hand.endsWith('o') && inside(opening(behind).text, hand)).at(-1)![1]
  return `A-${low === 'T' ? '10' : low}`
}
const lowestPair = (behind: number) => {
  const pair = GRID.map((row, i) => row[i]).filter((hand) => inside(opening(behind).text, hand)).at(-1)![0]
  return `${pair}-${pair}`
}

// Quanto spesso qualcuno dietro ha una mano fortissima
const STRONG = 'QQ+, AKs, AKo'
const strong = size(STRONG) / size(GRID.flat().join(', '))
const someone = (players: number) => 1 - (1 - strong) ** players

// Importi
const OPEN = 3 * BIG
const overLimpers = (limpers: number) => OPEN + limpers * BIG
const raised = 5
const IN_POSITION = 3
const OUT_OF_POSITION = 4

// Contro un raise
const versus = (hole: string, behind: number) =>
  equity({ hero: parseCards(hole) as Combo, opponents: [opening(behind).range], board: [] }, { rng: createRng(`contro/${behind}`), samples: 20_000 }).equity
const againstUtg = versus('As Jd', 5)
const againstButton = versus('As Jd', 2)
const queenJack = versus('Qc Jd', 5)
const setChance = hitProbability(2, 50, 3)

const holding = (names: string, seen: string) => {
  const free = new Set(allCombos(parseCards(seen)).map(String))
  return parseRange(names).filter((combo) => free.has(String(combo))).length
}

// Prezzo dal big blind: il bottone è l'ultimo posto prima di me che non sia lo small blind
const fromButton = (to: number, hole = '9c 8c') => {
  const state = table(4, hole, `f f f r${to} f`)
  const view = see(state)
  const { pot, call } = callTerms(view.seats, 0, view.legal!.callAmount)
  return { state, pot, call, needed: requiredEquity(pot, call) }
}
const steal = fromButton(raised)
const bigger = fromButton(8)
const dear = fromButton(6, 'Kd 9s')
const cheap = fromButton(4, 'Jc 7c')
const shortStack = 15
const setNeeds = impliedOddsNeeded(setChance, raised + BLINDS.smallBlind + BIG, raised)

const whole = (value: number) => Math.round(value * 100)
const amount = (id: string, prompt: string, answer: number, unit: string, why: string, scene?: Exercise['scene']): Exercise =>
  ({ id, kind: 'number', prompt, answer, unit, why, scene })
const price = (id: string, prompt: string, { state, pot, call, needed }: typeof steal): Exercise => ({
  id, kind: 'number', prompt: `${prompt} Che equity ti serve almeno, solo per il prezzo? Ignora il rake. Arrotonda al punto intero: uno scarto di 1 va bene.`,
  answer: whole(needed), unit: '%', tolerance: 1, scene: { view: see(state) },
  why: `Il piatto è ${pot} e devi aggiungere ${call}: ${call} / ${pot + call} = ${pct(needed)}.`,
})
/** Nessuno è entrato: raise o fold? Risponde la tabella. */
const openOrFold = (id: string, hand: string, hole: string, behind: number, why: string): Exercise => ({
  id, kind: 'choice', prompt: `Tutti prima di te hanno foldato e ${PLACE[behind]}. Che cosa fai, secondo la tabella?`,
  scene: { view: see(firstIn(behind, hole)) }, options: ['Fold', `Call ${behind === 1 ? BIG - BLINDS.smallBlind : BIG}`, `Raise a ${OPEN}`],
  answer: inside(opening(behind).text, hand) ? 2 : 0, why,
})

const kjFrom = POSITIONS.slice(0, 4).filter(([, behind]) => inside(opening(behind).text, 'KJo')).map(([name]) => name)
const kjOptions = [['UTG', 'HJ', 'CO', 'BTN'], ['BTN'], ['HJ', 'CO', 'BTN']]
const limped = table(1, 'As Jd', 'c f')
const freeFlop = table(4, '7c 2d', 'c f c f f')
const mostHands = table(3, '8h 3c')

export const PREFLOP: Lesson = {
  id: 'preflop',
  title: 'Preflop',
  summary: 'Quali mani giocare, da quale posto e quanto rilanciare.',
  steps: [
    {
      id: 'pref-griglia',
      title: 'Leggere una tabella',
      body: [
        { p: 'La prima decisione è sempre la stessa: giocare o no? Si ripete a ogni mano, quindi conviene prepararla prima. Per farlo si usano le tabelle di [[range]].' },
        { p: `Se dei semi guardi solo se sono uguali o diversi, le mani possibili sono ${GRID.flat().length}. La griglia le mostra tutte. La T sta per 10.` },
        { list: ['**Sulla diagonale** ci sono le coppie.', '**Sopra** ci sono le mani suited, con la “s”.', '**Sotto** ci sono le offsuit, con la “o”.'] },
        { grids: [grid('UTG in sei', 5)] },
        { p: 'Le caselle piene sono le mani da giocare. Lo stesso range si può scrivere in breve:' },
        { list: [
          '**77+** vuol dire 7-7 e tutte le coppie più alte.',
          '**ATs+** vuol dire A-10 suited e gli assi suited con una carta più alta del 10: AJs, AQs e AKs.',
          '**A5s-A2s** vuol dire tutte le mani tra le due: A5s, A4s, A3s e A2s.',
        ] },
        { p: 'Le caselle sono grandi uguali ma non pesano uguale: una coppia vale 6 combinazioni, una suited 4, una offsuit 12. AKo arriva il triplo delle volte di AKs.' },
      ],
      exercise: amount('pref-es-griglia', `Quante combinazioni ci sono in “${STRONG}”?`, size(STRONG), 'combinazioni',
        'Q-Q, K-K e A-A sono 3 × 6 = 18. AKs ne aggiunge 4 e AKo 12.', { grids: [{ label: '', range: STRONG, caption: '' }] }),
    },
    {
      id: 'pref-posizione',
      title: 'Perché il posto conta',
      body: [
        { p: 'La stessa mano può essere buona al bottone e perdente da UTG. I motivi sono due.' },
        { p: '**Quanti devono ancora parlare.** Più giocatori hai dietro, più è facile che uno abbia una mano fortissima. Prendiamo Q-Q, K-K, A-A e A-K:' },
        { steps: [
          `Un giocatore ne ha una il ${pct(strong)} delle volte: ${size(STRONG)} combinazioni su ${num(size(GRID.flat().join(', ')))}.`,
          `Con 8 giocatori dietro, almeno uno ce l’ha circa il ${pct(someone(8), 0)} delle volte.`,
          `Con 2 giocatori dietro, circa il ${pct(someone(2), 0)}.`,
        ] },
        { p: '**Chi parla dopo.** Dal flop in poi il bottone parla sempre per ultimo, e prima di lui il cutoff. Chi decide dopo ha già visto se gli altri hanno puntato o fatto check, quindi sbaglia meno.' },
        { p: 'Per questo da UTG si giocano poche mani e dal bottone molte. Lo small blind è un caso a parte: ha dietro un solo giocatore, ma dal flop in poi parla per primo.' },
      ],
      exercise: {
        id: 'pref-es-posizione', kind: 'order', prompt: 'Siete in sei. Metti i posti in ordine, da quello che gioca meno mani a quello che ne gioca di più.',
        items: POSITIONS.slice(0, 4).sort(([, a], [, b]) => opening(a).range.length - opening(b).range.length).map(([name]) => name),
        why: 'Più ti avvicini al bottone, meno giocatori hai dietro e più spesso parlerai dopo gli altri.',
      },
    },
    {
      id: 'pref-tabelle',
      title: 'Con che mani aprire',
      body: [
        { p: '[[aprire|Aprire]] vuol dire entrare per primo con un raise, quando tutti quelli prima di te hanno foldato. Scegli il posto:' },
        { grids: [...POSITIONS.map(([name, behind]) => grid(name, behind)), grid('UTG in sette', 6, 7), grid('UTG in nove', 8, 9)] },
        { p: 'Non serve impararle a memoria in un giorno. Comincia da qui, per un tavolo da sei:' },
        { list: [
          `**Coppie:** da ${lowestPair(5)} in su da UTG, da ${lowestPair(4)} da HJ, tutte dal cutoff in poi.`,
          '**Assi suited:** tutti, da ogni posto.',
          `**Assi offsuit:** da ${lowestAce(5)} in su da UTG, da ${lowestAce(4)} da HJ, da ${lowestAce(3)} dal cutoff, da ${lowestAce(2)} dal bottone.`,
        ] },
        { p: `Se siete in un altro numero, conta quanti giocatori hai dietro e non il nome del posto. In nove, UTG ne ha 8 e apre solo il ${share(opening(8, 9).text)} delle mani: usa la stessa tabella anche con 7 dietro. Con 6 usa “UTG in sette”. Il [[LJ]] ne ha 5, come UTG in sei: stessa tabella.` },
      ],
      exercise: {
        id: 'pref-es-tabelle', kind: 'choice', prompt: 'Siete in sei e hai K-J offsuit. Da quali di questi posti apri, secondo le tabelle?',
        options: ['Da UTG, HJ, CO e BTN', 'Solo dal BTN', 'Da HJ, CO e BTN'], answer: kjOptions.findIndex((places) => String(places) === String(kjFrom)),
        why: 'Da UTG hai dietro cinque giocatori e chi ti risponde ha spesso A-K, A-J o K-Q, che la [[dominata|dominano]]: con lo stesso re o lo stesso jack ti battono di kicker. Con meno giocatori dietro succede più di rado.',
      },
    },
    {
      id: 'pref-limp',
      title: 'Entra rilanciando',
      body: [
        { p: `Se nessuno è entrato puoi foldare, fare raise oppure fare [[limp]]: chiamare solo il big blind, ${BIG} fiches al nostro tavolo. **Di solito scegli tra raise e fold.**` },
        { list: [
          'Con un raise puoi vincere subito, se foldano tutti. Con un limp mai.',
          'Di solito un raise lascia in gioco meno avversari. Un limp fa vedere il flop gratis al big blind, con qualsiasi mano.',
          'Con le mani migliori vuoi un piatto più grande, e il raise comincia a costruirlo.',
        ] },
        { p: 'La regola pratica: **se la mano non vale un raise, foldala.**' },
        { p: 'Esistono strategie che usano il limp, soprattutto dallo small blind o quando altri lo hanno già fatto. Sono più difficili da giocare: per ora lasciale stare.' },
        { p: 'Se sei al big blind e nessuno ha rilanciato, invece, non c’è niente da decidere con una mano debole: fai check e vedi il flop gratis.' },
      ],
      exercise: openOrFold('pref-es-limp', 'QJs', 'Qh Jh', 3, 'Q-J suited è nella tabella del cutoff, quindi vale un raise. Il call sarebbe un limp: non puoi vincere subito e inviti altri a entrare.'),
    },
    {
      id: 'pref-quanto',
      title: 'Quanto rilanciare',
      body: [
        { p: `Per aprire bastano 2,5 o 3 big blind: 5 o ${OPEN} fiches al nostro tavolo. Se qualcuno ha già fatto limp, aggiungi un big blind per ognuno.` },
        { steps: [`Raise di partenza: 3 × ${BIG} = ${OPEN}.`, `Due limp prima di te: 2 × ${BIG} = ${2 * BIG}.`, `Raise a ${OPEN} + ${2 * BIG} = ${overLimpers(2)}.`] },
        { p: 'E con quali mani? Con un limp davanti parti dalla tabella del tuo posto e togli le più deboli: c’è un avversario in più, che di solito chiamerà.' },
        { p: '**Usa lo stesso importo con tutte le mani.** Se rilanci di più solo con A-A e K-K, chi ti osserva lo capisce presto.' },
        { p: 'Il numero esatto cambia da una guida all’altra: per aprire vanno da 2 a 4 big blind, e qualcuna arriva a 5 dove chiamano in molti. Se al tuo tavolo aprono tutti più alto, adeguati, ma gioca qualche mano in meno: più rischi per aprire, meno rendono le mani deboli.' },
      ],
      exercise: amount('pref-es-quanto', 'Dino ha fatto limp ed Elsa ha foldato. Vuoi rilanciare con la regola “3 big blind, più uno per ogni limp”. A quanto?', overLimpers(1), 'fiches',
        `3 × ${BIG} = ${OPEN}, più ${BIG} per il limp di Dino.`, { view: see(limped) }),
    },
    {
      id: 'pref-risposta',
      title: 'Se qualcuno ha già rilanciato',
      body: [
        { p: 'Le tabelle viste finora valgono solo se nessuno è entrato. Se davanti a te c’è un raise, chi l’ha fatto ha scelto una mano buona: per continuare te ne serve una più forte di quelle con cui apriresti.' },
        { p: `Quanto più forte, dipende da dove arriva il raise. Con A-J offsuit la tua equity è circa del ${pct(againstButton, 0)} contro le mani con cui si apre dal bottone, ma del ${pct(againstUtg, 0)} contro quelle di UTG. Da UTG A-K e A-Q pesano di più, e contro quelle A-J è [[dominata]].` },
        { p: 'Una regola pratica: **se dal posto di chi ha rilanciato non avresti aperto quella mano, foldala.** Non basta stare in quella tabella: anche le mani più deboli al suo interno sono spesso un fold. Le eccezioni sono due: le coppie piccole, qui sotto, e il big blind contro il bottone, che paga meno.' },
        { p: 'Un’idea della differenza: nelle tabelle di PokerSkill il bottone apre il 42,4% delle mani se nessuno è entrato, ma contro un raise dal cutoff ne gioca in tutto il 19,5%.' },
        { list: [
          '**Fold** è la risposta più frequente.',
          '**Call** va bene con mani buone ma non fortissime, come le coppie medie, A-J suited e K-Q suited, meglio se parlerai dopo chi ha rilanciato.',
          '**Un altro raise** con le mani migliori: è il prossimo passo.',
        ] },
        { p: `Con una coppia piccola speri quasi solo in un [[tris|set]]: la tua coppia più una terza carta uguale sul board. Al flop arriva l’${pct(setChance)} delle volte, circa una su ${num(1 / setChance, 1)}: chiama solo se il raise è piccolo e tutti e due avete ancora molte fiches da giocare.` },
      ],
      exercise: {
        id: 'pref-es-risposta', kind: 'choice', prompt: 'Carla apre da UTG con un raise a 5. Tu sei al bottone con K-J offsuit. Che cosa fai, secondo la regola pratica?',
        scene: { view: see(table(0, 'Kc Jd', 'r5 f f')) }, options: ['Call', 'Fold', 'Raise'],
        answer: inside(opening(5).text, 'KJo') ? 0 : 1,
        why: 'Da UTG K-J offsuit non si apre. Se nessuno fosse entrato, dal bottone l’avresti giocata: a cambiare è il range che hai davanti.',
      },
    },
    {
      id: 'pref-3bet',
      title: 'La 3-bet',
      body: [
        { p: 'Rilanciare un raise si chiama [[3-bet]]: il big blind conta come prima puntata, il raise è la seconda, il tuo è la terza.' },
        { list: [
          `**Per [[valore]]**, con le mani più forti: Q-Q, K-K, A-A e A-K, ${size(STRONG)} combinazioni. Vuoi che ti chiamino mani peggiori, come J-J o A-Q. Se chi ha aperto è vicino al bottone il suo range è più largo, e anche altre mani diventano di valore: dallo small blind contro il bottone, pure 10-10, J-J e A-Q suited.`,
          `**In [[bluff]]**, con poche mani scelte come A5s-A2s, meglio contro chi apre dal cutoff o dal bottone. L’asso fa da blocker: A-A scende da ${size('AA')} a ${holding('AA', 'As')} combinazioni e A-K da ${size('AKs, AKo')} a ${holding('AKs, AKo', 'As')}. E se ti chiamano, puoi ancora fare colore o scala.`,
        ] },
        { p: 'All’inizio puoi fare a meno dei bluff: contro chi chiama troppo non funzionano.' },
        { p: 'Quanto? Una misura comune:' },
        { list: [
          `**${IN_POSITION} volte il raise** se dal flop parlerai dopo chi ha rilanciato.`,
          `**${OUT_OF_POSITION} volte** se parlerai prima, per esempio dai bui: far pagare di più compensa in parte lo svantaggio.`,
        ] },
        { p: 'Se la 3-bet la subisci tu, torna alla domanda di prima: contro quali mani stai giocando? Quasi sempre sono molto forti, e foldare gran parte di quelle con cui avevi aperto è normale.' },
      ],
      exercise: amount('pref-es-3bet', `Sei al bottone con Q-Q. Elsa, al cutoff, apre a ${OPEN}. Usa la misura appena vista: a quanto fai la 3-bet?`, IN_POSITION * OPEN, 'fiches',
        `Dal flop parlerai dopo Elsa, quindi ${IN_POSITION} × ${OPEN} = ${IN_POSITION * OPEN}.`, { view: see(table(0, 'Qs Qd', `f f r${OPEN}`)) }),
    },
    {
      id: 'pref-bui',
      title: 'Difendere i bui',
      body: [
        { p: 'I bui pagano prima di vedere le carte e dal flop in poi parlano prima di tutti gli altri. Da questi posti anche chi gioca bene di solito perde fiches: l’obiettivo è perderne meno che foldando sempre.' },
        { p: 'Il big blind però ha uno sconto. Il bottone apre e lo small blind folda:' },
        { view: see(steal.state), positions: true, caption: `Dino apre dal bottone a ${raised}, Elsa folda lo small blind. Tocca a te, al big blind.` },
        { steps: [
          `Nel piatto: ${raised} del bottone, ${BLINDS.smallBlind} dello small blind e ${BIG} tue. In tutto ${steal.pot}.`,
          `Ti basta aggiungere ${steal.call}. Senza contare il rake: ${steal.call} / ${steal.pot + steal.call} = ${pct(steal.needed, 0)}.`,
        ] },
        { p: `Il bottone apre con molte mani deboli e tu paghi poco, quindi resti in gioco con circa metà delle mani:` },
        { grids: [{ label: 'BB contro BTN', range: BB_VS_BUTTON, caption: `${num(size(BB_VS_BUTTON))} combinazioni, il ${share(BB_VS_BUTTON)} delle mani, tra call e 3-bet. ${BASE}` }] },
        { p: `**Il ${pct(steal.needed, 0)} è solo il punto di partenza.** Si punterà ancora e parlerai per primo, quindi a volte dovrai foldare una mano che avrebbe vinto. Superarlo di poco non basta.` },
        { list: [
          `**Raise più grande, meno mani:** contro un raise a 8 il prezzo sale al ${pct(bigger.needed, 0)}.`,
          '**Raise da UTG, HJ o CO, meno mani:** il range di chi apre è più forte. Le fonti che abbiamo trovato non concordano su quante, perciò non c’è una tabella. Per ora usa la regola pratica vista contro un raise: è una scelta prudente.',
          '**Dallo small blind** lo sconto è minore, e dietro c’è ancora il big blind. Scegli quasi sempre tra 3-bet e fold: contro il bottone, 3-bet con 10-10 o meglio, A-Q suited e A-K.',
        ] },
      ],
      exercise: price('pref-es-bui', 'Sei al big blind. Il bottone apre a 6 e lo small blind folda.', dear),
    },
    {
      id: 'pref-limiti',
      title: 'Quando la tabella non basta',
      body: [
        { p: 'Queste tabelle sono una [[baseline]]: un buon punto di partenza, non la risposta giusta per ogni tavolo. Suppongono 100 big blind a testa, raise tra 2,5 e 3 big blind e avversari che giocano in modo ragionevole.' },
        { list: [
          '**Tavolo dove chiamano in molti:** taglia i bluff e le offsuit deboli, tieni le mani che possono fare un punto molto forte.',
          '**Tavolo dove foldano tutti:** apri qualche mano in più, soprattutto vicino al bottone.',
          '**Poche fiches davanti:** coppie piccole e suited basse perdono valore, perché quando fai un punto forte resta poco da vincere. Le carte alte ne guadagnano.',
          '**In due:** si gioca molto di più, e queste tabelle non valgono. Non ne diamo una perché non abbiamo trovato una fonte affidabile per il cash game.',
        ] },
        { p: `E la parte più difficile: foldare tanto. Da UTG in sei foldi l’${pct(1 - opening(5).range.length / size(GRID.flat().join(', ')), 0)} delle mani. Annoiarsi non è un motivo per giocarne una, e averne foldate dieci di fila non rende migliore l’undicesima.` },
      ],
      exercise: openOrFold('pref-es-limiti', 'J9o', 'Jc 9d', 5, 'J-9 offsuit da UTG non è nella tabella e non ci si avvicina. Da quanto tempo foldi non cambia niente.'),
    },
  ],
  quiz: [
    {
      id: 'pref-q-notazione', kind: 'choice', prompt: 'Che cosa vuol dire “KTs+”?',
      options: ['KTs, KJs e KQs', 'KTs e tutte le mani suited più forti, assi compresi', 'KTs, KJs, KQs e K-K'],
      answer: size('KTs+') === size('KTs, KJs, KQs') ? 0 : 1, why: 'La prima carta resta ferma e sale la seconda, finché non raggiunge la prima. Gli assi vanno scritti a parte.',
    },
    amount('pref-q-combo-tt', 'Quante combinazioni ci sono in “TT+, AQs+”?', size('TT+, AQs+'), 'combinazioni', 'Cinque coppie da 6, cioè 30, più AQs e AKs da 4 ciascuna.'),
    {
      id: 'pref-q-casella', kind: 'choice', prompt: 'Nella griglia, quale casella arriva più spesso?',
      options: ['A-A', 'KQs', '72o'], answer: [size('AA'), size('KQs'), size('72o')].indexOf(12),
      why: 'Una offsuit ha 12 combinazioni, una coppia 6, una suited 4. Essere una mano debole non la rende più rara.',
    },
    openOrFold('pref-q-a9-utg', 'A9o', 'Ad 9s', 5, 'Da UTG gli assi offsuit partono da A-J. Se ti risponde un altro asso, di solito ha la seconda carta più alta.'),
    openOrFold('pref-q-55-hj', '55', '5c 5d', 4, 'Da HJ si aprono le coppie da 3-3 in su.'),
    openOrFold('pref-q-k4-btn', 'K4s', 'Ks 4s', 2, 'Dal bottone si aprono tutti i K suited: hai dietro solo i bui, e dal flop parlerai dopo di loro.'),
    openOrFold('pref-q-j7-btn', 'J7o', 'Jh 7c', 2, 'Anche il bottone ha un limite: J offsuit parte da J-9.'),
    openOrFold('pref-q-k8-sb', 'K8o', 'Kh 8d', 1, 'K-8 offsuit si apre dal bottone ma non dallo small blind: dal flop in poi parleresti per primo.'),
    {
      id: 'pref-q-posto', kind: 'seat', prompt: 'Il bottone è di Carla. Clicca il posto da cui si aprono più mani.',
      view: see(mostHands), answer: mostHands.config.button, why: 'È il bottone: dietro ha solo i bui, e dal flop in poi parla sempre per ultimo.',
    },
    {
      id: 'pref-q-nove', kind: 'choice', prompt: 'Siete in nove e sei LJ, con 5 giocatori ancora da parlare. Quale tabella da sei usi?',
      options: ['Quella del cutoff', 'Quella dello small blind', 'Quella di UTG'], answer: opening(5, 9).text === opening(5).text ? 2 : 0,
      why: 'Conta quanti hai dietro. In sei, UTG ha dietro proprio cinque giocatori.',
    },
    amount('pref-q-due-limp', `Il big blind è ${BIG} e due giocatori hanno fatto limp. Con la regola “3 big blind, più uno per ogni limp”, a quanto rilanci?`, overLimpers(2), 'fiches', `${OPEN} più ${BIG} per ciascuno dei due limp.`),
    {
      id: 'pref-q-importo', kind: 'choice', prompt: 'Apri a 12 con A-A e K-K, e a 5 con tutto il resto. Qual è il problema?',
      options: ['Nessuno: con le mani forti si vince di più', 'L’importo racconta agli altri che mano hai', 'Aprire a 12 è vietato'], answer: 1,
      why: 'Chi se ne accorge folda contro il 12 e ti attacca quando apri a 5. Lo stesso importo per tutte le mani non dice niente.',
    },
    {
      id: 'pref-q-gratis', kind: 'choice', prompt: 'Sei al big blind con 7-2 offsuit. Due giocatori hanno fatto limp, gli altri hanno foldato. Che cosa fai?',
      scene: { view: see(freeFlop) }, options: ['Fold', 'Check', 'Raise'], answer: see(freeFlop).legal!.canCheck ? 1 : 0,
      why: 'Non devi aggiungere niente: vedi il flop gratis. Foldare quando puoi fare check non conviene mai.',
    },
    {
      id: 'pref-q-qj-utg', kind: 'choice', prompt: 'UTG apre con un raise a 5. Sei al cutoff con Q-J offsuit. Che cosa fai, secondo la regola pratica?',
      scene: { view: see(table(1, 'Qc Jd', 'r5 f')) }, options: ['Call', 'Raise', 'Fold'], answer: inside(opening(5).text, 'QJo') ? 0 : 2,
      why: `Da UTG non l’avresti aperta, quindi contro un raise da UTG si folda. Contro quel range la tua equity è circa del ${pct(queenJack, 0)}, e A-Q, K-Q o A-J ti dominano.`,
    },
    amount('pref-q-3bet-bui', `Il bottone apre a ${raised} e tu, al big blind, vuoi fare 3-bet con K-K. Con la misura della lezione, a quanto?`, OUT_OF_POSITION * raised, 'fiches',
      `Dal flop parlerai per primo: ${OUT_OF_POSITION} × ${raised} = ${OUT_OF_POSITION * raised}.`),
    amount('pref-q-blocker', 'Hai A♠ 5♠. Quante combinazioni di A-K può avere un avversario?', holding('AKs, AKo', 'As 5s'), 'combinazioni', 'Restano 3 assi e 4 re: 3 × 4 = 12, invece di 16.'),
    {
      id: 'pref-q-q8', kind: 'choice', prompt: 'Sei al big blind con Q-8 offsuit e qualcuno apre a 5. Contro chi resti in gioco?',
      options: ['Contro il bottone, non contro UTG', 'Contro UTG, non contro il bottone', 'Contro tutti: il prezzo è lo stesso'], answer: inside(BB_VS_BUTTON, 'Q8o') ? 0 : 1,
      why: 'Il prezzo è lo stesso ma il range no: il bottone apre molte mani deboli, UTG poche.',
    },
    price('pref-q-prezzo', 'Sei al big blind. Il bottone apre a 4 e lo small blind folda.', cheap),
    {
      id: 'pref-q-set', kind: 'choice',
      prompt: `Sei al bottone con 3-3. Il cutoff apre a ${raised} e gli restano ${shortStack} fiches. Chiami sperando in un set, che al flop arriva circa una volta su 8,5. Ignora il rake. Conviene?`,
      options: ['Sì: con un set si vince quasi sempre', 'Sì: il raise è piccolo', 'No: quando arriva il set c’è troppo poco da vincere'], answer: setNeeds > shortStack ? 2 : 1,
      why: `Nel piatto ci sono ${raised + BLINDS.smallBlind + BIG} fiches e ne paghi ${raised}. Per andare in pari con il solo set dovresti vincerne in media almeno altre ${num(Math.ceil(setNeeds))}, e a lui ne restano ${shortStack}.`,
    },
  ],
}
