import { showCards } from '../cli/testo.ts'
import { narrow, SHARES, share, suppose } from '../coach/assume.ts'
import { parseCards, type Card } from '../engine/cards.ts'
import { CATEGORY, categoryOf, evaluate } from '../engine/evaluator.ts'
import { createRng } from '../engine/rng.ts'
import { viewFor, type PlayerView } from '../engine/view.ts'
import { equity, type Combo } from '../math/equity.ts'
import { foldsNeeded, hitProbability, requiredEquity } from '../math/odds.ts'
import { improvingOuts } from '../math/outs.ts'
import { parseRange } from '../strategy/ranges.ts'
import type { Exercise, Lesson } from './exercises.ts'
import { num, pct } from './numbers.ts'
import { againstBruno, coach, table, whatNow } from './spots.ts'

const amount = (id: string, prompt: string, answer: number, unit: string, why: string, scene?: Exercise['scene']): Exercise =>
  ({ id, kind: 'number', prompt, answer, unit, why, scene })
const whole = (value: number) => Math.round(value * 100)

// Le mani con cui il coach suppone che Bruno abbia chiamato dal big blind, viste sul flop
const straightOrFlush = (combo: Combo, board: Card[]) =>
  [...improvingOuts(combo, board)].reduce((sum, [category, cards]) => sum + (category === CATEGORY.straight || category === CATEGORY.flush || category === CATEGORY.straightFlush ? cards.length : 0), 0)
const known = new Array(6).fill(null)
const defending = suppose(viewFor(againstBruno('', '2c 2d 2h'), 0), known)[0].before
function look(text: string) {
  const board = parseCards(text)
  const range = defending.filter((combo) => !combo.some((card) => board.includes(card)))
  const point = (combo: Combo) => categoryOf(evaluate([...combo, ...board]))
  const drawing = range.filter((combo) => point(combo) >= CATEGORY.straight || straightOrFlush(combo, board) >= 8).length
  const nothing = range.filter((combo) => point(combo) === categoryOf(evaluate(board))).length
  return { board, name: showCards(board), drawing: drawing / range.length, nothing: nothing / range.length }
}
const dry = look('Kd 8s 3c')
const twoTone = look('Kh 8h 3c')
const wet = look('9h 8h 6c')
const paired = look('Qd Qs 5c')

// Come si restringe il range di chi punta tre volte: la stessa mano mia, una puntata in più ogni volta
const LINE = 'Kc 9s 4h 2d 7c'
const line = (hole: string, script: string) => coach(againstBruno(hole, LINE, script)).advice
const jacks = ['k', 'b6', 'b6 c b12', 'b6 c b12 c b24'].map((script) => {
  const { assumptions: [{ combos }], numbers } = line('Jh Jd', script)
  return { combos, equity: numbers.equity }
})
const STAGES = ['Chiama il tuo raise e al flop fa check', 'Se invece punta al flop', 'Poi punta anche al turn', 'Poi punta anche al river']

/** Le combinazioni di una mano che un avversario può ancora avere. */
const left = (range: string, seen: string) => parseRange(range).filter((combo) => !combo.some((card) => parseCards(seen).includes(card))).length

// C-bet, bluff e semi-bluff
const pot = 11
const half = 6
const cbet = coach(againstBruno('Ah Qd', 'Kc 8d 3s', 'k'))
const bluffFolds = foldsNeeded(pot, half)
const semi = coach(againstBruno('7h 6h', 'Kh 8h 3c', 'k'))
const hearts = straightOrFlush(parseCards('7h 6h') as Combo, parseCards('Kh 8h 3c'))
const next = hitProbability(hearts, 47, 1)
const whenCalled = next * (pot + 2 * half) - half
const semiFolds = foldsNeeded(pot, half, next)
/** La mia equity contro le mani con cui, secondo il coach, Bruno chiamerebbe una puntata. */
const whenTheyCall = (view: PlayerView) => equity(
  { hero: view.seats[0].hole as Combo, opponents: [narrow(suppose(view, known)[0].range, view.board, 'call')], board: view.board }, { rng: createRng('chiamate'), samples: 20_000, exactLimit: 0 }).equity
const topTop = whenTheyCall(viewFor(againstBruno('Ah Kd', 'Kc 8d 3s', 'k'), 0))
const eights = coach(againstBruno('Ah 8h', 'Kc 8d 3s Qd', 'k b6 c k'))

/** Il piatto dopo ogni puntata chiamata da uno solo. */
const growing = (start: number, size: number, bets: number) => Array.from({ length: bets }).reduce<number[]>((pots) => [...pots, pots.at(-1)! * (1 + 2 * size)], [start])
const [, afterFlop, afterTurn, afterRiver] = growing(12, 0.5, 3)
const SIZES: [string, number][] = [['Un terzo del piatto', 1 / 3], ['Metà piatto', 1 / 2], ['Due terzi', 2 / 3], ['Tutto il piatto', 1]]
const oneCard = hitProbability(9, 46, 1)

const forAces = [wet, look('Jh Th 8h'), look('Kd 7s 2c')]
const calmest = forAces.reduce((best, { drawing }, i) => (drawing < forAces[best].drawing ? i : best), 0)
const straights = ['A9o', 'JTo', 'T7o'].filter((hand) => parseRange(hand).some((combo) => categoryOf(evaluate([...combo, ...wet.board])) === CATEGORY.straight))

export const POSTFLOP: Lesson = {
  id: 'postflop',
  title: 'Postflop',
  summary: 'Leggere il board, puntare con un motivo e capire quando foldare.',
  steps: [
    {
      id: 'post-board',
      title: 'Leggere il board',
      body: [
        { p: 'Al flop vedi cinque carte su sette: il tuo punto ora è quasi tutto deciso. Prima di guardare la tua mano, però, guarda il board e chiediti **a chi può essere utile**.' },
        { rows: [{ label: 'Asciutto', cards: dry.board }, { label: 'Collegato', cards: wet.board }, { label: 'Accoppiato', cards: paired.board }] },
        { list: [
          '**Asciutto:** semi diversi e valori lontani. I draw sono pochi e chi è davanti di solito ci resta.',
          '**Collegato:** valori vicini o carte dello stesso seme. Tanti draw, e qualche scala già fatta.',
          '**Accoppiato:** due carte uguali. Restano solo due carte di quel valore, quindi il tris è raro e spesso nessuno ha qualcosa.',
        ] },
        { p: 'Quanto cambia? Apri dal bottone e Bruno chiama dal big blind. Con le mani che il coach suppone per lui:' },
        { list: [
          `su ${wet.name} ha una scala, oppure un draw da almeno 8 outs, ${share(wet.drawing * 100)} delle volte. Su ${dry.name} mai;`,
          `su ${dry.name} non ha ancora niente, neanche una coppia, ${share(dry.nothing * 100)} delle volte. Su ${paired.name} non ha niente oltre alla coppia del board ${share(paired.nothing * 100)} delle volte.`,
        ] },
        { p: 'Lo stesso punto quindi vale di più o di meno secondo il board. Due nomi da conoscere: [[top pair]] è una coppia con la carta più alta del board, [[overpair]] una coppia coperta più alta di tutto il board.' },
      ],
      exercise: {
        id: 'post-es-board', kind: 'order', prompt: 'Metti questi flop in ordine, da quello con meno draw possibili a quello con più scale e draw.',
        items: [dry, twoTone, wet].sort((a, b) => a.drawing - b.drawing).map(({ name }) => name),
        why: 'Tre semi diversi e valori lontani non lasciano draw. Due cuori danno il flush draw a chi ha altri due cuori. 9-8-6 con due cuori offre insieme colore e scala, e chi ha 10-7 o 7-5 la scala ce l’ha già.',
      },
    },
    {
      id: 'post-range',
      title: 'Il range si restringe',
      body: [
        { p: 'Non puoi sapere che mano ha un avversario, ma ogni sua mossa toglie qualcosa a quelle possibili. **Parti dal range di prima del flop e, a ogni puntata, chiediti quali mani giocherebbe così.**' },
        { p: `Il coach fa la stessa cosa. Tiene la parte alta del range, più i draw: ${share(SHARES.afterFlop.call * 100)} se uno chiama, ${share(SHARES.afterFlop.bet * 100)} se punta, ${share(SHARES.afterFlop.raise * 100)} se rilancia. Sono ipotesi nostre, non misure: servono ad avere un punto di partenza.` },
        { p: `Hai J-J sul bottone, il board è ${showCards(parseCards(LINE))} e tu chiami ogni puntata di Bruno. Lui:` },
        { steps: jacks.map(({ combos, equity }, i) => `${STAGES[i]}: ${combos} combinazioni. La tua equity: ${pct(equity, 0)}.`) },
        { p: 'Le tue carte non sono cambiate mai. È cambiato chi hai davanti: con tre puntate di fila, su un board senza draw mancati, il coach non trova più mani che J-J batte. Un avversario vero ogni tanto ne ha, ed è il motivo per cui conta **conoscere chi punta**: è la prossima lezione.' },
        { p: 'Vale anche al contrario: chi fa check su ogni street di solito non ha una mano forte. Di questo però il coach non tiene conto.' },
      ],
      exercise: amount('post-es-set', `Bruno ha chiamato il tuo raise prima del flop. Escludi K-K, che avrebbe rilanciato. Quante combinazioni gli danno un set su ${dry.name}?`,
        left('88, 33', 'Kd 8s 3c'), 'combinazioni', 'Di 8 ne restano tre, che si uniscono in 3 modi. Lo stesso per i 3: 3 + 3 = 6. Un set è forte e difficile da vedere, ma è raro.', { rows: [{ label: 'Board', cards: dry.board }] }),
    },
    {
      id: 'post-cbet',
      title: 'La c-bet',
      body: [
        { p: 'Se hai rilanciato prima del flop, gli altri si aspettano da te una mano forte. Puntare al flop si chiama [[c-bet]]: continui la storia, che il flop ti abbia aiutato o no.' },
        { p: 'Funziona perché spesso nemmeno l’altro ha trovato qualcosa. Ma quante volte deve foldare? Mettiamo che, se chiama, tu perda sempre. Per tenere semplici i conti ignoriamo il rake:' },
        { steps: [
          `Nel piatto ci sono ${pot} fiches e ne punti ${half}.`,
          `Se folda vinci ${pot}, se chiama perdi ${half}.`,
          `Vai in pari se folda ${half} / (${pot} + ${half}) = ${pct(bluffFolds, 0)} delle volte.`,
        ] },
        { p: 'La formula è sempre **puntata / (piatto + puntata)**, con il piatto di prima della puntata.' },
        { list: [
          '**Contro uno solo** una c-bet è spesso ragionevole, soprattutto su un board asciutto.',
          '**Contro due o più** basta che uno abbia qualcosa. Senza un punto o un draw, fai check.',
          '**Non è un obbligo.** Se il board aiuta più loro di te, il check va benissimo.',
        ] },
        { view: cbet.view, caption: 'Hai A-Q e non hai trovato niente. Bruno fa check.' },
        { p: 'Qui il coach consiglia check, perché non sa quanto spesso folderà Bruno e non se lo inventa. Se punti non lo segna come errore: dipende da chi hai davanti.' },
      ],
      exercise: amount('post-es-cbet', 'Nel piatto ci sono 12 fiches e ne punti 8 senza avere niente. Quante volte deve foldare l’avversario, almeno, perché tu vada in pari? Se chiama, perdi. Ignora il rake.',
        whole(foldsNeeded(12, 8)), '%', '8 / (12 + 8) = 40%. Una puntata più grande deve far foldare più spesso.'),
    },
    {
      id: 'post-valore',
      title: 'Puntare per valore',
      body: [
        { p: 'Ogni puntata deve avere un motivo, e i motivi sono due. Il primo è il [[valore]]: **vuoi che ti chiamino mani peggiori della tua.**' },
        { p: 'La domanda giusta quindi non è “sono davanti?”, ma “**chi mi chiama, e lo batto?**”. Chi folda non ti paga.' },
        { list: [
          `Con A-K su ${dry.name}, anche contro le sole mani che chiamerebbero il coach ti dà ${share(topTop * 100)} di equity: puntata facile.`,
          'Se punti e ti chiama solo chi ti batte, la puntata non ha valore: fa foldare le mani peggiori e fa pagare te contro le migliori.',
        ] },
        { p: 'All’inizio l’errore più comune è fare check con mani forti “per non farli scappare”. Se nessuno punta, il piatto resta piccolo e i draw vedono la carta gratis. Con un punto forte, di regola, **punta**.' },
        { p: 'Il coach usa una regola pratica: contro un solo avversario, punta per valore se contro chi chiamerebbe la tua equity è almeno il 60%, cioè nettamente più della metà.' },
      ],
      exercise: whatNow('post-es-valore', 'Hai fatto un set al flop. Bruno ha chiamato due puntate e al river fa check. Che cosa fai?', againstBruno('8h 8c', 'Kc 8d 3s Qd 5c', 'k b6 c k b12 c k'), ['check', 'bet'],
        () => 'Ti battono solo K-K e Q-Q, che quasi sempre avrebbero rilanciato prima. Ti possono chiamare invece tanti K e tante Q. Con un check rinunci a fiches che di solito avresti vinto.'),
    },
    {
      id: 'post-bluff',
      title: 'Bluff e semi-bluff',
      body: [
        { p: 'Il secondo motivo per puntare è il contrario: **vuoi che foldino mani migliori della tua.** Se hai già una coppia discreta un bluff non serve: chi folda di solito stava perdendo, chi chiama ti batte.' },
        { p: 'Il bluff migliore è quello che può ancora vincere se ti chiamano. Con un draw si chiama [[semi-bluff]].' },
        { view: semi.view, caption: `Hai un flush draw: ${hearts} outs. Nel piatto ci sono ${pot} fiches.` },
        { p: `Punti ${half}. Facciamo un conto prudente: se chiama, vinci solo se il colore arriva subito, il ${pct(next)} delle volte, e poi non si punta più.` },
        { steps: [
          `Se chiama: ${pct(next)} × ${pot + 2 * half} − ${half} = ${num(whenCalled, 1)} fiches in media, non −${half}.`,
          `Se folda: +${pot}.`,
          `Vai in pari se folda ${num(-whenCalled, 1)} / (${pot} + ${num(-whenCalled, 1)}) = ${pct(semiFolds, 0)} delle volte.`,
        ] },
        { p: `Senza nessuna possibilità di migliorare servirebbe il ${pct(bluffFolds, 0)}. Ecco perché i draw sono le mani giuste con cui bluffare: il coach qui dice check o bet, vanno bene tutti e due.` },
        { list: [
          '**Racconta una storia credibile:** punta come faresti con la mano forte che vuoi far credere.',
          '**Contro uno, non contro tre:** devono foldare tutti.',
          '**Al river il draw mancato non è più un semi-bluff:** se chiamano hai perso.',
          '**Non contro chi chiama sempre.**',
        ] },
      ],
      exercise: {
        id: 'post-es-semibluff', kind: 'choice', prompt: `Il flop è ${twoTone.name}. Se vuoi puntare senza avere ancora un punto, con quale mano conviene di più?`,
        scene: { rows: [{ label: 'Flop', cards: twoTone.board }] },
        options: ['J♠ 10♣', 'Q♥ J♥', '7♠ 6♦'], answer: outsRank(['Js Tc', 'Qh Jh', '7s 6d'], twoTone.board),
        why: 'Q♥ J♥ ha 9 outs per il colore. Le altre due, se le chiamano, al turn non possono ancora chiudere né scala né colore.',
      },
    },
    {
      id: 'post-controllo',
      title: 'Tenere piccolo il piatto',
      body: [
        { p: 'Le puntate fanno crescere il piatto in fretta, perché ognuna si calcola su quello di prima. Metà piatto su ogni street, sempre chiamata, partendo da 12:' },
        { steps: [
          `Flop: 12 + 6 + 6 = ${afterFlop}.`,
          `Turn: ${afterFlop} + ${afterFlop / 2} + ${afterFlop / 2} = ${afterTurn}.`,
          `River: ${afterTurn} + ${afterTurn / 2} + ${afterTurn / 2} = ${afterRiver}, otto volte il piatto di partenza.`,
        ] },
        { p: 'Da qui una regola semplice: **piatto grande con mani grandi, piatto piccolo con mani così così.** Saltare una puntata per arrivare allo showdown spendendo poco si chiama [[pot control]].' },
        { view: eights.view, caption: 'Al flop hai puntato con la seconda coppia e Bruno ha chiamato. Il turn è una Q.' },
        { p: `Ora chi ha una Q ti è passato davanti. La tua equity è ancora ${share(eights.advice.numbers.equity * 100)}, ma contro le mani che chiamerebbero un’altra puntata scendi a circa ${share(whenTheyCall(eights.view) * 100)}. **Check:** forse sei davanti, e magari lo scopri gratis.` },
        { p: 'Il prezzo da pagare: con un check dai una carta gratis. Su un board pieno di draw, con una mano forte, non farlo.' },
      ],
      exercise: amount('post-es-piatto', 'Nel piatto ci sono 10 fiches. Punti metà piatto al flop, al turn e al river, e uno solo ti chiama ogni volta. Quanto c’è nel piatto alla fine?', growing(10, 0.5, 3).at(-1)!, 'fiches',
        '10 → 20 → 40 → 80. Ogni volta metà piatto da te e metà da lui: il piatto raddoppia.'),
    },
    {
      id: 'post-quanto',
      title: 'Quanto puntare',
      body: [
        { p: 'L’importo decide due cose: il prezzo che offri a chi chiama e quanto spesso deve riuscire un tuo bluff.' },
        { list: SIZES.map(([name, size]) => `**${name}:** a chi chiama serve il ${pct(requiredEquity(1 + size, size), 0)} di equity, un bluff deve riuscire il ${pct(foldsNeeded(1, size), 0)} delle volte.`) },
        { p: 'Per cominciare: **metà piatto, sempre.** È l’importo che usa il coach. È facile da calcolare e fa pagare i draw: al turn un flush draw si chiude il ' + `${pct(oneCard)} delle volte, e a metà piatto gli serve il ${pct(requiredEquity(1.5, 0.5), 0)}.` },
        { p: 'Quando ti senti più sicuro puoi variare secondo il board, non secondo la tua mano:' },
        { list: [
          '**un po’ meno** su un board asciutto, dove chi non ha niente di solito folda comunque;',
          '**un po’ di più** su un board collegato, dove i draw devono pagare.',
        ] },
        { p: 'Tra un quarto di piatto e il piatto intero il coach non ha niente da dire. Se punti più del doppio del piatto lo segna come errore: di solito foldano quasi tutte le mani che battevi e resta chi ti batte.' },
        { p: 'E come prima del flop, **non cambiare importo secondo la forza della mano**: chi ti osserva se ne accorge.' },
      ],
      exercise: {
        id: 'post-es-quanto', kind: 'choice', prompt: `Sei al turn. Pensi che l’altro abbia un flush draw, che si chiude il ${pct(oneCard)} delle volte. Quale puntata gli offre un prezzo troppo caro, se al river non vince altro?`,
        options: ['Un decimo del piatto', 'Un quinto del piatto', 'Metà piatto'], answer: [0.1, 0.2, 0.5].findIndex((size) => requiredEquity(1 + size, size) > oneCard),
        why: `Un quinto del piatto gli chiede solo il ${pct(requiredEquity(1.2, 0.2), 0)}, e un decimo ancora meno. Metà piatto gli chiede il ${pct(requiredEquity(1.5, 0.5), 0)}: se chiama, in media perde fiches.`,
      },
    },
    {
      id: 'post-difesa',
      title: 'Quando puntano gli altri',
      body: [
        { p: 'Davanti a una puntata metti insieme le lezioni fatte finora, sempre nello stesso ordine:' },
        { list: [
          '**Il prezzo.** Che equity mi serve?',
          '**Il range.** Con quali mani punterebbe così?',
          '**Il confronto.** Contro quelle mani, ci arrivo?',
          '**Il dopo.** Se non siamo al river, si punterà ancora.',
        ] },
        { p: 'Qualche regola pratica:' },
        { list: [
          'Una top pair di solito basta per chiamare una puntata. Per tre puntate di fila guarda bene chi hai davanti.',
          'Un raise dopo il flop stringe il range più di una puntata. Prima di chiamare rifai il conto da capo, prezzo compreso.',
          'Per chiamare con un draw usa le pot odds, come in “Matematica”.',
          'Foldare una mano discreta è normale. Averci già messo tante fiches non è un motivo per chiamare.',
        ] },
      ],
      exercise: whatNow('post-es-difesa', 'Hai top pair con K-J. Bruno, che non conosci, ha puntato metà piatto al flop, al turn e adesso al river. Che cosa fai?', againstBruno('Kh Jd', LINE, 'b6 c b12 c b24'), ['fold', 'call'],
        ({ numbers }) => `Il call costa ${numbers.call} e, rake compreso, ti serve ${share(numbers.required! * 100)} di equity. Contro le mani che il coach suppone hai ${share(numbers.equity * 100)}: a volte perdi, ma il prezzo è buono. Contro qualcuno che punta solo con mani fortissime sarebbe un fold.`),
    },
  ],
  quiz: [
    {
      id: 'post-q-asciutto', kind: 'choice', prompt: 'Hai A-A. Su quale di questi flop puoi stare più tranquillo?',
      scene: { rows: forAces.map(({ board }, i) => ({ label: `Flop ${'ABC'[i]}`, cards: board })) }, options: ['Flop A', 'Flop B', 'Flop C'], answer: calmest,
      why: 'K-7-2 di tre semi diversi non lascia né scale né colori vicini. Sugli altri due molte carte del turn possono batterti, e qualcuno potrebbe averlo già fatto.',
    },
    {
      id: 'post-q-scala', kind: 'choice', prompt: `Il flop è ${wet.name}. Chi ha già una scala?`, scene: { rows: [{ label: 'Flop', cards: wet.board }] },
      options: ['Chi ha A-9', 'Chi ha J-10', 'Chi ha 10-7'], answer: ['A9o', 'JTo', 'T7o'].indexOf(straights[0]), why: '6-7-8-9-10. Con J-10 manca il 7: è solo un draw.',
    },
    amount('post-q-tris', 'Il flop è 8♣ 8♦ 3♠. Quante combinazioni di 8-7 può avere un avversario?', left('87s, 87o', '8c 8d 3s'), 'combinazioni', 'Restano due 8 e quattro 7: 2 × 4 = 8. Prima del flop erano 16.',
      { rows: [{ label: 'Flop', cards: parseCards('8c 8d 3s') }] }),
    {
      id: 'post-q-linea', kind: 'order', prompt: `Il board è ${showCards(parseCards(LINE))}. Metti le mosse di Bruno in ordine, da quella che gli lascia più mani possibili a quella che ne lascia meno, secondo le ipotesi del coach.`,
      items: ([['Punta al flop', 'b6'], ['Punta al flop e al turn', 'b6 c b12'], ['Punta su tutte le street', 'b6 c b12 c b24'], ['Check al flop', 'k']] as const)
        .map(([name, script]) => ({ name, combos: line('Jh Jd', script).assumptions[0].combos })).sort((a, b) => b.combos - a.combos).map(({ name }) => name),
      why: 'Ogni puntata toglie mani deboli. Più uno insiste, più il suo range è forte.',
    },
    amount('post-q-bluff-piatto', 'Il piatto è di 20 fiches e ne punti 20 in bluff. Quante volte deve foldare l’altro, almeno, perché tu vada in pari? Ignora il rake.', whole(foldsNeeded(20, 20)), '%', '20 / (20 + 20) = 50%.'),
    amount('post-q-bluff-piccolo', 'Il piatto è di 30 fiches e ne punti 10 in bluff. Quante volte deve foldare l’altro, almeno, perché tu vada in pari? Ignora il rake.', whole(foldsNeeded(30, 10)), '%', '10 / (30 + 10) = 25%. Rischi poco, quindi può fallire tre volte su quattro.'),
    amount('post-q-due-avversari', 'Fai una c-bet contro due avversari. Ognuno folda il 60% delle volte, senza influenzarsi. Quante volte foldano tutti e due?', whole(0.6 * 0.6), '%', '0,6 × 0,6 = 0,36. Contro uno solo sarebbe il 60%: ogni avversario in più rende il bluff molto più difficile.'),
    whatNow('post-q-tre', 'Hai aperto dal cutoff e ti hanno chiamato in due. Il flop non ti ha dato niente e Bruno fa check. Che cosa fai?', table(1, 'Ah Qd', 'Kc 8d 3s', 'f f r6 c f c k'), ['bet', 'check'],
      () => 'Non hai né un punto né un draw, e devono foldare in due. Basta che uno abbia una coppia. Contro uno solo la puntata sarebbe stata più ragionevole.'),
    {
      id: 'post-q-valore', kind: 'choice', prompt: 'Quando una puntata è per valore?',
      options: ['Quando pensi di essere davanti a tutte le mani possibili', 'Quando possono chiamarti abbastanza mani peggiori della tua', 'Quando vuoi che foldino tutti'], answer: 1,
      why: 'Conta solo chi chiama. Puoi essere davanti e non avere nessuno che ti paghi, oppure perdere a volte e guadagnare lo stesso in media.',
    },
    whatNow('post-q-river', 'Hai top pair con il kicker più alto. Bruno ha chiamato due puntate e al river fa check. Che cosa fai?', againstBruno('Ah Kd', LINE, 'k b6 c k b12 c k'), ['bet', 'check'],
      ({ numbers }) => `Chiamano tanti K con un kicker peggiore. Contro tutte le mani che può avere hai ${share(numbers.equity * 100)} di equity: a volte ti battono doppie coppie e set, ma molto meno spesso.`),
    {
      id: 'post-q-showdown', kind: 'choice', prompt: 'Sei al river con una coppia media. Pensi di battere le mani deboli e di perdere contro quelle forti. Bruno fa check. Perché il check è meglio di una puntata?',
      options: ['Perché al river non si può bluffare', 'Perché se punti foldano le mani che batti e chiamano quelle che ti battono', 'Perché con una coppia non si punta mai'], answer: 1,
      why: 'La mano vale abbastanza per lo showdown, non per farsi pagare. Con il check la scopri gratis.',
    },
    amount('post-q-river-mancato', 'Al river il tuo draw non è arrivato. Nel piatto ci sono 40 fiches e pensi di puntarne 20. Quante volte deve foldare l’altro, almeno, perché tu vada in pari? Ignora il rake. Arrotonda al punto intero: uno scarto di 1 va bene.', whole(foldsNeeded(40, 20)), '%', '20 / (40 + 20) = 33,3%. Al river non ci sono più carte: se chiama hai perso, quindi è un bluff puro.'),
    {
      id: 'post-q-semibluff', kind: 'choice', prompt: 'Qual è il vantaggio di un semi-bluff rispetto a un bluff?',
      options: ['Puoi vincere anche se ti chiamano', 'Gli altri foldano più spesso', 'Costa meno fiches'], answer: 0, why: 'Con un draw hai due modi di vincere: foldano subito, oppure chiudi il punto dopo.',
    },
    amount('post-q-cresce', 'Al turn il piatto è di 10 fiches. Punti tutto il piatto al turn e poi al river, e uno solo ti chiama. Quanto c’è nel piatto alla fine?', growing(10, 1, 2).at(-1)!, 'fiches', 'Turn: 10 + 10 + 10 = 30. River: 30 + 30 + 30 = 90. Ogni puntata di tutto il piatto lo triplica.'),
    {
      id: 'post-q-importo', kind: 'choice', prompt: 'Punti due terzi del piatto quando hai un punto forte e un quarto quando bluffi. Che cosa succede contro chi sta attento?',
      options: ['Ti chiama quando bluffi e folda quando sei forte', 'Niente, se gli importi sono piccoli', 'Folda sempre'], answer: 0, why: 'L’importo dice che mano hai. Scegli guardando il board, e usa lo stesso con mani forti e bluff.',
    },
    whatNow('post-q-jj', 'Hai J-J. Bruno, che non conosci, punta metà piatto per la terza volta di fila. Che cosa fai?', againstBruno('Jh Jd', LINE, 'b6 c b12 c b24'), ['call', 'fold'],
      ({ numbers }) => `Ti serve ${share(numbers.required! * 100)}, ma su questo board non c’erano draw: chi punta tre volte di solito ha almeno un K. Al flop il call andava bene, adesso no.`),
    whatNow('post-q-9', 'Al flop hai la seconda coppia con A-9 e Bruno, che non conosci, punta metà piatto. Che cosa fai?', againstBruno('Ah 9d', 'Kc 9s 4h', 'b6'), ['fold', 'call'],
      ({ numbers }) => `Ti serve ${share(numbers.required! * 100)} e contro le mani che punterebbero hai ${share(numbers.equity * 100)}. Una puntata sola non basta a farti foldare: se insiste, ci ripensi.`),
    {
      id: 'post-q-investito', kind: 'choice', prompt: 'Hai già messo 60 fiches nel piatto e al river pensi di essere quasi sempre battuto. Quanto contano quelle 60 fiches?',
      options: ['Molto: foldare vuol dire perderle', 'Contano solo se sono più di metà del tuo stack', 'Niente: conta solo quanto costa il call e quante volte vinci'], answer: 2, why: 'Sono del piatto, non più tue. Il call si decide da adesso in poi: prezzo contro equity.',
    },
  ],
}

function outsRank(hands: string[], board: Card[]): number {
  const outs = hands.map((hand) => straightOrFlush(parseCards(hand) as Combo, board))
  return outs.indexOf(Math.max(...outs))
}
