import { TABLE_PER_100 } from '../bots/profiles.ts'
import { createRng } from '../engine/rng.ts'
import { playHundreds } from '../math/variance.ts'
import { BUY_IN } from '../table/session.ts'
import type { Exercise, Lesson } from './exercises.ts'
import { num, pct } from './numbers.ts'

const amount = (id: string, prompt: string, answer: number, unit: string, why: string): Exercise => ({ id, kind: 'number', prompt, answer, unit, why })
/** Quanti su cento, come si dice a voce. */
const outOf100 = (share: number) => num(share * 100)

// Potter van Loon e altri, PLOS ONE 2015
const STUDY = { winners: 0.32, withoutRake: 0.375, lossPer100: 6.6 }
const sample = 200
const saved = Math.round((STUDY.withoutRake - STUDY.winners) * sample)

// Tre giocatori supposti: il primo perde proprio il rake, il terzo lo supera di altrettanto
const { rake, deviation } = TABLE_PER_100
const SEATS = 6
const MEANS = [-rake, 0, rake]
const PLAYERS = 2000
const evenings = (times: number, bankroll: number) =>
  MEANS.map((mean) => playHundreds({ mean, deviation, bankroll }, times, PLAYERS, createRng(`serate/${times}/${bankroll}`)))
const TIMES = [1, 10, 100]
// Senza bankroll la somma di tante serate è ancora una curva normale: basta un sorteggio a testa, e i giocatori possono essere molti di più
const spreads = TIMES.map((times) => MEANS.map((mean) =>
  playHundreds({ mean: mean * times, deviation: deviation * Math.sqrt(times) }, 1, 20 * PLAYERS, createRng(`serate/${times}`))))
const [oneEvening] = spreads[0]
const threeWins = (1 - oneEvening.losing) ** 3
const BUY_INS = [5, 10, 20]
const ruins = BUY_INS.map((count) => evenings(TIMES.at(-1)!, count * BUY_IN).map(({ broke }) => broke))
const three = ([a, b, c]: number[]) => `${outOf100(a)} su 100 tra quelli che pagano il rake, ${outOf100(b)} tra quelli in pari, ${outOf100(c)} tra quelli che vincono un po’`

const allHands = TIMES.at(-1)! * 100
const PER_HOUR = 25

export const SOLDI: Lesson = {
  id: 'soldi',
  title: 'Testa e soldi',
  summary: 'Perché la maggior parte perde, quanto puoi permetterti e quando alzarti.',
  steps: [
    {
      id: 'soldi-realta',
      title: 'La maggior parte perde',
      body: [
        { p: '**La maggior parte dei giocatori di poker perde.** Non è pessimismo: le fiches che uno vince le perde un altro, e da molti piatti la sala toglie il rake. Tutti insieme, i giocatori possono solo perdere.' },
        { p: `C’è uno studio che lo ha misurato, pubblicato su PLOS ONE nel 2015: oltre 600.000 giocatori di cash game, tra il 2009 e il 2010. Dopo il rake era in attivo **il ${pct(STUDY.winners, 0)}**. Senza rake sarebbe stato il ${pct(STUDY.withoutRake)}.` },
        { p: 'I limiti, per non fargli dire più di quello che dice:' },
        { list: [
          'sono partite **online**, non dal vivo. Dal vivo non abbiamo trovato dati simili;',
          'il conto non comprende i bonus, che per qualcuno coprivano una parte del rake;',
          'c’è chi ha giocato una mano sola e chi migliaia. Essere in attivo in quel periodo non vuol dire vincere a lungo andare.',
        ] },
        { p: 'Questo corso ti insegna a decidere meglio. Non ti promette di finire tra quelli in attivo, e nessuno può farlo.' },
      ],
      exercise: amount('soldi-es-realta', `Nello studio era in attivo il ${pct(STUDY.winners, 0)} dei giocatori; senza rake sarebbe stato il ${pct(STUDY.withoutRake)}. Su ${sample} giocatori, quanti in più sarebbero stati in attivo senza rake?`, saved, 'giocatori',
        `${pct(STUDY.withoutRake)} − ${pct(STUDY.winners, 0)} = ${pct(STUDY.withoutRake - STUDY.winners)}. Su ${sample} giocatori fa ${saved}: per loro il rake è bastato a passare dal guadagno alla perdita.`),
    },
    {
      id: 'soldi-rake',
      title: 'Quanto pesa il rake',
      body: [
        { p: 'Il [[rake]] non si nota, perché lo paga chi ha appena vinto un piatto. Ma torna, piatto dopo piatto.' },
        { p: `Al tavolo di questa app, in ${SEATS} posti, i bot pagano in media circa **${rake} fiches a testa ogni cento mani**. In tutto fa ${rake} × ${SEATS} = ${rake * SEATS} fiches: ogni cento mani sparisce dal tavolo quasi un [[buy-in]] intero.` },
        { p: `È un numero di questo tavolo, dove i bot giocano piatti grandi, e non vale per tutte le sale. Nello studio online, contando insieme le mani di tutti, i giocatori perdevano in media ${num(STUDY.lossPer100, 1)} [[big blind]] ogni cento mani: sono quelli usciti dal tavolo con il rake. Qui ${rake} fiches sono ${rake / 2} big blind, circa il doppio.` },
        { p: `Quindi per andare in pari non basta giocare bene quanto gli altri: **devi giocare meglio, abbastanza da coprire il rake.** Per questo conta dove ti siedi: quanto è il cap, e quanto sbagliano gli altri.` },
      ],
      exercise: amount('soldi-es-rake', 'Siete in sei e giocate tutti ugualmente bene. In una serata il rake ha preso 240 fiches. Quante ne perde in media ognuno?', 240 / SEATS, 'fiches',
        `240 / ${SEATS} = ${240 / SEATS}. Nessuno ha giocato male, ma in media siete tutti sotto.`),
    },
    {
      id: 'soldi-serata',
      title: 'Che cosa dice una serata',
      body: [
        { p: `Quasi niente, per via della [[varianza]]. Al nostro tavolo, dopo cento mani un bot solido resta entro ${num(deviation)} fiches dalla sua media circa sette volte su dieci; le altre se ne allontana di più. Sono oscillazioni molto più grandi di quello che si vince o si perde in media.` },
        { p: 'Abbiamo sorteggiato al computer i risultati di tre tipi di giocatori: nessuno ha giocato davvero quelle mani. Le medie sono **ipotesi nostre**, non previsioni, e a tutti e tre diamo le oscillazioni del bot solido:' },
        { list: [
          `**chi paga il rake:** bravo quanto gli altri, perde in media ${rake} fiches ogni cento mani;`,
          '**chi va in pari:** un po’ meglio degli altri, quanto basta a coprire il rake;',
          `**chi vince un po’:** supera il rake di altrettanto, ${rake} fiches ogni cento mani.`,
        ] },
        { p: 'Ecco quanti si trovano in perdita:' },
        { list: TIMES.map((times, i) => `**dopo ${num(times * 100)} mani:** ${three(spreads[i].map(({ losing }) => losing))}${i === TIMES.length - 1 ? '.' : ';'}`) },
        { p: `Cento mani sono una serata: secondo una guida, dal vivo se ne danno all’incirca da 20 a 30 all’ora. È una stima, non una misura. In quel tempo i tre si distinguono appena. Per vedere una differenza netta ne servono ${num(allHands)}, cioè circa ${num(allHands / PER_HOUR)} ore di gioco.` },
        { p: 'E se vinci le prime serate, non sai ancora quale dei tre sei. **La cosa più probabile, per chi comincia, è essere il primo o stare peggio.** Non è una misura, è una nostra deduzione: la maggior parte dei giocatori perde, e chi comincia ha ancora molto da imparare.' },
      ],
      exercise: {
        id: 'soldi-es-serata', kind: 'choice', prompt: 'Le tue prime tre serate al casinò finiscono tutte in attivo. Che cosa hai scoperto?',
        options: ['Che sono un giocatore vincente', 'Che è ora di salire a bui più alti', 'Quasi niente: sono troppo poche mani'], answer: 2,
        why: `Nel nostro sorteggio tre serate vinte di fila, da cento mani l’una, capitano circa ${outOf100(threeWins)} volte su 100 anche a chi in media perde ${rake} fiches ogni cento mani.`,
      },
    },
    {
      id: 'soldi-bankroll',
      title: 'Il bankroll',
      body: [
        { p: 'Il [[bankroll]] sono i soldi messi da parte **solo** per giocare. La prova è semplice: se li perdi tutti, nella tua vita non cambia niente. Affitto, bollette, risparmi e soldi degli altri non ne fanno parte. Mai giocare con soldi presi in prestito.' },
        { p: 'Si misura in buy-in, perché anche chi gioca bene ne perde diversi di fila. Rifacciamo il sorteggio dando ai tre un bankroll. Quanti lo finiscono entro ' + num(allHands) + ' mani?' },
        { list: BUY_INS.map((count, i) => `**con ${count} buy-in**, ${num(count * BUY_IN)} fiches: ${three(ruins[i])}${i === BUY_INS.length - 1 ? '.' : ';'}`) },
        { p: 'Guardiamo il bankroll solo ogni cento mani: contando anche quelle in mezzo, i numeri sarebbero un po’ più alti.' },
        { p: '**Un bankroll grande non fa vincere chi in media perde:** gli allunga i tempi e basta. Finché non sai quale sei, tratta i soldi che porti al tavolo come il prezzo della serata: già spesi.' },
        { p: 'Se il bankroll scende, scendi di bui o smetti per un po’. Non si ricarica per rifarsi.' },
      ],
      exercise: amount('soldi-es-bankroll', 'Hai messo da parte 3.000 €. A un tavolo 2/5, quanti buy-in da 100 big blind sono?', 3000 / (100 * 5), 'buy-in',
        `Un buy-in è 100 × 5 = 500 €, e 3.000 / 500 = ${3000 / 500}. Una cifra che sembra grande, a quel tavolo può sparire in poche serate.`),
    },
    {
      id: 'soldi-limite',
      title: 'Il limite si decide prima',
      body: [
        { p: 'Prima di uscire di casa scegli due numeri: **quanto puoi perdere stasera** e **a che ora smetti.** Al tavolo, stanco e sotto di 300 €, non sei la persona giusta per deciderlo.' },
        { list: [
          '**Parti da quanto puoi perdere senza conseguenze.** Per cominciare, al massimo un buy-in, anche quello minimo della sala. Se è troppo, quel tavolo non fa per te. È un consiglio nostro, non una regola.',
          '**Porta solo quei soldi.** Bancomat e carta di credito restano a casa.',
          '**Il limite non si alza.** Se lo sposti quando ci arrivi, non era un limite.',
          '**Dillo a qualcuno**, prima. Cambiare idea diventa più difficile.',
        ] },
        { p: 'Un limite non ti fa vincere di più: le carte non sanno a che punto della serata sei. Serve a non perdere più di quello che avevi scelto con la testa lucida.' },
      ],
      exercise: {
        id: 'soldi-es-limite', kind: 'choice', prompt: 'Il tuo limite era 300 € e li hai persi. Il tavolo è pieno di giocatori deboli e un amico ti offre altri 200 €. Che cosa fai?',
        options: ['Mi alzo: il limite era 300', 'Accetto: il tavolo è troppo buono', 'Accetto, ma gioco solo mani forti'], answer: 0,
        why: 'Una scusa buona per andare oltre si trova sempre, e i soldi prestati non sono mai nel bankroll. Tavoli così ne troverai altri.',
      },
    },
    {
      id: 'soldi-tilt',
      title: 'Il tilt',
      body: [
        { p: 'Si chiama [[tilt]] quando le emozioni decidono al posto tuo. Di solito arriva dopo una mano persa male, ma anche la noia, la stanchezza, l’alcol o una grossa vincita fanno lo stesso effetto.' },
        { p: 'Chi è in tilt spesso non se ne accorge. I segnali da imparare a riconoscere:' },
        { list: [
          'giochi mani che di solito foldi, perché “stavolta tocca a me”;',
          'pensi a chi ti ha battuto invece che alla mano che hai davanti;',
          'punti di più per recuperare in fretta;',
          'chiami quando sai di essere battuto, solo per vedere.',
        ] },
        { p: 'In pratica cominci a somigliare a un maniaco o a una calling station. Gli altri lo vedono prima di te.' },
        { p: '**Che cosa fare:** alzati, anche solo per qualche mano. Bevi un po’ d’acqua, esci a prendere aria. Se quando torni ci pensi ancora, la serata è finita. Saltare una mano costa al massimo i bui, giocarla in tilt può costare lo stack.' },
      ],
      exercise: {
        id: 'soldi-es-tilt', kind: 'choice', prompt: 'Hai perso un piatto enorme con A-A contro 7-2. Due mani dopo hai J-4 da UTG e ti viene voglia di fare raise. Che cosa fai?',
        options: ['Raise: devo farmi rispettare', 'Fold, e mi prendo una pausa', 'Call: è solo un big blind'], answer: 1,
        why: 'J-4 da UTG è un fold ogni volta, lo dice la tabella. La voglia di giocarla viene dalla mano di prima, ed è il segnale per alzarsi.',
      },
    },
    {
      id: 'soldi-alzarsi',
      title: 'Quando alzarsi',
      body: [
        { p: 'Nel cash game puoi andartene quando vuoi: è uno dei pochi vantaggi che nessuno ti può togliere. Usalo. **Alzati se:**' },
        { list: [
          'hai raggiunto il limite di soldi o di tempo;',
          'sei stanco, arrabbiato, o hai bevuto;',
          'sono rimasti solo giocatori più bravi di te;',
          'hai davanti così tante fiches che hai paura di giocarle;',
          'non ti diverti più.',
        ] },
        { p: '“Sono sotto” non è un motivo per restare. Il tavolo non sa quanto hai perso, e la prossima mano non ti deve niente. Fatti una domanda sola: **se arrivassi adesso, con la testa che ho adesso, mi siederei qui?** Se la risposta è no, alzati.' },
        { p: 'Dopo, a casa, riguarda le decisioni e non il risultato. Due mani difficili segnate su un foglio valgono più del conto della serata.' },
      ],
      exercise: {
        id: 'soldi-es-alzarsi', kind: 'choice', prompt: 'È l’una, avevi deciso di smettere a mezzanotte e sei sotto di 150 €. Quale ragione per restare è buona?',
        options: ['Sono quasi in pari', 'Prima o poi la fortuna gira', 'Nessuna di queste'], answer: 2,
        why: 'Essere sotto non cambia le prossime mani, e le carte non ricordano le precedenti. L’ora l’avevi scelta quando eri lucido.',
      },
    },
    {
      id: 'soldi-aiuto',
      title: 'Se il gioco diventa un problema',
      body: [
        { p: 'Il poker dal vivo è gioco d’azzardo, e a qualcuno rovina la vita. L’Istituto Superiore di Sanità descrive il disturbo da gioco come un bisogno di giocare difficile da controllare, che può portare a debiti, a bugie, a problemi con il lavoro e la famiglia.' },
        { p: 'Chiediti con sincerità se giochi soldi che ti servono, se torni per rifarti, se nascondi a qualcuno quanto perdi. **Anche un solo sì è un buon motivo per parlarne**, prima che diventi grave. Chiamare serve anche solo per un dubbio, tuo o su una persona vicina.' },
        { list: [
          '**Italia: 800 558822.** È il Telefono Verde per la dipendenza da gioco d’azzardo dell’Istituto Superiore di Sanità. Dal lunedì al venerdì, dalle 10 alle 16.',
          '**Svizzera: 0800 040 080.** È il numero verde nazionale per la dipendenza dal gioco d’azzardo. Risponde 24 ore su 24, è anonimo, anche in italiano.',
          '**In Ticino, di persona:** i consultori di Ingrado (GAT-P) seguono chi gioca e i familiari.',
        ] },
        { p: 'Numeri e orari controllati il 26 dicembre 2026 sui siti di Istituto Superiore di Sanità, Gespa e Ingrado. La sera e nel fine settimana il numero italiano è chiuso: segnati di richiamare appena riapre. Se un numero non è più attivo, cerca su quei siti quello aggiornato.' },
      ],
      exercise: {
        id: 'soldi-es-aiuto', kind: 'choice', prompt: 'Un amico ha perso i soldi dell’affitto, non l’ha detto a casa e vuole tornare al casinò per recuperarli. Che cosa lo aiuta di più?',
        options: ['Prestargli i soldi per rimettersi in pari', 'Parlargliene, e chiamare insieme un numero di aiuto', 'Insegnargli a giocare meglio'], answer: 1,
        why: 'Rincorrere le perdite e nasconderle sono due segnali seri. Altri soldi o qualche trucco in più lo rimandano al tavolo.',
      },
    },
  ],
  quiz: [
    {
      id: 'soldi-q-studio', kind: 'choice', prompt: 'Nello studio sui giocatori online, quanti erano in attivo dopo il rake?',
      options: ['Circa uno su tre', 'Circa la metà', 'Circa due su tre'], answer: 0, why: `Il ${pct(STUDY.winners, 0)}. Senza rake sarebbero stati il ${pct(STUDY.withoutRake)}: comunque meno della metà.`,
    },
    {
      id: 'soldi-q-limiti', kind: 'choice', prompt: 'Uno studio ha misurato quanti giocatori di cash game online sono in attivo. Il risultato vale anche per i casinò dal vivo?',
      options: ['Sì, il gioco è lo stesso', 'Sì, ma solo in Italia', 'Non si può dire: dal vivo mancano dati simili'], answer: 2, why: 'Le regole sono le stesse, ma rake, velocità e avversari cambiano. Misure fatte dal vivo non ne abbiamo trovate.',
    },
    {
      id: 'soldi-q-pari', kind: 'choice', prompt: 'Sei giocatori ugualmente bravi giocano insieme per anni, in una sala che prende il rake. Come va a finire, in media?',
      options: ['Vanno tutti in pari', 'Perdono tutti', 'Vince chi ha più soldi'], answer: 1, why: 'Tra loro le fiches girano e basta. Il rake invece esce dal tavolo e non torna.',
    },
    amount('soldi-q-costo', `In media paghi ${rake} fiches di rake ogni cento mani. Quante ne paghi in 300 mani?`, rake * 3, 'fiches', `${rake} × 3 = ${rake * 3}. Devi vincerne altrettante agli altri solo per andare in pari.`),
    amount('soldi-q-buy-in', 'Hai un bankroll di 2.400 €. A un tavolo 1/3, quanti buy-in da 100 big blind sono?', 2400 / 300, 'buy-in', `Un buy-in è 100 × 3 = 300 €, e 2.400 / 300 = ${2400 / 300}.`),
    amount('soldi-q-ore', `Se dal vivo si danno circa ${PER_HOUR} mani all’ora, quante ore servono per giocarne 1.000?`, 1000 / PER_HOUR, 'ore', `1.000 / ${PER_HOUR} = ${1000 / PER_HOUR}. E mille mani sono ancora poche per capire se sei in attivo.`),
    {
      id: 'soldi-q-che-cosa', kind: 'choice', prompt: 'Quali soldi fanno parte del bankroll?',
      options: ['Quelli che posso perdere tutti senza conseguenze', 'Tutto quello che ho sul conto', 'I risparmi, se penso di vincere'], answer: 0, why: 'Se perderli cambia qualcosa nella tua vita, non sono bankroll. Quanto pensi di vincere non c’entra.',
    },
    {
      id: 'soldi-q-grande', kind: 'choice', prompt: 'Uno che in media perde raddoppia il suo bankroll. Che cosa cambia?',
      options: ['Comincia a vincere', 'Gli dura di più, ma in media perde lo stesso', 'Perde meno a ogni mano'], answer: 1, why: 'Il bankroll assorbe la sfortuna, non gli errori né il rake. Con una media negativa allunga solo i tempi.',
    },
    {
      id: 'soldi-q-perse', kind: 'choice', prompt: 'Hai perso quattro serate di fila. Qual è la conclusione migliore?',
      options: ['Gioco male, è dimostrato', 'La quinta la vinco: mi spetta', 'Il risultato dice poco: riguardo le mie decisioni'], answer: 2, why: 'Quattro serate sono poche mani. Le decisioni invece si possono controllare una per una, e ogni serata riparte da zero.',
    },
    {
      id: 'soldi-q-quando', kind: 'choice', prompt: 'Quando si decide quanto si può perdere in una serata?',
      options: ['Prima di uscire di casa', 'Dopo la prima ora, visto il tavolo', 'Quando si perde il primo buy-in'], answer: 0, why: 'Al tavolo stanchezza e perdite spingono a spostarlo. A casa lo scegli con calma.',
    },
    {
      id: 'soldi-q-rispettare', kind: 'choice', prompt: 'Qual è il modo più sicuro per rispettare il limite?',
      options: ['Promettersi di stare attenti', 'Controllare lo stack ogni mezz’ora', 'Portare solo quei soldi, senza bancomat né carta di credito'], answer: 2, why: 'Così la decisione è già presa, e per cambiarla dovresti tornare a casa.',
    },
    {
      id: 'soldi-q-segnale', kind: 'choice', prompt: 'Quale di questi è un segnale di tilt?',
      options: ['Foldi per mezz’ora perché non arrivano carte', 'Chiami con mani deboli per rifarti di un piatto perso', 'Ti alzi dopo due ore, come avevi deciso'], answer: 1, why: 'A decidere è il piatto di prima, non la mano che hai. Foldare a lungo è noioso, ma normale.',
    },
    {
      id: 'soldi-q-vincendo', kind: 'choice', prompt: 'Sei sopra di due buy-in e cominci a giocare quasi ogni mano, “tanto sono soldi vinti”. Che cosa sta succedendo?',
      options: ['Niente: sono soldi della sala', 'Sfrutto il momento fortunato', 'È tilt anche questo'], answer: 2, why: 'Quelle fiches sono tue come le altre. L’euforia peggiora le decisioni quanto la rabbia.',
    },
    {
      id: 'soldi-q-recuperare', kind: 'choice', prompt: 'Sei sotto di 200 € e vorresti restare “ancora un’ora per recuperare”. Quale domanda ti aiuta a decidere?',
      options: ['Se arrivassi adesso, mi siederei a questo tavolo?', 'Quanto mi manca per andare in pari?', 'Da quanto tempo non vinco un piatto?'], answer: 0, why: 'Quello che hai perso non cambia le mani che verranno. Contano solo il tavolo e la tua testa, adesso.',
    },
    {
      id: 'soldi-q-chiamare', kind: 'choice', prompt: 'Quando ha senso chiamare un numero di aiuto per il gioco?',
      options: ['Solo quando si è pieni di debiti', 'Anche per un dubbio, o per una persona vicina', 'Mai, se si gioca solo a poker'], answer: 1, why: 'Prima se ne parla, meglio è. Anche il poker dal vivo è gioco d’azzardo.',
    },
  ],
}
