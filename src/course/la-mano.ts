import { parseCards } from '../engine/cards.ts'
import type { HandState } from '../engine/hand.ts'
import { viewFor } from '../engine/view.ts'
import { positionName } from '../table/facts.ts'
import type { Lesson } from './exercises.ts'
import { play, setup, type Setup } from './stage.ts'

const NAMES = ['Tu', 'Ada', 'Bruno', 'Carla', 'Dino', 'Elsa']
const SMALL = 1
const BIG = 2

/** Un tavolo vero del motore: bui 1/2 e 200 fiches a testa, se non dico altro. I numeri nei testi vengono da qui. */
const table = (seats: number, button: number, script = '', more: Partial<Setup> = {}): HandState =>
  play(setup({
    stacks: new Array(seats).fill(200), blinds: [SMALL, BIG], names: NAMES, button, holes: ['Jh Td'], board: 'Kd 8s 3h 6c 2s', ...more,
  }), script)

const see = (state: HandState) => viewFor(state, 0)
const name = (seat: number) => NAMES[seat]
const blindSeat = (state: HandState, blind: 'small' | 'big') => {
  const event = state.log.find((e) => e.type === 'blind' && e.blind === blind)!
  return event.type === 'blind' ? event.seat : -1
}
const seatOf = (state: HandState, position: string) =>
  state.seats.findIndex((_, seat) => positionName(seat, state.config.button, state.seats.length) === position)
const minimum = (state: HandState) => see(state).legal!.raise!.min

const blinds = table(6, 5)
const whoIsBig = table(6, 1)
const positions = table(6, 0)
const whoIsCutoff = table(6, 2)
const flopThree = table(6, 3, 'f f c c f k')

const facingBet = table(4, 1, 'c c c k b10 f')
const moves = ['Call', 'Fold', 'Raise', 'Check']
const { canCheck, callAmount, raise } = see(facingBet).legal!
const allowed = [callAmount > 0, true, raise !== null, canCheck]

const reraise = table(4, 1, 'c c c k b10 r30')

const shoved = table(2, 1, 'r200', { stacks: [60, 200] })
const shovedPot = play(shoved, 'c').result!

const sideHoles = ['As Ad', 'Kc Kh', 'Qc Qh']
const sideBoard = '9d 7s 4c 2h 3s'
const sideStacks = [50, 120, 200]
const side = table(3, 0, 'r50 r120 c', { stacks: sideStacks, holes: sideHoles, board: sideBoard }).result!.pots

const riverBet = table(3, 0, 'c c k k k k k k k k b10 c')
const riverShown = play(riverBet, 'c').result!.shown

const headsUp = table(2, 1)
const onButton = table(6, 0)
const blindsGone = table(6, 4, 'r6 f c c f f')
const facingRaise = table(4, 2, 'r8 f f')
const open = table(6, 3)
const option = table(4, 2, 'c c c')
const turn = table(2, 1, 'c k k k')
const quizPots = table(3, 0, 'r30 r80 c', { stacks: [30, 80, 80] }).result!.pots
const shortCall = table(2, 1, 'c k k b100', { stacks: [42, 200] })
const uncalled = table(2, 1, 'c k k k k k b50 f').result!
const nextButton = table(6, 2)
const shortThree = table(3, 0, 'r20 c c b30 c k k k k', { stacks: [20, 200, 200] }).result!.pots
const flopOpen = table(2, 1, 'c k')
const folded = table(2, 1, 'r6 c k b10 f')

export const LA_MANO: Lesson = {
  id: 'la-mano',
  title: 'La mano',
  summary: 'Chi parla e quando, che cosa si può fare e quanto si può puntare.',
  steps: [
    {
      id: 'mano-bui',
      title: 'Il bottone e i bui',
      body: [
        { p: 'Un gettone con la lettera D, il [[dealer button|bottone]], segna il mazziere della mano. Al casinò le carte le dà un [[dealer]] di professione: il bottone serve solo a stabilire l’ordine. A ogni mano avanza di un posto in senso orario.' },
        { p: 'I due giocatori dopo il bottone mettono fiches prima di vedere le carte: il primo lo [[small blind]], il secondo il [[big blind]]. Sono i [[bui]], e fanno sì che in ogni mano ci sia qualcosa da vincere.' },
        { view: see(blinds), caption: `${name(5)} ha il bottone: ${name(blindSeat(blinds, 'small')).toLowerCase()} metti lo small blind (${SMALL}) e ${name(blindSeat(blinds, 'big'))} il big blind (${BIG}).` },
        { p: 'Se al tavolo si è solo in due, cioè in [[heads-up]], il bottone mette lo small blind e l’altro il big blind.' },
      ],
      exercise: {
        id: 'mano-es-bui', kind: 'seat', prompt: 'Il bottone è di Ada. Clicca chi deve mettere il big blind.',
        view: see(whoIsBig), answer: blindSeat(whoIsBig, 'big'), hideBets: true,
        why: `Dopo Ada, in senso orario, c’è ${name(blindSeat(whoIsBig, 'small'))} con lo small blind, poi ${name(blindSeat(whoIsBig, 'big'))} con il big blind.`,
      },
    },
    {
      id: 'mano-ante',
      title: 'L’ante',
      body: [
        { p: 'In alcune partite, soprattutto nei tornei, prima delle carte si mette anche una piccola quota fissa in più: l’[[ante]]. Può pagarla ogni giocatore, oppure il solo big blind per tutti.' },
        { p: 'Il big blind vale come puntata: se nessuno punta di più, chi l’ha messo ha già pagato per restare. L’ante no: va nel piatto e basta.' },
        { p: '**Al tavolo cash di questa app l’ante non c’è.** Lo ritroverai nella lezione sui tornei.' },
      ],
      exercise: {
        id: 'mano-es-ante', kind: 'number', prompt: `Siete in 6. Bui ${SMALL} e ${BIG}, più un ante di 1 a testa. Quante fiches ci sono nel piatto prima della prima mossa?`,
        answer: SMALL + BIG + 6, unit: 'fiches', why: `${SMALL} + ${BIG} di bui, più 6 di ante: una per ogni giocatore, compresi i due bui.`,
      },
    },
    {
      id: 'mano-posizioni',
      title: 'Le posizioni',
      body: [
        { p: 'Ogni posto prende il nome dalla distanza dal bottone. Il bottone si muove, quindi a ogni mano cambi [[posizione]].' },
        { view: see(positions), positions: true, caption: 'Sei posti, con te al bottone.' },
        { list: [
          '[[BTN]]: il bottone. [[SB]] e [[BB]]: small blind e big blind.',
          '[[UTG]], da “under the gun”: subito dopo il big blind. È il primo a parlare quando arrivano le carte.',
          '[[CO]], cutoff: subito prima del bottone. [[HJ]], hijack: subito prima del cutoff.',
        ] },
        { p: 'Chi parla dopo ha un vantaggio: ha già visto che cosa hanno fatto gli altri. Quando escono le carte comuni il bottone parla sempre per ultimo, e per questo è il posto migliore.' },
        { p: 'Ai tavoli più grandi ci sono altri nomi, come UTG+1 o LJ, e le sigle cambiano un po’ da una guida all’altra.' },
      ],
      exercise: {
        id: 'mano-es-posizioni', kind: 'seat', prompt: 'Il bottone è di Bruno. Clicca chi è al cutoff (CO).',
        view: see(whoIsCutoff), answer: seatOf(whoIsCutoff, 'CO'), hideBets: true,
        why: `Il cutoff è il posto subito prima del bottone: ${name(seatOf(whoIsCutoff, 'CO'))}.`,
      },
    },
    {
      id: 'mano-street',
      title: 'Le quattro fasi',
      body: [
        { p: 'La mano ha quattro fasi, le [[street]]. In ognuna c’è un giro di puntate.' },
        { list: [
          '[[preflop|Preflop]]: hai solo le tue due carte.',
          '[[flop|Flop]]: escono tre carte comuni, tutte insieme.',
          '[[turn|Turn]]: esce la quarta.',
          '[[river|River]]: esce la quinta e ultima. Se dopo questo giro restano almeno due giocatori, si va allo showdown.',
        ] },
        { p: 'Prima di flop, turn e river il dealer scarta una carta coperta, la [[burn card]]. Serve contro gli imbrogli e non cambia niente per te.' },
        { p: 'Preflop parla per primo chi è dopo il big blind, e il big blind per ultimo. Dal flop in poi comincia il primo giocatore ancora in gioco dopo il bottone. Per ultimo parla il bottone o, se ha lasciato la mano, l’ultimo rimasto prima di lui.' },
        { p: 'In due al tavolo, il bottone parla per primo preflop e per ultimo dal flop in poi.' },
      ],
      exercise: {
        id: 'mano-es-street', kind: 'seat', prompt: 'Il bottone è di Carla. Al flop sono rimasti in gioco Bruno, Carla ed Elsa. Clicca chi parla per primo.',
        view: see(flopThree), answer: flopThree.toAct!,
        why: 'Si parte dal posto dopo il bottone. Dino ha lasciato la mano, quindi tocca a Elsa. Carla, che ha il bottone, parlerà per ultima.',
      },
    },
    {
      id: 'mano-mosse',
      title: 'Le mosse',
      body: [
        { p: 'Quando tocca a te, le mosse possibili dipendono da una cosa sola: c’è già una puntata da pareggiare?' },
        { p: '**Se non c’è:**' },
        { list: [
          '[[check|Check]]: passi la parola senza mettere fiches e resti in gioco.',
          '[[bet|Bet]]: fai la prima puntata.',
        ] },
        { p: '**Se c’è:**' },
        { list: [
          'Fold: lasci la mano. Perdi solo quello che hai già messo.',
          '[[call|Call]]: pareggi la puntata e resti in gioco. In italiano si dice chiamare, o vedere.',
          '[[raise|Raise]]: la aumenti, e gli altri dovranno rispondere.',
        ] },
        { p: 'Il giro finisce quando tutti quelli rimasti hanno parlato e hanno messo la stessa cifra, oppure non hanno più fiches.' },
        { p: 'Preflop i bui sono già una puntata: per giocare devi almeno chiamare il big blind. Se nessuno rilancia, chi ha messo il big blind parla per ultimo e può fare check o raise.' },
      ],
      exercise: {
        id: 'mano-es-mosse', kind: 'choice', prompt: 'Bruno ha puntato 10 e tocca a te. Quale mossa **non** puoi fare?',
        scene: { view: see(facingBet) }, options: moves, answer: allowed.indexOf(false),
        why: 'Il check è possibile solo se non c’è niente da pareggiare. Qui ci sono 10 fiches da chiamare.',
      },
    },
    {
      id: 'mano-quanto',
      title: 'Quanto si può puntare',
      body: [
        { p: 'Il gioco si chiama [[no-limit]] perché non c’è un massimo: puoi mettere tutto il tuo [[stack]], cioè le fiches che hai davanti. C’è però un minimo.' },
        { list: [
          `**Bet:** almeno un big blind. Al nostro tavolo, ${BIG} fiches.`,
          '**Raise:** l’aumento è quanto superi la puntata da pareggiare. Deve essere almeno pari all’aumento più grande già fatto in quella street, contando anche la prima puntata, e mai meno di un big blind.',
        ] },
        { p: `Un esempio. Bruno punta 10: il raise minimo porta a 20. Se Carla fa raise a 30, il suo aumento è di 20, e il raise minimo successivo porta a ${minimum(reraise)}.` },
        { p: 'Nell’app l’importo di un raise è sempre il **totale** della tua puntata in quella street, non l’aggiunta.' },
        { p: 'Se le tue fiches non arrivano al minimo, puoi comunque metterle tutte.' },
      ],
      exercise: {
        id: 'mano-es-quanto', kind: 'number', prompt: 'Preflop. Ada ha fatto raise a 8. Tu vuoi rilanciare ancora: a quanto devi arrivare, come minimo?',
        scene: { view: see(facingRaise) }, answer: minimum(facingRaise), unit: 'fiches',
        why: `Il big blind era ${BIG} e Ada è salita a 8: un aumento di ${8 - BIG}. Il tuo deve essere almeno uguale: 8 + ${8 - BIG} = ${minimum(facingRaise)}.`,
      },
    },
    {
      id: 'mano-all-in',
      title: 'L’all-in',
      body: [
        { p: 'Puoi giocare solo con le fiches che avevi davanti all’inizio della mano: non puoi aggiungerne a metà, e nessuno può buttarti fuori perché ne ha di più.' },
        { p: 'Se una puntata supera il tuo stack, puoi chiamare con tutto quello che hai: sei [[all-in]]. Da quel momento non devi più decidere niente e resti in gioco fino allo showdown.' },
        { p: 'Un all-in può anche aumentare la puntata di meno del raise minimo. Chi in quella street non aveva ancora parlato può rilanciare lo stesso. Chi aveva già parlato può farlo solo se, da allora, la puntata è salita in tutto almeno quanto un raise minimo. Altrimenti può solo chiamare o foldare.' },
        { p: 'Il limite vale in tutti e due i sensi: **da ogni avversario puoi vincere al massimo quanto hai messo tu.** La parte di una puntata che nessuno può o vuole pareggiare torna a chi l’ha fatta.' },
      ],
      exercise: {
        id: 'mano-es-all-in', kind: 'number',
        prompt: 'Siete in due. Ada va all-in con 200 fiches. Tu ne avevi 60 a inizio mano: 2 le hai già messe come big blind, le altre 58 le usi per chiamare. Quante fiches sono in palio?',
        scene: { view: see(shoved) }, answer: shovedPot.pots[0].amount, unit: 'fiches',
        why: `60 tue e 60 di Ada. Le altre ${shovedPot.refund!.amount} tornano a lei, perché non puoi pareggiarle.`,
      },
    },
    {
      id: 'mano-side-pot',
      title: 'Main pot e side pot',
      body: [
        { p: 'Se siete in tre o più e qualcuno è all-in con meno fiches, il piatto si divide in più parti.' },
        { p: `Tu hai ${sideStacks[0]} fiches, Ada ${sideStacks[1]}, Bruno ${sideStacks[2]}. Tu vai all-in, Ada rilancia all-in e Bruno chiama.` },
        { list: [
          `[[main pot|Main pot]]: ${sideStacks[0]} fiches da ciascuno, ${side[0].amount} in tutto. Se lo giocano tutti e tre.`,
          `[[side pot|Side pot]]: le altre ${sideStacks[1] - sideStacks[0]} di Ada e le altre ${sideStacks[1] - sideStacks[0]} di Bruno, ${side[1].amount} in tutto. Se lo giocano solo loro due.`,
        ] },
        { p: 'Allo showdown ogni piatto si assegna da solo, al punto migliore tra chi può vincerlo.' },
      ],
      exercise: {
        id: 'mano-es-side-pot', kind: 'choice', prompt: 'Le carte sono queste e tu eri all-in con meno fiches di tutti. Chi prende il side pot?',
        scene: { rows: [
          ...sideHoles.map((cards, seat) => ({ label: name(seat), cards: parseCards(cards) })),
          { label: 'Board', cards: parseCards(sideBoard) },
        ] },
        options: ['Tu', 'Ada', 'Bruno'], answer: side[1].winners[0].seat,
        why: `Tu hai il punto migliore e prendi il main pot, ${side[0].amount} fiches. Il side pot è solo tra Ada e Bruno: la coppia di K batte la coppia di Q.`,
      },
    },
    {
      id: 'mano-showdown',
      title: 'Lo showdown',
      body: [
        { p: 'Mostra le carte per primo chi ha fatto l’ultimo bet o raise al river. Se al river nessuno ha puntato, comincia il primo giocatore rimasto dopo il bottone.' },
        { p: 'Gli altri seguono in senso orario. Chi vede già un punto migliore del suo può scartare le carte senza mostrarle.' },
        { p: 'Al nostro tavolo, se qualcuno è all-in si mostrano tutte le carte. È la regola dei tornei; nel [[cash game]] cambia da una sala all’altra.' },
      ],
      exercise: {
        id: 'mano-es-showdown', kind: 'seat', prompt: 'Al river Bruno ha puntato 10 e tu hai chiamato. Ora chiama anche Ada. Clicca chi mostrerà le carte per primo.',
        view: see(riverBet), answer: riverShown[0],
        why: 'Bruno ha fatto l’ultima puntata al river. Tu e Ada avete pagato per vedere le sue carte.',
      },
    },
  ],
  quiz: [
    {
      id: 'mano-q-heads-up', kind: 'seat', prompt: 'Siete in due e il bottone è di Ada. Clicca chi mette lo small blind.',
      view: see(headsUp), answer: blindSeat(headsUp, 'small'), hideBets: true, why: 'In due il bottone mette lo small blind.',
    },
    {
      id: 'mano-q-primo-preflop', kind: 'seat', prompt: 'Il bottone è tuo e le carte sono appena state date. Clicca chi parla per primo.',
      view: see(onButton), answer: onButton.toAct!,
      why: `Preflop comincia chi è dopo il big blind. Ada ha lo small blind, Bruno il big blind, quindi tocca a ${name(onButton.toAct!)}.`,
    },
    {
      id: 'mano-q-primo-flop', kind: 'seat', prompt: 'Il bottone è di Dino. I due bui hanno fatto fold e al flop restano Ada, Carla e Dino. Clicca chi parla per primo.',
      view: see(blindsGone), answer: blindsGone.toAct!,
      why: 'Dal flop si parte dal primo giocatore ancora in gioco dopo il bottone. Elsa e tu avete lasciato, quindi tocca ad Ada.',
    },
    {
      id: 'mano-q-call', kind: 'number', prompt: `Sei al big blind e hai già messo ${BIG} fiches. Ada fa raise a 8. Quante fiches devi aggiungere per fare call?`,
      scene: { view: see(facingRaise) }, answer: see(facingRaise).legal!.callAmount, unit: 'fiches',
      why: `Devi arrivare a 8, e ${BIG} sono già nel piatto.`,
    },
    {
      id: 'mano-q-raise-minimo', kind: 'number', prompt: 'Preflop parli per primo e vuoi fare raise. A quanto devi arrivare, come minimo?',
      scene: { view: see(open) }, answer: minimum(open), unit: 'fiches', why: `Il big blind è ${BIG}: l’aumento minimo è ${BIG}, quindi il totale è ${minimum(open)}.`,
    },
    {
      id: 'mano-q-ancora-raise', kind: 'number', prompt: 'Al flop Bruno punta 10 e Carla fa raise a 30. A quanto devi arrivare, come minimo, per rilanciare ancora?',
      scene: { view: see(reraise) }, answer: minimum(reraise), unit: 'fiches',
      why: `Carla ha aumentato di 20. Il tuo aumento deve essere almeno altrettanto: 30 + 20 = ${minimum(reraise)}.`,
    },
    {
      id: 'mano-q-opzione', kind: 'choice', prompt: 'Sei al big blind. Tutti hanno fatto call e nessuno ha rilanciato. Che cosa puoi fare?',
      scene: { view: see(option) },
      options: ['Niente: il flop esce subito', 'Check o raise', 'Devi pagare altre 2 fiches'],
      answer: see(option).legal!.canCheck && see(option).legal!.raise ? 1 : 0,
      why: 'Il big blind non ha ancora parlato. Ha già messo quanto gli altri, quindi può fare check, oppure alzare la posta.',
    },
    {
      id: 'mano-q-fasi', kind: 'order', prompt: 'Metti le fasi nell’ordine in cui arrivano.', items: ['Preflop', 'Flop', 'Turn', 'River', 'Showdown'],
      why: 'Due carte in mano, poi tre comuni, una e una. Alla fine il confronto.',
    },
    {
      id: 'mano-q-turn', kind: 'number', prompt: 'Quante carte ci sono sul board al turn?', answer: turn.board.length, unit: 'carte',
      why: 'Tre del flop più quella del turn. La quinta arriva al river.',
    },
    {
      id: 'mano-q-main-pot', kind: 'number', prompt: 'Tu sei all-in con 30 fiches, Ada e Bruno sono all-in con 80 a testa. Quante fiches ci sono nel main pot?',
      answer: quizPots[0].amount, unit: 'fiches', why: 'Conta la parte che avete messo tutti e tre: 30 a testa.',
    },
    {
      id: 'mano-q-side-pot', kind: 'number', prompt: 'Tu sei all-in con 30 fiches, Ada e Bruno sono all-in con 80 a testa. Quante fiches ci sono nel side pot, quello che non puoi vincere?',
      answer: quizPots[1].amount, unit: 'fiches', why: 'Ada e Bruno hanno messo 50 fiches a testa oltre le tue 30.',
    },
    {
      id: 'mano-q-corto', kind: 'choice', prompt: 'Ada punta 100 e a te restano 40 fiches. Vuoi giocare la mano. Che cosa succede?',
      scene: { view: see(shortCall) },
      options: ['Chiami con 40 e sei all-in', 'Devi fare fold: non hai abbastanza fiches', 'Puoi aggiungere altre 60 fiches'],
      answer: see(shortCall).legal!.callAmount === 40 ? 0 : 1,
      why: 'Non puoi essere costretto a lasciare perché hai meno fiches. Giochi per la tua parte, e il resto della puntata torna ad Ada.',
    },
    {
      id: 'mano-q-non-chiamata', kind: 'choice', prompt: 'Al river punti 50 e Ada, l’unica rimasta, fa fold. Che fine fanno le tue 50 fiches?',
      options: ['Restano nel piatto per la mano dopo', 'Vanno ad Ada', 'Tornano a te, insieme al piatto'],
      answer: uncalled.refund?.seat === 0 && uncalled.pots[0].winners[0].seat === 0 ? 2 : 0,
      why: 'Una puntata che nessuno chiama torna a chi l’ha fatta. Quello che guadagni è il piatto che c’era prima.',
    },
    {
      id: 'mano-q-prossimo-bottone', kind: 'seat', prompt: 'In questa mano il bottone è di Bruno. Clicca chi lo avrà nella prossima.',
      view: see(nextButton), answer: (nextButton.config.button + 1) % 6, hideBets: true, why: 'Il bottone avanza di un posto in senso orario.',
    },
    {
      id: 'mano-q-all-in-altri', kind: 'choice', prompt: 'Sei all-in preflop con 20 fiches. Al flop Ada e Bruno continuano a puntare tra loro. Che ne è di quelle nuove puntate?',
      options: ['Devi pareggiarle o lasciare la mano', 'Le vinci, se hai il punto migliore', 'Vanno in un side pot che non puoi vincere'],
      answer: shortThree.length === 2 && !shortThree[1].eligible.includes(0) ? 2 : 1,
      why: 'Tu resti in gioco per il main pot. Le puntate a cui non hai partecipato le giocano solo loro due.',
    },
    {
      id: 'mano-q-bet-minimo', kind: 'number', prompt: 'Al flop sei il primo a parlare e vuoi puntare. Quanto devi mettere, come minimo?',
      scene: { view: see(flopOpen) }, answer: minimum(flopOpen), unit: 'fiches', why: 'Il bet minimo è un big blind.',
    },
    {
      id: 'mano-q-costo-fold', kind: 'number', prompt: 'Preflop hai messo 6 fiches in tutto. Al flop Ada punta 10 e tu fai fold. Quante fiches hai perso nella mano?',
      answer: folded.seats[0].total, unit: 'fiches', why: 'Con il fold perdi quello che avevi già messo, non la puntata che hai davanti.',
    },
  ],
}
