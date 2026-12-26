import { takeRake } from '../engine/rake.ts'
import { viewFor } from '../engine/view.ts'
import { BLINDS, BUY_IN, RAKE } from '../table/session.ts'
import type { Exercise, Lesson } from './exercises.ts'
import { num } from './numbers.ts'
import { table } from './spots.ts'

const amount = (id: string, prompt: string, answer: number, unit: string, why: string, scene?: Exercise['scene']): Exercise =>
  ({ id, kind: 'number', prompt, answer, unit, why, scene })

// Buy-in in big blind
const HERE = BUY_IN / BLINDS.bigBlind
const depth = (money: number, bigBlind: number) => money / bigBlind
const MENDRISIO = { bigBlind: 5, min: 200, max: 1000 }

// Rake: il massimo di Sanremo si ricava da un esempio del suo regolamento, la soglia è scritta
const SANREMO = { percent: 5, cap: 30 }
const FREE_BELOW = 60
const sanremo = (pot: number) => (pot < FREE_BELOW ? 0 : takeRake([{ amount: pot, split: false }], SANREMO)[0])
const taken = (pot: number, cap: number) => takeRake([{ amount: pot, split: false }], { percent: 5, cap })[0]

// PokerStars.it, dicembre 2026. Il suo rake non si arrotonda all'euro, quindi non passa da `takeRake`.
const ONLINE = { percent: 5.5, bigBlind: 2, cap: 3.5 }
const ONLINE_LOW = { bigBlind: 0.02, cap: 2 }
const onlineRake = (pot: number) => Math.min((pot * ONLINE.percent) / 100, ONLINE.cap)
const onlinePot = 100

/** La regola del 50% di Sanremo: quanto vale una puntata più alta del call, senza annuncio, che non arriva al raise minimo. */
export const halfRule = (call: number, minRaise: number, put: number): number => (put >= call + (minRaise - call) / 2 ? minRaise : call)

/** Al flop, dopo il bet di Ada e il raise di Bruno, tocca a me. */
function raised(bet: number, to: number) {
  const view = viewFor(table(0, 'Qh Jh', 'Kc 9s 4h', `f f f r5 c c b${bet} r${to}`), 0)
  return { bet, to, view, min: view.legal!.raise!.min }
}
const lesson = raised(10, 30)
const half = lesson.to + (lesson.min - lesson.to) / 2
const [tooLow, enough] = [half - 4, half + 5]
const quizHalf = raised(20, 50)
const QUIZ_PUT = 70

export const CASINO: Lesson = {
  id: 'casino',
  title: 'Casinò dal vivo',
  summary: 'Sedersi, comprare le fiches, puntare senza equivoci e sapere che cosa chiedere alla sala.',
  steps: [
    {
      id: 'cas-sedersi',
      title: 'Arrivare e sedersi',
      body: [
        { p: 'Le carte e i punti sono quelli che conosci. Di nuovo ci sono una sala, delle persone e un regolamento. **Ogni sala ha il suo**, e può cambiarlo.' },
        { p: 'Gli esempi di questa lezione vengono quasi tutti dal regolamento del Casinò di Sanremo del febbraio 2020. Servono a capire che cosa ti può capitare: prima di giocare, chiedi come funziona dove sei.' },
        { list: [
          '**Chiedi del [[cash game]] di Texas Hold’em.** Molti casinò offrono l’[[Ultimate Texas Hold’em]]: il nome è simile, ma è un altro gioco, contro il banco.',
          '**Mettiti in lista.** Il posto lo assegna il responsabile dei tavoli, il [[floor]]. A Sanremo, se ti chiamano e non rispondi, finisci in fondo alla lista.',
          '**Siediti e compra le fiches**, al tavolo o alla cassa: dipende dalla sala. Le banconote non si giocano.',
          '**Aspetta il tuo big blind.** A Sanremo puoi anche entrare subito, pagando una cifra pari al big blind, ma non se ti siedi tra il bottone e il big blind. Aspettare non costa niente, e intanto guardi come giocano gli altri.',
        ] },
      ],
      exercise: {
        id: 'cas-es-sedersi', kind: 'order', prompt: 'Sei appena arrivato in sala. Metti in ordine quello che fai.',
        items: ['Chiedi quali tavoli cash ci sono', 'Ti fai mettere in lista', 'Ti siedi quando chiamano il tuo nome', 'Giochi quando arriva il tuo big blind'],
        why: 'Prima si chiede, poi ci si siede. E le prime mani guardate da fuori sono informazioni gratis.',
      },
    },
    {
      id: 'cas-buy-in',
      title: 'Quante fiches comprare',
      body: [
        { p: 'Un tavolo si chiama con i suoi bui: “2/5” vuol dire small blind 2 e big blind 5. La sala stabilisce un [[buy-in]] minimo e spesso uno massimo.' },
        { p: `Le cifre da sole ingannano: **conta in big blind.** Al tavolo di questa app ti siedi con ${BUY_IN} fiches e il big blind è ${BLINDS.bigBlind}, quindi hai ${HERE} big blind. Per averne altrettanti a un 2/5 servono ${HERE} × 5 = ${num(HERE * 5)} €.` },
        { p: `Un esempio: nel 2023, a un tavolo di poker 2/5 del casinò di Mendrisio, ci si sedeva con una cifra tra ${MENDRISIO.min} e ${num(MENDRISIO.max)} €, cioè tra ${depth(MENDRISIO.min, MENDRISIO.bigBlind)} e ${depth(MENDRISIO.max, MENDRISIO.bigBlind)} big blind. Il volantino da cui viene riporta la sigla di un’altra variante del poker: prendilo solo come esempio di conto. A fine novembre 2026 ha chiuso la sala da poker, non il casinò.` },
        { p: 'Tre regole scritte nel regolamento di Sanremo del 2020:' },
        { list: [
          'giochi solo con le fiches che avevi davanti all’inizio della mano. Puoi aggiungerne **tra una mano e l’altra**, avvisando il dealer;',
          'le fiches stanno sul tavolo, in vista, con quelle di valore più alto davanti;',
          'non puoi metterne via una parte per proteggere una vincita. Se vuoi tenerla, ti alzi con tutto.',
        ] },
      ],
      exercise: amount('cas-es-buy-in', `Vuoi sederti a un tavolo 1/3 con la stessa profondità del tavolo di questa app, ${HERE} big blind. Quanti euro ti servono?`, HERE * 3, '€',
        `Il big blind è 3: ${HERE} × 3 = ${HERE * 3}.`),
    },
    {
      id: 'cas-dealer',
      title: 'Il dealer e il floor',
      body: [
        { p: 'Il [[dealer]] dà le carte, raccoglie le puntate, dice a chi tocca e consegna il piatto. Non gioca contro di te e non ha interesse a farti perdere.' },
        { p: 'Se c’è un dubbio o una lite, decide il floor. Chiamarlo è normale, non è un’accusa: basta chiedere al dealer.' },
        { list: [
          '**Hai visto un errore? Dillo subito.** Nel regolamento di Sanremo del 2020 una decisione su un piatto si può chiedere solo prima che inizi la mano dopo, cioè prima che il dealer cominci a mescolare.',
          '**Non hai capito una puntata? Chiedi quanto è**, prima di muovere le fiches.',
          '**Quanto c’è nel piatto lo conti tu.** A Sanremo, in [[no-limit]], il dealer non è tenuto a dirtelo durante la mano.',
          '**Proteggi le tue carte:** tienici sopra una fiche. Se finiscono tra gli scarti, di solito la mano è persa.',
        ] },
      ],
      exercise: {
        id: 'cas-es-dealer', kind: 'choice', prompt: 'Il dealer dà il piatto a un altro, ma secondo te avevi vinto tu. Che cosa fai?',
        options: ['Lo dico subito e, se serve, chiedo il floor', 'Aspetto la pausa e ne parlo con calma', 'Mi riprendo le fiches dal suo stack'], answer: 0,
        why: 'Con le regole di Sanremo del 2020 il risultato è definitivo appena il dealer comincia a mescolare per la mano dopo. Le fiches degli altri non si toccano mai.',
      },
    },
    {
      id: 'cas-rake',
      title: 'Il rake dal vivo',
      body: [
        { p: `Il [[rake]] lo conosci: al nostro tavolo è il ${RAKE.percent}%, al massimo ${RAKE.cap} fiches. Il massimo si chiama [[cap]].` },
        { p: 'Nel regolamento di Sanremo del 2020 è “solitamente” del 5%, arrotondato per difetto all’euro. Non si prende se la mano finisce prima del flop, se il piatto si divide o se è sotto i 60 €. Il cap non è scritto; da un esempio si ricava che era di 30 €. Con quei numeri:' },
        { steps: [50, 190, 1300].map((pot) => {
          const share = pot * SANREMO.percent / 100
          const reason = pot < FREE_BELOW ? `sotto i ${FREE_BELOW} € non si paga` : share > SANREMO.cap ? `il ${SANREMO.percent}% sarebbe ${num(share)} €, ma il cap è ${SANREMO.cap}` : `il ${SANREMO.percent}% è ${num(share, 1)} €, arrotondato per difetto`
          return `Piatto di ${num(pot)} €: ${reason}. Rake: ${sanremo(pot)} €.`
        }) },
        { p: 'La sala può cambiare percentuale e cap quando vuole. Altrove la percentuale può essere più alta, oppure si paga a tempo. **Chiedilo prima di sederti:** è il costo del gioco.' },
        { p: `**E online?** Le regole del gioco sono le stesse, il resto cambia. Esempio: PokerStars.it, tavoli 1/${ONLINE.bigBlind} €, dicembre 2026.` },
        { list: [
          `**Rake:** ${num(ONLINE.percent, 1)}%, con un massimo di ${num(ONLINE.cap, 2)} € se nella mano entrano almeno cinque giocatori. Su un piatto da ${onlinePot} € paghi ${num(onlineRake(onlinePot), 2)} €; al tavolo di questa app sarebbero ${takeRake([{ amount: onlinePot, split: false }], RAKE)[0]} fiches. Ai bui più bassi il massimo è molto più alto in proporzione: a 0,01/${num(ONLINE_LOW.bigBlind, 2)} € è di ${num(depth(ONLINE_LOW.cap, ONLINE_LOW.bigBlind))} big blind, quindi la percentuale si paga quasi sempre intera.`,
          '**Tempo:** hai 10 secondi per decidere, più una piccola riserva.',
          '**Fiches:** le muove il programma. [[string bet|String bet]] e fiche singola, che vedi nel prossimo passo, sono problemi del tavolo vero.',
          '**Aiuti:** è ammessa solo una semplice tabella delle mani da giocare quando nessuno, prima di te, ha fatto call o raise. Consigli in tempo reale e raccolte di tabelle più complete sono vietati, anche senza tavoli aperti: **finché il programma di PokerStars è acceso, tieni chiusa questa app.**',
        ] },
      ],
      exercise: amount('cas-es-rake', `In una sala il rake è del 5%, con un cap di ${SANREMO.cap} €, arrotondato per difetto all’euro. Il piatto è di 330 €. Quanto trattiene la sala?`, taken(330, SANREMO.cap), '€',
        `Il 5% di 330 è ${num(330 * 0.05, 1)}, sotto il cap. Per difetto fa ${taken(330, SANREMO.cap)}.`),
    },
    {
      id: 'cas-puntare',
      title: 'Prima la voce, poi le fiches',
      body: [
        { p: 'Nell’app clicchi un importo e non ci sono equivoci. Al tavolo vero contano le parole e i gesti. La regola che ti salva sempre è una: **di’ che cosa fai prima di muovere le fiches.** “Call.” “Raise a 30.” Poi le metti.' },
        { p: 'Nel regolamento di Sanremo del 2020 funziona così:' },
        { list: [
          '**Metti le fiches davanti a te**, non nel mucchio al centro: le raccoglie il dealer.',
          '**Quello che dici vale.** Se dici “call” hai chiamato, anche se ci ripensi.',
          '**Senza parlare, un solo movimento.** Mettere il call e poi tornare allo stack per il raise è una [[string bet]]: resta un call.',
          '**Una fiche sola, senza parlare, è un call**, anche se vale molto di più. Fa eccezione chi punta per primo dal flop in poi: lì vale per intero. Preflop no, perché i bui sono già una puntata.',
          '**Battere la mano sul tavolo è un check.** Attento ai gesti nervosi.',
          '**Aspetta il tuo turno.** Anche una dichiarazione fatta prima del tempo ti impegna, a meno che nel frattempo qualcuno prima di te punti o rilanci.',
        ] },
        { p: 'E di’ sempre il **totale**: “raise a 30”, non “raise di 20”. È anche il modo in cui conta questa app.' },
      ],
      exercise: {
        id: 'cas-es-puntare', kind: 'choice', prompt: 'Ada punta 10. Vuoi fare raise a 50: senza dire niente metti davanti a te una sola fiche da 50. Con le regole di Sanremo del 2020, che cosa hai fatto?',
        options: ['Raise a 50', 'Raise al minimo, 20', 'Call 10'], answer: 2, why: 'Una fiche sola senza annuncio è un call, e il dealer ti dà il resto. Bastava dire “raise a 50” prima di metterla.',
      },
    },
    {
      id: 'cas-meta',
      title: 'La regola del 50%',
      body: [
        { p: 'Se senza parlare metti più del call, ma meno del raise minimo, la puntata è sbagliata e va corretta. Vale quando metti almeno due fiches: una sola è un call, come hai visto. Molte sale guardano se hai coperto almeno metà dell’aumento che serviva.' },
        { view: lesson.view, caption: `Ada punta ${lesson.bet}, Bruno fa raise a ${lesson.to}. Per te il call è ${lesson.to} e il raise minimo ${lesson.min}.` },
        { steps: [
          `Da ${lesson.to} a ${lesson.min} l’aumento è di ${lesson.min - lesson.to}. La metà è ${(lesson.min - lesson.to) / 2}.`,
          `Il confine è ${lesson.to} + ${(lesson.min - lesson.to) / 2} = ${half}.`,
          `Metti ${tooLow} senza parlare: è sotto. Diventa un call da ${halfRule(lesson.to, lesson.min, tooLow)}.`,
          `Metti ${enough} senza parlare: è sopra. Devi completare il raise a ${halfRule(lesson.to, lesson.min, enough)}.`,
        ] },
        { p: 'Se invece avevi detto “raise”, con le regole di Sanremo del 2020 lo completi al minimo in ogni caso. La regola non serve a te per puntare: serve al dealer per rimediare. **Con un annuncio chiaro non entra mai in gioco.**' },
      ],
      exercise: {
        id: 'cas-es-meta', kind: 'choice', prompt: `Il call è ${lesson.to}, il raise minimo ${lesson.min}. Dici “raise” e metti ${tooLow}. Con le regole di Sanremo del 2020, che cosa succede?`,
        options: [`Resta un call da ${lesson.to}`, `Devi arrivare a ${lesson.min}`, 'Riprendi le fiches e decidi di nuovo'], answer: 1,
        why: `Hai detto “raise”, e la parola conta più delle fiches: si completa al minimo. Senza la parola, ${tooLow} sarebbe stato un call.`,
      },
    },
    {
      id: 'cas-etichetta',
      title: 'Come ci si comporta',
      body: [
        { p: 'Buona parte dell’etichetta serve a una cosa sola: che nessuno riceva informazioni che gli altri non hanno.' },
        { list: [
          '**Non parlare della mano mentre si gioca**, neanche se hai foldato. Dire “avevo un asso” cambia i conti degli altri.',
          '**Una mano, una persona.** Non chiedere consigli e non darne.',
          '**Se mostri le carte a uno, le mostri a tutti.**',
          '**Fold coperto e basso**, verso il dealer, quando tocca a te. Mai lanciare le carte o le fiches.',
          '**Non far aspettare.** Per una decisione difficile prenditi il tempo che serve; se però un altro chiede il tempo, con le regole di Sanremo del 2020 hai un minuto, poi la mano è persa.',
          '**Niente telefono né auricolari**, e solo italiano o inglese. Così a Sanremo: altrove le regole possono cambiare.',
          '**Non commentare come giocano gli altri.** È scortese, e chi sbaglia contro di te non va corretto.',
        ] },
        { p: 'Se ti devi alzare, avvisa il dealer e chiedi per quanto ti tengono il posto. Sulle mance, chiedi come si usa in quella sala.' },
      ],
      exercise: {
        id: 'cas-es-etichetta', kind: 'choice', prompt: 'Hai foldato A-7. Al flop escono due assi, e due giocatori sono ancora in gioco. Il vicino, che ha foldato anche lui, ti chiede che cosa avevi. Che cosa fai?',
        options: ['Glielo dico: tanto non gioca più', 'Glielo dico sottovoce', 'Glielo dico a mano finita'], answer: 2,
        why: 'Chi sta giocando potrebbe sentirti, e saprebbe che un asso non c’è più. Nel regolamento di Sanremo del 2020 è vietato anche se chi chiede è fuori dalla mano.',
      },
    },
    {
      id: 'cas-showdown',
      title: 'Lo showdown dal vivo',
      body: [
        { p: 'Nell’app il motore confronta le mani e non sbaglia. Al tavolo le leggono delle persone. Nel regolamento di Sanremo del 2020:' },
        { list: [
          'mostra per primo chi ha fatto l’ultimo bet o raise al river. Se nessuno ha puntato, il primo dopo il bottone;',
          'per vincere anche solo una parte del piatto devi mostrare **tutte e due le carte**, sul tavolo;',
          '**contano le carte, non quello che dici.** Se annunci “coppia” e hai un colore, hai un colore.',
        ] },
        { p: 'Quindi, finché sei agli inizi: **gira sempre tutte e due le carte e lascia leggere il dealer.** Può sfuggirti una scala, e una mano finita nel [[muck]] di solito non torna indietro.' },
        { p: 'E non lasciare le carte finché il piatto non è davanti a te. Se hai vinto, mostra subito: far aspettare chi ha perso è considerato maleducato.' },
      ],
      exercise: {
        id: 'cas-es-showdown', kind: 'choice', prompt: 'Al river Bruno mostra una doppia coppia. Tu hai una coppia, ma sul board ci sono quattro carte vicine e non sei sicuro. Che cosa fai?',
        options: ['Butto le carte: ho solo una coppia', 'Giro tutte e due le carte e faccio leggere il dealer', 'Mostro una carta e chiedo a Bruno'], answer: 1,
        why: 'Mostrare non costa niente, buttare una scala costa il piatto. Il dealer deve individuare la mano migliore tra quelle scoperte.',
      },
    },
    {
      id: 'cas-domande',
      title: 'La scheda per la sala',
      body: [
        { p: 'Gli errori tipici della prima volta li hai già visti: muovere le fiches senza parlare, agire fuori turno, buttare una mano vincente, sedersi senza sapere quanto costa. L’ultimo si evita con una telefonata.' },
        { p: '**Prima di andare, chiedi:**' },
        { list: [
          '**Tavoli:** c’è il cash game di Texas Hold’em, in quali giorni e a che ora? Serve prenotare?',
          '**Bui:** qual è il tavolo più basso?',
          '**Buy-in:** minimo e massimo?',
          '**Rake:** che percentuale, con quale cap? Si paga anche a tempo o all’ingresso?',
          '**Valuta:** si gioca in euro o in franchi? Come si cambia, e quanto costa?',
          '**Ingresso:** che documento serve? Ci sono regole sull’abbigliamento?',
        ] },
        { p: '**Quando ti siedi, chiedi al dealer:**' },
        { list: [
          'Una fiche sola senza parlare è un call?',
          'Che cosa succede se metto meno del raise minimo?',
          'Posso entrare subito o devo aspettare il big blind?',
          'Si può usare il telefono?',
        ] },
        { p: 'Dire “è la mia prima volta” va benissimo. Non scriviamo qui quali sale sono aperte, perché cambia: controlla prima di partire.' },
      ],
      exercise: amount('cas-es-domande', 'Al telefono ti dicono: “2/5, buy-in da 200 a 1.000 euro, rake del 5% con massimo 25”. Tu pensavi di portare 300 €. Quanti big blind sono?', depth(300, 5), 'big blind',
        `300 / 5 = ${depth(300, 5)}. Puoi sederti, ma con molto meno dei ${HERE} big blind a cui sei abituato qui.`),
    },
  ],
  quiz: [
    amount('cas-q-profondita', 'Ti siedi a un tavolo 1/3 con 240 €. Quanti big blind hai?', depth(240, 3), 'big blind', `240 / 3 = ${depth(240, 3)}. Lo small blind non conta.`),
    amount('cas-q-rake', 'Il rake è del 5%, con un cap di 25 €, arrotondato per difetto all’euro. Il piatto è di 90 €. Quanto trattiene la sala?', taken(90, 25), '€', `Il 5% di 90 è ${num(4.5, 1)}. Per difetto fa ${taken(90, 25)}.`),
    amount('cas-q-cap', 'Il rake è del 5%, con un cap di 25 €. Il piatto è di 700 €. Quanto trattiene la sala?', taken(700, 25), '€', `Il 5% sarebbe ${num(35)}, ma oltre il cap non si va.`),
    {
      id: 'cas-q-prima-fiche', kind: 'choice', prompt: 'Al flop sei il primo a parlare. Metti una sola fiche da 25, senza dire niente. Con le regole di Sanremo del 2020, che cosa vale?',
      options: ['Un bet di 25', 'Un check', 'Un bet pari al big blind'], answer: 0, why: 'Dal flop in poi, se nessuno ha ancora puntato, la fiche vale per intero. È un call quando c’è già una puntata, e preflop i bui lo sono.',
    },
    {
      id: 'cas-q-vedo-e', kind: 'choice', prompt: 'Bruno punta 20. Tu dici: “Call… anzi, raise a 60”. Che cosa vale, con le regole di Sanremo del 2020?',
      options: ['Il raise a 60', 'Niente: ripeti la mossa', 'Il call'], answer: 2, why: 'La prima dichiarazione ti impegna. Decidi in silenzio, poi parla una volta sola.',
    },
    amount('cas-q-meta', `Ada punta ${quizHalf.bet}, Bruno fa raise a ${quizHalf.to}. Tu metti ${QUIZ_PUT} fiches senza parlare. Con la regola del 50%, a quanto viene portata la tua puntata?`, halfRule(quizHalf.to, quizHalf.min, QUIZ_PUT), 'fiches',
      `Il raise minimo è ${quizHalf.min}: ${quizHalf.min - quizHalf.to} più del call. La metà è ${(quizHalf.min - quizHalf.to) / 2}, quindi il confine è ${quizHalf.to + (quizHalf.min - quizHalf.to) / 2}. Con ${QUIZ_PUT} lo superi e devi completare.`, { view: quizHalf.view }),
    {
      id: 'cas-q-due-tempi', kind: 'choice', prompt: 'Senza parlare metti davanti a te le fiches del call, poi torni al tuo stack e ne aggiungi altre per rilanciare. Come si chiama?',
      options: ['Semi-bluff', 'String bet', '3-bet'], answer: 1, why: 'È una puntata in due tempi, e di solito resta un call. Così nessuno può guardare la reazione degli altri prima di decidere se rilanciare.',
    },
    {
      id: 'cas-q-turno', kind: 'choice', prompt: 'Dici “raise a 40” quando toccava ancora ad Ada. Lei fa call. Con le regole di Sanremo del 2020, che cosa succede?',
      options: ['Il tuo raise a 40 vale', 'Devi fare fold', 'Il tuo raise è annullato'], answer: 0, why: 'Una dichiarazione fuori turno ti impegna. Ti liberava solo una nuova puntata o un raise di chi doveva parlare prima di te.',
    },
    {
      id: 'cas-q-showdown', kind: 'choice', prompt: 'Allo showdown annunci “doppia coppia”, ma le tue carte sul tavolo formano un full. Che cosa conta?',
      options: ['La doppia coppia: l’hai dichiarata', 'Decide chi ha chiamato', 'Il full'], answer: 2, why: 'Allo showdown le carte parlano da sole. È per questo che conviene scoprirle sempre tutte e due.',
    },
    {
      id: 'cas-q-carte', kind: 'choice', prompt: 'Al river Dino ha chiamato e dice: “Hai vinto tu”. Quando lasci le tue carte?',
      options: ['Subito, se lo ha detto lui', 'Dopo averle mostrate, quando il piatto è davanti a me', 'Le butto coperte: non deve vederle'], answer: 1, why: 'Per vincere il piatto le tue due carte vanno scoperte. Le parole di Dino non sono un fold.',
    },
    {
      id: 'cas-q-aggiungere', kind: 'choice', prompt: 'Hai 80 € di fiches davanti e 200 € in banconote nel portafoglio. Ti arrivano due assi. Puoi giocarti anche quei 200 €?',
      options: ['Sì, se lo dico prima del flop', 'Sì, ma solo andando all-in', 'No: posso aggiungerli solo prima della prossima mano'], answer: 2, why: 'Vale quello che avevi davanti all’inizio della mano. Se vuoi aggiungerne, fallo tra una mano e l’altra, e solo entro il limite che avevi deciso prima di uscire.',
    },
    {
      id: 'cas-q-tasca', kind: 'choice', prompt: 'Ti sei seduto con 300 € e ora ne hai 900. Vuoi metterne via 600 e continuare. Con le regole di Sanremo del 2020, si può?',
      options: ['No: o gioco con tutto, o mi alzo', 'Sì, sono miei', 'Sì, ma solo tra una mano e l’altra'], answer: 0, why: 'Chi ha perso quelle fiches deve poterle rivincere. Se 900 € sul tavolo ti mettono a disagio, alzarsi è una buona scelta.',
    },
    {
      id: 'cas-q-errore', kind: 'choice', prompt: 'Ti accorgi che il dealer ha contato male il piatto. Quando lo dici?',
      options: ['A fine serata, al floor', 'Subito', 'Mai: è scortese'], answer: 1, why: 'Con le regole di Sanremo del 2020, quando il dealer comincia a mescolare per la mano dopo, non si torna più indietro.',
    },
    {
      id: 'cas-q-ultimate', kind: 'choice', prompt: 'Un casinò ti dice: “Niente cash game, ma abbiamo l’Ultimate Texas Hold’em”. Quello che hai imparato qui vale anche lì?',
      options: ['Sì, è lo stesso gioco', 'Sì, ma senza bui', 'No: si gioca contro il banco'], answer: 2, why: 'I punti sono gli stessi, ma non ci sono avversari da leggere né da far foldare. È un gioco da casinò con regole e premi suoi.',
    },
    {
      id: 'cas-q-online', kind: 'choice', prompt: 'Giochi online su PokerStars.it e vorresti tenere aperto il coach di questa app per farti suggerire le mosse. Puoi?',
      options: ['Sì: è un aiuto come un altro', 'No: i consigli in tempo reale sono vietati', 'Sì, se gioco ai bui più bassi'], answer: 1, why: 'È ammessa solo una semplice tabella delle mani da giocare quando nessuno, prima di te, ha fatto call o raise. Uno strumento che ti dice che cosa fare è vietato: il coach serve per imparare, non mentre giochi.',
    },
    {
      id: 'cas-q-domanda', kind: 'choice', prompt: 'Quale domanda ti dice quanto costa giocare in quella sala?',
      options: ['Quanto è il rake, e con quale cap?', 'Quanti posti ha il tavolo?', 'Quanto è il buy-in massimo?'], answer: 0, why: 'Il rake esce dai piatti, chiunque vinca. A parità di percentuale, un cap più basso ti costa meno.',
    },
  ],
}
