import { fullDeck, parseCards, rankOf, suitOf } from '../engine/cards.ts'
import { bestFive } from '../engine/evaluator.ts'
import { namePoint, whoWins, type Exercise, type Lesson, type RankingRow } from './exercises.ts'
import { play, setup } from './stage.ts'

export const RANKING: RankingRow[] = [
  { name: 'Scala reale', cards: parseCards('As Ks Qs Js Ts'), note: 'La scala colore che arriva all’asso. Non si può battere.' },
  { name: 'Scala colore', cards: parseCards('9h 8h 7h 6h 5h'), note: 'Cinque carte in fila, tutte dello stesso seme.' },
  { name: 'Poker', cards: parseCards('Qs Qh Qd Qc 7s'), note: 'Quattro carte dello stesso valore.' },
  { name: 'Full', cards: parseCards('Jh Jc Js 4d 4s'), note: 'Un tris più una coppia.' },
  { name: 'Colore', cards: parseCards('Ad Jd 8d 6d 2d'), note: 'Cinque carte dello stesso seme, non in fila.' },
  { name: 'Scala', cards: parseCards('Tc 9d 8s 7h 6c'), note: 'Cinque carte in fila, non tutte dello stesso seme.' },
  { name: 'Tris', cards: parseCards('8s 8d 8c Kh 5d'), note: 'Tre carte dello stesso valore.' },
  { name: 'Doppia coppia', cards: parseCards('Kd Kc 6h 6s Qd'), note: 'Due coppie diverse.' },
  { name: 'Coppia', cards: parseCards('Th Ts Ac 7d 3h'), note: 'Due carte dello stesso valore.' },
  { name: 'Carta alta', cards: parseCards('Ah Qc 9s 5d 2h'), note: 'Nessuna combinazione: conta la carta più alta.' },
]

const deck = fullDeck()
const suits = new Set(deck.map(suitOf)).size
const ranks = new Set(deck.map(rankOf)).size

const [spadeKing, heartKing] = parseCards('Ks Kh')
const kingsWinner = Math.sign(rankOf(spadeKing) - rankOf(heartKing)) // 1 io, 0 nessuno, -1 Bruno

// Punto con 7-2 e gli altri foldano: chi incassa lo dice il motore.
const bluff = play(setup({ stacks: [200, 200, 200], blinds: [1, 2], holes: ['7c 2d', 'As Ad', 'Ks Kd'] }), 'r6 f f').result!

const example = { hole: parseCards('Ah 7s'), board: parseCards('Ad Kc 7d 4s 2h') }

const straights = ['Qh Kd As 2c 3h', 'Ac 2d 3h 4s 5c', '2s 4d 6h 8c Ts', '7h 7d 8s 9c Th']
const isStraight = (cards: string) => {
  const values = parseCards(cards).map(rankOf).sort((a, b) => a - b)
  return values.join() === '2,3,4,5,14' || values.every((v, i) => i === 0 || v === values[i - 1] + 1)
}
const spell = (cards: string) => cards.split(' ').map((c) => c[0].replace('T', '10')).join('-')

const fiveCards = (id: string, cards: string, why: string): Exercise =>
  ({ id, kind: 'best-five', prompt: 'Scegli le cinque carte che formano il punto migliore. Le prime due sono le tue.', cards: parseCards(cards), why })

export const BASI: Lesson = {
  id: 'basi',
  title: 'Basi',
  summary: 'Il mazzo, che cosa si vince e quale punto batte l’altro.',
  steps: [
    {
      id: 'basi-mazzo',
      title: 'Il mazzo',
      body: [
        { p: `Si gioca con ${deck.length} carte, senza jolly: ${ranks} valori per ognuno dei ${suits} semi.` },
        { p: 'I valori, dal più alto: A, K, Q, J, 10, 9, 8, 7, 6, 5, 4, 3, 2. A è l’asso, K il re, Q la donna, J il jack.' },
        { rows: [{ label: 'Dalla più alta', cards: parseCards('As Kh Qd Jc Ts') }] },
        { p: 'I semi sono picche ♠, cuori ♥, quadri ♦ e fiori ♣. **Valgono tutti uguale**: nessun seme ne batte un altro.' },
      ],
      exercise: {
        id: 'basi-es-mazzo',
        kind: 'choice',
        prompt: 'Tu hai il re di picche, Bruno il re di cuori. Chi ha la carta più alta?',
        scene: { rows: [{ label: 'Tu', cards: [spadeKing] }, { label: 'Bruno', cards: [heartKing] }] },
        options: ['Tu', 'Bruno', 'Nessuno: sono uguali'],
        answer: kingsWinner > 0 ? 0 : kingsWinner < 0 ? 1 : 2,
        why: 'Conta solo il valore, mai il seme. Se conosci il poker all’italiana, dimentica “cuori, quadri, fiori, picche”: qui quell’ordine non esiste.',
      },
    },
    {
      id: 'basi-obiettivo',
      title: 'Che cosa si vince',
      body: [
        { p: 'In ogni mano è in palio il [[piatto]]: tutte le [[fiches]] puntate dai giocatori. Si può vincere in due modi.' },
        { list: [
          '**Restare da soli.** Se tutti gli altri lasciano la mano ([[fold]]), il piatto è tuo e non devi mostrare le carte.',
          '**Avere il punto migliore** allo [[showdown]], il confronto finale tra chi è rimasto in gioco.',
        ] },
        { p: 'Quindi non serve avere sempre le carte migliori. E non conta quante mani vinci, ma quante fiches guadagni o perdi in tutto.' },
      ],
      exercise: {
        id: 'basi-es-obiettivo',
        kind: 'choice',
        prompt: 'Hai 7 e 2, due carte brutte. Punti, e tutti gli altri fanno fold. Chi prende il piatto?',
        scene: { rows: [{ label: 'Tu', cards: parseCards('7c 2d') }] },
        options: ['Chi aveva le carte più alte', 'Tu, senza mostrarle', 'Nessuno: si ridanno le carte'],
        answer: bluff.pots[0].winners[0].seat === 0 && bluff.shown.length === 0 ? 1 : 0,
        why: 'Chi fa fold rinuncia al piatto, qualunque carta avesse. Sei l’unico rimasto e vinci senza confronto.',
      },
    },
    {
      id: 'basi-cinque-su-sette',
      title: 'Le cinque carte migliori su sette',
      body: [
        { p: 'Ricevi due carte coperte, le [[hole cards]], che vedi solo tu. Al centro arrivano cinque carte scoperte, il [[board]], uguali per tutti.' },
        { p: 'Il tuo punto è la migliore combinazione di **cinque carte** tra quelle sette. Puoi usare tutte e due le tue, una sola o nessuna. Le due che avanzano non contano.' },
        { rows: [
          { label: 'Le tue carte', cards: example.hole },
          { label: 'Board', cards: example.board },
          { label: 'Le tue cinque migliori', cards: bestFive([...example.hole, ...example.board]) },
        ], caption: 'Doppia coppia, assi e 7. Il 4 e il 2 restano fuori.' },
      ],
      exercise: fiveCards('basi-es-cinque', 'Qh 9s Qd 9c 5h Kd 2s',
        'Hai una coppia di Q e una di 9. La quinta carta è la più alta tra quelle che restano: il K.'),
    },
    {
      id: 'basi-classifica',
      title: 'La classifica dei punti',
      body: [
        { p: 'Dal più forte al più debole. Non serve impararla tutta adesso: la ritrovi nel glossario e la ripeterai giocando.' },
        { ranking: RANKING },
        { p: 'L’ordine segue la rarità tra le mani di cinque carte: più un punto è raro, più vale.' },
        { p: 'Nella scala l’asso può stare in cima (10-J-Q-K-A) o in fondo (A-2-3-4-5), ma non in mezzo: Q-K-A-2-3 non è una scala.' },
        { p: '**Attento se vieni dal poker all’italiana:** lì il colore batte il full. Qui è il contrario.' },
      ],
      exercise: {
        id: 'basi-es-classifica',
        kind: 'order',
        prompt: 'Metti questi punti in ordine, dal più forte al più debole.',
        items: ['Poker', 'Full', 'Colore', 'Scala', 'Tris'],
        why: 'Nel dubbio, ricorda il centro della classifica: full, poi colore, poi scala.',
      },
    },
    {
      id: 'basi-stesso-punto',
      title: 'Due punti dello stesso tipo',
      body: [
        { p: 'Se due giocatori hanno lo stesso tipo di punto, si guardano prima le carte che lo formano.' },
        { list: [
          '**Coppia, tris, poker:** vince il valore più alto. Una coppia di K batte una coppia di 9.',
          '**Doppia coppia:** conta la coppia più alta; se è uguale, l’altra.',
          '**Full:** conta il tris; se è uguale, la coppia.',
          '**Scala:** vince quella che arriva più in alto. A-2-3-4-5 è la più bassa di tutte.',
          '**Colore:** conta la carta più alta; se è uguale, la seconda, poi la terza e così via.',
          '**Carta alta:** come per il colore, dalla più alta in giù.',
        ] },
      ],
      exercise: whoWins('basi-es-stesso-punto', 'Ac 7h', 'Kd Qc', 'Ad 7s Kh Qs 2c',
        'Tra due doppie coppie decide la coppia più alta: gli assi battono i re, anche se 7 è più basso di Q.'),
    },
    {
      id: 'basi-kicker',
      title: 'Il kicker',
      body: [
        { p: 'E se anche le carte del punto sono uguali? Decidono le altre carte tra le cinque migliori, dalla più alta. Si chiamano [[kicker]].' },
        { rows: [
          { label: 'Tu', cards: parseCards('Ks Qd') },
          { label: 'Bruno', cards: parseCards('Kh Tc') },
          { label: 'Board', cards: parseCards('Kd 8s 6h 3c 2d') },
        ], caption: 'Avete entrambi una coppia di K. La tua Q batte il 10 di Bruno: vinci tu.' },
        { p: 'Il punto si completa sempre fino a cinque carte: una coppia ha tre kicker, un tris due, la doppia coppia e il poker uno. Scala, colore e full usano già cinque carte e non ne hanno.' },
      ],
      exercise: whoWins('basi-es-kicker', 'Ah 9c', 'As Kd', 'Ad 8s 5h 3c 2d',
        'La coppia di A è la stessa. Il primo kicker decide: K contro 9.'),
    },
    {
      id: 'basi-pareggio',
      title: 'Il pareggio',
      body: [
        { p: 'Se le cinque carte migliori hanno gli stessi valori, è pareggio e il piatto si divide in parti uguali: è uno [[split pot]].' },
        { p: 'Il seme non spareggia mai. E non spareggiano nemmeno la sesta e la settima carta, anche se sono alte: fuori dalle cinque migliori non esistono.' },
        { rows: [
          { label: 'Tu', cards: parseCards('Ah 5c') },
          { label: 'Bruno', cards: parseCards('As 3d') },
          { label: 'Board', cards: parseCards('Ad Kc Qs 9h 8c') },
        ], caption: 'Coppia di A con K, Q e 9 per tutti e due. Il 5 e il 3 non entrano nelle cinque: si divide.' },
      ],
      exercise: whoWins('basi-es-pareggio', 'Qd Jc', '5s 4s', 'Ks Kd 8h 8c Ah',
        'Le cinque carte migliori sono tutte sul board, quindi sono di tutti e due. La tua Q resta fuori: l’asso è più alto.'),
    },
  ],
  quiz: [
    {
      id: 'basi-q-carte', kind: 'number', prompt: 'Quante carte ci sono nel mazzo?', answer: deck.length, unit: 'carte',
      why: `${ranks} valori per ${suits} semi, senza jolly.`,
    },
    {
      id: 'basi-q-ordine-alti', kind: 'order', prompt: 'Dal più forte al più debole.',
      items: ['Scala colore', 'Poker', 'Full', 'Colore'],
      why: 'La scala colore, con la scala reale che ne è la più alta, sta sopra a tutto. Il full batte il colore.',
    },
    {
      id: 'basi-q-ordine-bassi', kind: 'order', prompt: 'Dal più forte al più debole.',
      items: ['Scala', 'Tris', 'Doppia coppia', 'Coppia', 'Carta alta'],
      why: 'Il tris batte la doppia coppia, anche se usa meno carte.',
    },
    {
      id: 'basi-q-scala', kind: 'choice', prompt: 'Quale di queste è una scala?', options: straights.map(spell),
      answer: straights.findIndex(isStraight), why: 'L’asso può fare da 1 in A-2-3-4-5, ma una scala non può passare dall’asso e ricominciare.',
    },
    {
      id: 'basi-q-quante-mie', kind: 'choice', prompt: 'Quante delle tue due carte coperte devi usare per formare il punto?',
      options: ['Tutte e due', 'Almeno una', 'Quante vuoi, anche nessuna'], answer: 2,
      why: 'Contano le cinque migliori su sette. A volte sono tutte sul board: in quel caso le hanno tutti.',
    },
    {
      id: 'basi-q-quanti-kicker', kind: 'number', prompt: 'Hai una coppia. Quanti kicker completano le tue cinque carte?', answer: 5 - 2, unit: 'kicker',
      why: 'Cinque carte meno le due della coppia.',
    },
    fiveCards('basi-q-tre-coppie', 'Kc 8h Kd 8s 3c 3d Ah', 'Le coppie sono tre, ma nelle cinque carte ne entrano due: le più alte. Come quinta carta l’asso è meglio di un 3.'),
    fiveCards('basi-q-sei-cuori', 'Ah 4h Kh Th 7h 2h Ks', 'Hai sei cuori: si prendono i cinque più alti e il 2 resta fuori. La coppia di K vale meno del colore.'),
    fiveCards('basi-q-scala-nascosta', '9d 8d Tc 9s Jh 7c 2h', 'La coppia di 9 si vede subito, ma 7-8-9-10-J è una scala e vale di più.'),
    fiveCards('basi-q-due-tris', '6c 6d 6h Js Jd Jc Ah', 'Con due tris si forma un full: il più alto fa da tris, dell’altro si usano due carte.'),
    whoWins('basi-q-kicker-fuori', 'As 4d', 'Ah 3c', 'Ad Ks Qh 9c 8d', 'Il 4 e il 3 non entrano nelle cinque migliori: A, A, K, Q, 9 per tutti e due.'),
    whoWins('basi-q-colori', 'Kh Qh', 'Ah 3h', 'Th 7h 2h Kc 4s', 'Tra due colori decide la carta più alta: l’asso batte il re, anche se il 3 è basso.'),
    whoWins('basi-q-full-colore', '9c 9d', 'As Js', '9s 5s 5d 2s Kh', 'Il full batte il colore.'),
    whoWins('basi-q-full-full', '9h Ac', 'Kd 4c', '9s 9d Kh Ks 4s', 'Tra due full decide il tris: tre K battono tre 9.'),
    whoWins('basi-q-board', 'As Ah', '3c 2d', 'Tc Jd Qs Kh Ad', 'Con l’asso del board hai anche un tris, ma la scala vale di più ed è tutta sul board: le vostre cinque carte migliori sono le stesse.'),
    whoWins('basi-q-tris-coppie', '5h 5d', 'Ah Kc', 'As Kd 5c 9h 2s', 'Il tris batte la doppia coppia, qualunque siano i valori.'),
    namePoint('basi-q-nome-full', '7c 7d', '7s 2h 2c Kd Js', ['Tris', 'Doppia coppia', 'Full', 'Poker'].map((n) => n.toLowerCase()), 'Tre 7 e due 2 insieme sono un full.'),
    namePoint('basi-q-nome-scala', 'Ad 4s', '2c 3h 5d Kc Ks', ['coppia', 'scala', 'doppia coppia', 'carta alta'], 'L’asso vale come carta più bassa: A-2-3-4-5.'),
  ],
}
