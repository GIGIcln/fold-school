import { FOLDS_TO_CBET, PROFILE_IDS, PROFILES, type ProfileId } from '../bots/profiles.ts'
import { share } from '../coach/assume.ts'
import { combinations, foldsNeeded } from '../math/odds.ts'
import { ENOUGH_HANDS } from '../table/observe.ts'
import type { Exercise, Lesson } from './exercises.ts'
import { pct } from './numbers.ts'
import { againstBruno, BRUNO, coach, table, whatNow } from './spots.ts'

const LINE = 'Kc 9s 4h 2d 7c'
const threeBets = (hole: string) => againstBruno(hole, LINE, 'b6 c b12 c b24')
/** Il mio J-J contro tre puntate di fila, secondo chi le fa. */
const jacks = (profile: ProfileId) => share(coach(threeBets('Jh Jd'), { [BRUNO]: profile }).advice.numbers.equity * 100)
const utgRaise = (hole: string) => table(0, hole, '', 'r6 f f')
const CARLA = 3
const ADA = 1

const profileLine = (id: ProfileId, type: string) => {
  const { name, enters, raises, after } = PROFILES[id]
  return `**${name}**, ${type}: entra in ${enters[0]}-${enters[1]} mani su 100 e rilancia con ${raises[0]}-${raises[1]}. Dopo il flop ${after}.`
}
const needed = foldsNeeded(1, 0.5)
const center = (id: ProfileId) => (PROFILES[id].enters[0] + PROFILES[id].enters[1]) / 200

/** Probabilità di entrare in un certo numero di mani su `hands`. */
const exactly = (hands: number, rate: number, times: number) => combinations(hands, times) * rate ** times * (1 - rate) ** (hands - times)
const atLeast = (hands: number, rate: number, times: number) => Array.from({ length: hands - times + 1 }, (_, i) => exactly(hands, rate, times + i)).reduce((a, b) => a + b, 0)
/** Quante mani su `hands` gioca di solito: una volta su venti di meno, una su venti di più. */
function usually(hands: number, rate: number): string {
  let sum = 0
  let low = -1
  for (let times = 0; ; times++) {
    sum += exactly(hands, rate, times)
    if (low < 0 && sum > 0.05) low = times
    if (sum >= 0.95) return `da ${low} a ${times}`
  }
}
const spread = (hands: number) => `**In ${hands} mani:** la roccia ne gioca di solito ${usually(hands, center('roccia'))}, il solido ${usually(hands, center('solido'))}, la calling station ${usually(hands, center('station'))}.`

const names = PROFILE_IDS.map((id) => PROFILES[id].name)
const within = (value: number, [low, high]: [number, number]) => value >= low && value <= high
/** Quale profilo sta in questi numeri? */
const who = (id: string, entered: number, raised: number, why: string): Exercise => ({
  id, kind: 'choice', prompt: `In 100 mani un avversario è entrato ${entered} volte e ha rilanciato ${raised}. A quale profilo assomiglia di più?`, options: names,
  answer: PROFILE_IDS.findIndex((profile) => within(entered, PROFILES[profile].enters) && within(raised, PROFILES[profile].raises)),
  why,
})

export const AVVERSARI: Lesson = {
  id: 'avversari',
  title: 'Avversari',
  summary: 'Riconoscere chi hai davanti e cambiare gioco di conseguenza.',
  steps: [
    {
      id: 'avv-assi',
      title: 'Due domande su ogni giocatore',
      body: [
        { p: 'Le lezioni fatte finora danno un gioco che va bene contro uno sconosciuto. Ma le stesse carte vanno giocate in modo diverso secondo chi hai davanti. Per inquadrarlo bastano due domande.' },
        { p: '**Quante mani gioca?** Chi ne gioca poche si dice [[tight]], chi ne gioca molte [[loose]].' },
        { p: '**Come le gioca?** Chi di solito fa check e call è **passivo**, chi punta e rilancia è **aggressivo**.' },
        { p: 'Si vede tutto prima del flop, senza conoscere le carte:' },
        { list: ['conta quante volte **entra** nel piatto per scelta, con un call o un raise. I bui non contano;', 'conta quante volte **rilancia**.'] },
        { p: 'Se i due numeri sono vicini, quando gioca quasi sempre rilancia: è aggressivo. Se entra spesso e rilancia di rado, è passivo.' },
      ],
      exercise: {
        id: 'avv-es-assi', kind: 'choice', prompt: 'Dino entra in 50 mani su 100 e ne rilancia 4. Come lo descrivi?',
        options: ['Tight e aggressivo', 'Loose e aggressivo', 'Loose e passivo'], answer: 2, why: 'Gioca una mano su due, quindi è loose. Rilancia solo 4 volte su 50, quindi è passivo.',
      },
    },
    {
      id: 'avv-profili',
      title: 'I quattro profili del tavolo',
      body: [
        { p: 'Incrociando le due domande vengono fuori i quattro tipi che trovi al tavolo di questa app: roccia, [[calling station]], solido e maniaco. In 6 posti giocano così:' },
        { list: [
          profileLine('roccia', 'tight e piuttosto passiva'),
          profileLine('station', 'loose e passiva'),
          profileLine('solido', 'abbastanza tight e aggressivo'),
          profileLine('maniaco', 'loose e aggressivo'),
        ] },
        { p: '**Sono caricature.** Gli intervalli li abbiamo scelti noi per renderli riconoscibili: non sono statistiche di giocatori veri. Le persone stanno in mezzo, cambiano durante la serata e a volte ti sorprendono.' },
        { p: 'Servono a imparare il metodo: guardo quanto entra, guardo quanto rilancia, faccio un’ipotesi, la correggo.' },
      ],
      exercise: who('avv-es-profili', 12, 6, 'Gioca pochissimo e rilancia la metà delle volte in cui entra. Un solido entrerebbe circa il doppio.'),
    },
    {
      id: 'avv-roccia',
      title: 'Contro la roccia',
      body: [
        { p: 'La roccia aspetta le carte buone. Quando mette fiches, le ha. Quindi: **credile.**' },
        { list: [
          '**Se rilancia o insiste, folda di più.** Anche mani che contro altri chiameresti.',
          '**Se fa check, prendi il piatto più spesso.** Di solito non ha niente e folda.',
          '**Punta per valore con meno mani.** Se ti chiama, ha qualcosa: una coppia media non basta.',
        ] },
        { p: `Al nostro tavolo si può misurare. Apri dal bottone, chiama solo la roccia dal big blind, il flop arriva e fa check: a una puntata di metà piatto folda circa ${FOLDS_TO_CBET.roccia} volte su 100. Dalla lezione “Postflop” sai che un bluff così va in pari già se folda il ${pct(needed, 0)} delle volte.` },
        { p: 'E se è lei a insistere? In “Postflop” K-J era un call contro uno sconosciuto che puntava tre volte. Rifai la stessa mano contro una roccia.' },
      ],
      exercise: whatNow('avv-es-roccia', 'Hai top pair con K-J. Bruno è una roccia e ha puntato metà piatto al flop, al turn e adesso al river. Che cosa fai?', threeBets('Kh Jd'), ['fold', 'call'],
        () => 'Contro uno sconosciuto era un call. Per una roccia che punta tre volte il coach suppone solo un set o la doppia coppia K-9: ti battono tutte.', { [BRUNO]: 'roccia' }),
    },
    {
      id: 'avv-station',
      title: 'Contro la calling station',
      body: [
        { p: 'La [[calling station]] vuole vedere come va a finire. Chiama con qualsiasi coppia, con qualsiasi draw, a volte con niente. Quindi: **punta le mani buone, non bluffare.**' },
        { list: [
          '**Punta per valore con più mani, e su più street.** Ti chiama anche con mani molto peggiori.',
          `**Lascia stare i bluff.** Al nostro tavolo, nella stessa situazione di prima, folda solo ${FOLDS_TO_CBET.station} volte su 100.`,
          '**Se punta o rilancia lei, attento.** Lo fa di rado: di solito ha un punto forte.',
        ] },
        { p: 'È l’avversario da cui si guadagna di più, ed è anche quello che fa più arrabbiare, perché ogni tanto chiama male e vince. Va bene così: se chiama troppo, nel lungo periodo ti paga.' },
      ],
      exercise: whatNow('avv-es-station', 'Hai top pair con K-10. Bruno è una calling station, ha chiamato due puntate e al river fa check. Che cosa fai?', againstBruno('Kh Td', 'Tc 6d 2s 9h 4c', 'k b6 c k b12 c k'), ['check', 'bet'],
        ({ numbers }) => `Contro tutte le mani con cui è arrivata fin qui hai ${share(numbers.equity * 100)} di equity, e chiama anche con coppie più basse. Contro una roccia, con le stesse carte, la prima scelta sarebbe check.`, { [BRUNO]: 'station' }),
    },
    {
      id: 'avv-maniaco',
      title: 'Contro il maniaco',
      body: [
        { p: 'Il maniaco punta e rilancia con quasi tutto. Il suo range è così largo che una coppia discreta contro di lui è spesso una buona mano. Quindi: **chiama di più, e lascialo puntare.**' },
        { list: [
          `**Folda meno.** Con J-J su K♣ 9♠ 4♥ 2♦ 7♣, contro tre puntate di metà piatto, il coach ti dà ${jacks('maniaco')} di equity se le fa un maniaco, ${jacks('solido')} se le fa un solido.`,
          '**Rilancia per valore con più mani**, anche prima del flop: spesso ti chiama con carte peggiori.',
          '**Preparati ai piatti grandi.** Avrai ragione più spesso, ma con molte oscillazioni. Se non ti senti a tuo agio, aspetta mani migliori.',
        ] },
        { p: `Al nostro tavolo c’è una sorpresa: alla puntata di metà piatto al flop il maniaco folda circa ${FOLDS_TO_CBET.maniaco} volte su 100, più della roccia. Entra con tante carte brutte, e quando il flop non lo aiuta molla. Con un maniaco vero può andare diversamente: guarda che cosa fa, non come lo chiami.` },
      ],
      exercise: whatNow('avv-es-maniaco', 'Hai J-J. Bruno è un maniaco e ha puntato metà piatto al flop, al turn e adesso al river. Che cosa fai?', threeBets('Jh Jd'), ['fold', 'call'],
        ({ numbers }) => `Ti serve ${share(numbers.required! * 100)} di equity e contro le sue mani hai ${share(numbers.equity * 100)}. Contro uno sconosciuto le stesse carte erano un fold: è cambiato solo chi punta.`, { [BRUNO]: 'maniaco' }),
    },
    {
      id: 'avv-solido',
      title: 'Solidi e sconosciuti',
      body: [
        { p: 'Il solido gioca più o meno come hai imparato tu: poche mani, spesso rilanciando, con qualche bluff. Contro di lui non c’è una mossa speciale. **Usa le tabelle, i prezzi e le regole delle lezioni scorse**, ed evita i piatti grandi con mani così così.' },
        { p: 'Fai lo stesso con chi non conosci. È quello che fa il coach quando i profili sono nascosti: suppone un avversario ragionevole, e non ti dice che cosa cambierebbe.' },
        { p: 'Il vantaggio contro un tavolo di solidi è poco, e il rake si paga lo stesso. **Se puoi scegliere, gioca dove gli altri sbagliano di più.**' },
        { p: 'E ricorda che anche gli altri guardano te. Se foldi per un’ora, i tuoi raise faranno più paura; se hai appena mostrato un bluff, ti chiameranno di più. I bot di questa app invece non si adattano a te.' },
      ],
      exercise: whatNow('avv-es-solido', 'Carla è un solido e apre da UTG a 6. Tu sei al bottone con K-Q offsuit. Che cosa fai?', utgRaise('Kc Qd'), ['fold', 'call'],
        ({ numbers }) => `È la decisione che prenderesti contro uno sconosciuto: K-Q sta tra le mani con cui si apre da UTG, e hai ${share(numbers.equity * 100)} di equity. Contro il range stretto di una roccia sarebbe un fold.`, { [CARLA]: 'solido' }),
    },
    {
      id: 'avv-quante',
      title: 'Quante mani servono',
      body: [
        { p: 'I conteggi sono una stima, e con poche mani ingannano. Un giocatore normale può ricevere quattro mani buone di fila, o nessuna per mezz’ora.' },
        { p: 'Ecco quante mani giocano i nostri profili nove volte su dieci, se ognuno entra al centro del suo intervallo:' },
        { list: [spread(ENOUGH_HANDS), spread(60), spread(200)] },
        { p: `Con ${ENOUGH_HANDS} mani distingui una calling station da una roccia, ma non una roccia da un solido. Con 60 si toccano ancora un po’. Per questo il tavolo avvisa finché le mani sono meno di ${ENOUGH_HANDS}.` },
        { p: 'Per imparare più in fretta:' },
        { list: [
          '**guarda gli showdown.** Con che mano ha rilanciato? Con che mano ha chiamato tre puntate? Una sola mano mostrata può dire più di venti fold;',
          '**osserva quando non giochi.** Dopo un fold non hai altro da fare;',
          '**tieni l’ipotesi leggera.** Se quello che vedi non torna, cambiala.',
        ] },
      ],
      exercise: {
        id: 'avv-es-quante', kind: 'choice', prompt: 'Dopo 10 mani Ada è entrata 4 volte. Che cosa concludi?',
        options: ['È loose: il 40% è molto', 'Quasi niente: è troppo presto', 'È una calling station'], answer: 1,
        why: `Anche un solido, che entra ${Math.round(center('solido') * 100)} volte su 100, gioca almeno 4 mani su 10 ${share(atLeast(10, center('solido'), 4) * 100)} delle volte. Per ora trattala come una sconosciuta.`,
      },
    },
    {
      id: 'avv-tell',
      title: 'I tell',
      body: [
        { p: 'Un [[tell]] è un segnale involontario: uno sguardo, una mano che trema, un modo di mettere le fiches. Nei film decidono la partita. Nella realtà ne sappiamo poco.' },
        { p: 'Uno studio nato alla Stanford University, del 2013, ha mostrato a persone non esperte 20 video di meno di due secondi, presi dalle World Series of Poker del 2009. Dovevano dire quanto era buona la mano di chi puntava:' },
        { list: ['guardando **solo il viso** andavano peggio che tirando a caso;', 'guardando **solo le braccia** andavano meglio del caso. I movimenti sciolti accompagnavano le mani più forti.'] },
        { p: 'È interessante, ma **è un solo studio, con pochi video**. Non dice se funziona al tuo tavolo, con i tuoi avversari, mentre giochi, né se fa vincere fiches. Noi ne abbiamo letto un resoconto, non l’articolo originale.' },
        { p: 'Le puntate invece le vedi sempre, si possono contare e costano fiches a chi le fa. Quindi, in quest’ordine:' },
        { list: [
          '**quanto e quando punta**, e con quali mani arriva allo showdown;',
          '**se cambia abitudine:** uno che chiacchiera e all’improvviso tace. Che cosa vuol dire per lui lo scopri solo allo showdown;',
          '**il gesto singolo**, solo per una decisione già al limite.',
        ] },
        { p: 'Più che cercare i tell degli altri, **togli i tuoi**: guarda le carte sempre allo stesso modo, prenditi sempre lo stesso tempo, metti le fiches sempre con lo stesso gesto.' },
      ],
      exercise: {
        id: 'avv-es-tell', kind: 'choice', prompt: 'Una roccia rilancia al river, ma ti sembra nervosa. Hai solo una coppia. A che cosa dai più peso?',
        options: ['Al nervosismo: è di sicuro un bluff', 'Al viso: è la parte più affidabile', 'Al raise: una roccia lo fa quasi solo con mani forti'], answer: 2,
        why: 'Come gioca l’hai visto per tante mani, il nervosismo lo stai interpretando adesso. E potrebbe tremare proprio perché ha una mano fortissima.',
      },
    },
  ],
  quiz: [
    who('avv-q-chi-station', 54, 5, 'Entra in più di metà delle mani e quasi mai rilanciando: chiama e basta.'),
    who('avv-q-chi-solido', 22, 18, 'Sceglie le mani e quando entra quasi sempre rilancia.'),
    who('avv-q-chi-maniaco', 66, 44, 'Gioca due mani su tre e ne rilancia quasi metà.'),
    {
      id: 'avv-q-ordine', kind: 'order', prompt: 'Metti i quattro profili in ordine, da quello che entra in meno mani a quello che ne gioca di più.',
      items: [...PROFILE_IDS].sort((a, b) => center(a) - center(b)).map((id) => PROFILES[id].name), why: 'Roccia e solido sono tight, calling station e maniaco sono loose. A distinguere gli ultimi due è soprattutto quanto rilanciano.',
    },
    whatNow('avv-q-aj-roccia', 'Carla è una roccia e apre da UTG a 6. Tu sei al bottone con A-J offsuit. Che cosa fai?', utgRaise('As Jd'), ['fold', 'call'],
      ({ numbers }) => `La sua tabella è molto più stretta del normale: hai solo ${share(numbers.equity * 100)} di equity. A-K, A-Q e tutte le coppie da 8-8 in su partono davanti.`, { [CARLA]: 'roccia' }),
    whatNow('avv-q-at-maniaco', 'Carla è un maniaco e apre da UTG a 6. Tu sei al bottone con A-10 offsuit. Che cosa fai?', utgRaise('Ac Td'), ['fold', 'call'],
      ({ numbers }) => `Contro uno sconosciuto sarebbe un fold. Un maniaco però rilancia con quasi metà delle mani, e contro quelle hai ${share(numbers.equity * 100)} di equity.`, { [CARLA]: 'maniaco' }),
    whatNow('avv-q-tt-roccia', 'Hai aperto dal cutoff con 10-10 e Ada, una roccia, dal bottone fa 3-bet a 18. Che cosa fai?', table(1, 'Ts Th', '', 'f f r6 r18 f f'), ['call', 'fold'],
      ({ numbers }) => `Per la 3-bet di una roccia il coach suppone solo J-J, Q-Q, K-K e A-A, tutte coppie più alte della tua. Contro quelle mani hai ${share(numbers.equity * 100)} di equity e te ne serve ${share(numbers.required! * 100)}.`, { [ADA]: 'roccia' }),
    whatNow('avv-q-aq-maniaco', 'Hai aperto dal cutoff con A-Q e Ada, un maniaco, dal bottone fa 3-bet a 18. Che cosa fai?', table(1, 'As Qd', '', 'f f r6 r18 f f'), ['fold', 'call'],
      ({ numbers }) => `Un maniaco fa 3-bet anche con mani peggiori della tua: hai ${share(numbers.equity * 100)} di equity e te ne serve ${share(numbers.required! * 100)}. Contro una roccia sarebbe un fold.`, { [ADA]: 'maniaco' }),
    whatNow('avv-q-station-punta', 'Hai la seconda coppia con A-10. Bruno è una calling station: ha solo chiamato fino al turn, e al river punta lui metà piatto. Che cosa fai?', againstBruno('Ah Td', 'Tc 6d 2s Kh 4c', 'k b6 c k k b12'), ['call', 'fold'],
      ({ numbers }) => `Una station punta di rado, e quando lo fa di solito ha un punto forte. Contro quelle mani hai ${share(numbers.equity * 100)} di equity, e te ne serve ${share(numbers.required! * 100)}.`, { [BRUNO]: 'station' }),
    whatNow('avv-q-a9-maniaco', 'Hai la seconda coppia con A-9. Bruno è un maniaco: ha puntato al turn e adesso di nuovo al river. Che cosa fai?', againstBruno('Ah 9d', LINE, 'k k b6 c b17'), ['call', 'fold'],
      ({ numbers }) => `Contro il suo range hai ${share(numbers.equity * 100)} di equity e te ne serve ${share(numbers.required! * 100)}. Contro uno sconosciuto sarebbe un fold.`, { [BRUNO]: 'maniaco' }),
    whatNow('avv-q-kj-station', 'Hai top pair con K-J. Bruno è una calling station, ha chiamato due puntate e al river fa check. Che cosa fai?', againstBruno('Kh Jd', LINE, 'k b6 c k b12 c k'), ['bet', 'check'],
      () => 'Ti chiama con tanti K peggiori e anche con coppie più basse. Contro di lei una terza puntata per valore è quasi obbligatoria.', { [BRUNO]: 'station' }),
    {
      id: 'avv-q-bluff', kind: 'choice', prompt: `Al flop vuoi puntare metà piatto senza niente in mano: va in pari se l’altro folda il ${pct(needed, 0)} delle volte. Contro quale profilo del nostro tavolo ci perdi?`,
      options: ['Roccia', 'Solido', 'Calling station'], answer: (['roccia', 'solido', 'station'] as const).findIndex((id) => FOLDS_TO_CBET[id] / 100 < needed),
      why: `La station folda circa ${FOLDS_TO_CBET.station} volte su 100, il solido ${FOLDS_TO_CBET.solido}, la roccia ${FOLDS_TO_CBET.roccia}.`,
    },
    {
      id: 'avv-q-sconosciuto', kind: 'choice', prompt: 'Ti siedi a un tavolo nuovo e non conosci nessuno. Come giochi?',
      options: ['Bluffo molto, per farmi rispettare', 'Con le tabelle e le regole di base, finché non vedo come giocano', 'Suppongo che siano tutti maniaci'], answer: 1, why: 'Senza informazioni conviene un gioco che va bene contro tutti. Le correzioni arrivano dopo, una alla volta.',
    },
    {
      id: 'avv-q-venti', kind: 'choice', prompt: 'In 20 mani Dino è entrato 3 volte. È una roccia?',
      options: ['Forse, ma potrebbe anche essere un solido', 'Sì, il 15% è un valore da roccia', 'No, una roccia non entra mai'], answer: 0, why: `In 20 mani un solido ne gioca di solito ${usually(20, center('solido'))}: 3 ci sta. Per distinguerli ne servono molte di più.`,
    },
    {
      id: 'avv-q-showdown', kind: 'choice', prompt: 'Allo showdown Elsa mostra 9-5 offsuit: aveva fatto raise da UTG. Che cosa hai imparato?',
      options: ['Niente, è una mano sola', 'Che bluffa sempre', 'Che il suo range è più largo di quanto pensavi'], answer: 2, why: 'Nessuna tabella apre 9-5 da UTG. Non sai ancora quanto spesso lo fa, ma d’ora in poi nel suo range mettici anche mani così.',
    },
    {
      id: 'avv-q-studio', kind: 'choice', prompt: 'Nello studio della lezione, che cosa aiutava a indovinare quanto era buona una mano?',
      options: ['Il viso', 'I movimenti delle braccia', 'Tutti e due allo stesso modo'], answer: 1, why: 'Con il solo viso si indovinava peggio del caso. Resta un solo studio, con 20 video: non è una regola su cui giocarsi lo stack.',
    },
    {
      id: 'avv-q-miei', kind: 'choice', prompt: 'Qual è il modo più utile di usare quello che sai sui tell?',
      options: ['Fissare gli altri per trovare un segnale', 'Fingere di essere nervoso con le mani forti', 'Fare sempre gli stessi gesti, con gli stessi tempi'], answer: 2, why: 'I tuoi gesti li controlli, quelli degli altri li interpreti. Fingere ti distrae, e non sai che cosa capiranno.',
    },
    {
      id: 'avv-q-arrabbiato', kind: 'choice', prompt: 'Una calling station chiama tre puntate con una coppia di 4 e ti batte al river. Che cosa cambi?',
      options: ['Niente: continuo a puntare le mani buone', 'Smetto di puntare contro di lei', 'La prossima volta la bluffo'], answer: 0, why: 'È proprio il suo errore a farti guadagnare: con quei call di solito perde. Una mano andata male non lo cambia.',
    },
  ],
}
