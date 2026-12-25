export interface Term {
  term: string
  /** Altri modi in cui lo si sente dire. */
  also?: string[]
  meaning: string
}

export const GLOSSARY: Term[] = [
  { term: 'all-in', meaning: 'Mettere nel piatto tutte le fiches che hai davanti. Da quel momento non puoi più puntare né essere costretto a uscire: resti in gioco fino allo [[showdown]] per la parte di piatto che hai coperto.' },
  { term: 'ante', meaning: 'Piccola quota fissa messa prima delle carte, in aggiunta ai bui. A seconda della partita la paga ogni giocatore o il solo [[big blind]] per tutti. È tipica dei tornei. Al tavolo di questa app non c’è.' },
  { term: 'bet', also: ['puntata', 'puntare'], meaning: 'La prima puntata di una [[street]], quando nessuno ha ancora messo fiches. Almeno pari al [[big blind]], salvo che tu vada [[all-in]] con meno.' },
  { term: 'big blind', also: ['BB', 'grande buio'], meaning: 'La seconda e più grande delle due puntate obbligatorie, due posti dopo il bottone. Se si gioca in due la mette chi non ha il bottone. È anche l’unità con cui si misurano puntate e stack.' },
  { term: 'board', also: ['carte comuni', 'community cards'], meaning: 'Le carte scoperte al centro, uguali per tutti: tre al [[flop]], una al [[turn]], una al [[river]].' },
  { term: 'bui', also: ['blinds'], meaning: 'Le due puntate obbligatorie prima delle carte: [[small blind]] e [[big blind]]. Mettono subito qualcosa in palio.' },
  { term: 'burn card', also: ['carta bruciata'], meaning: 'La carta che il dealer scarta coperta prima di flop, turn e river, per proteggersi da carte segnate o intraviste.' },
  { term: 'buy-in', meaning: 'Le fiches con cui ti siedi. Al tavolo di questa app sono 200, cioè 100 [[big blind]].' },
  { term: 'call', also: ['vedere', 'chiamare'], meaning: 'Pareggiare la puntata più alta per restare in gioco. Se non hai abbastanza fiches puoi chiamare con quelle che ti restano, andando [[all-in]].' },
  { term: 'carta alta', also: ['high card'], meaning: 'Il punto più debole: cinque carte che non formano nient’altro. Si confrontano dalla più alta in giù.' },
  { term: 'cash game', also: ['cash'], meaning: 'Partita in cui le fiches valgono denaro, i bui non crescono e puoi alzarti quando vuoi. È diversa dal torneo, dove si gioca finché si hanno fiches. In questa app le fiches sono finte.' },
  { term: 'check', also: ['passare la parola', 'bussare'], meaning: 'Restare in gioco senza mettere fiches. È possibile solo se non c’è una puntata da pareggiare.' },
  { term: 'CO', also: ['cutoff'], meaning: 'Il posto subito prima del bottone. Dopo il [[flop]] parla per ultimo se il bottone ha lasciato la mano.' },
  { term: 'colore', also: ['flush'], meaning: 'Cinque carte dello stesso seme, anche non in fila.' },
  { term: 'coppia', also: ['pair', 'one pair'], meaning: 'Due carte dello stesso valore. A parità di coppia decidono i [[kicker]].' },
  { term: 'dealer', also: ['mazziere', 'croupier'], meaning: 'Chi dà le carte. Al casinò è una persona della sala che non gioca.' },
  { term: 'dealer button', also: ['bottone', 'button', 'BTN'], meaning: 'Il gettone che segna il mazziere della mano e stabilisce l’ordine di gioco. Avanza di un posto a ogni mano. Dà il nome anche al posto che lo ha: dal [[flop]] in poi parla per ultimo.' },
  { term: 'doppia coppia', also: ['two pair'], meaning: 'Due coppie di valore diverso. Conta prima la più alta, poi l’altra, poi il [[kicker]].' },
  { term: 'fiches', also: ['chips'], meaning: 'I gettoni con cui si punta.' },
  { term: 'flop', meaning: 'Le prime tre carte comuni, scoperte insieme, e il giro di puntate che segue.' },
  { term: 'fold', also: ['foldare', 'passare'], meaning: 'Lasciare la mano. Perdi le fiches già messe nel piatto e nient’altro.' },
  { term: 'full', also: ['full house', 'boat'], meaning: 'Un tris più una coppia. Tra due full vince quello con il tris più alto.' },
  { term: 'heads-up', meaning: 'Uno contro uno. Se al tavolo si è in due, il bottone mette lo [[small blind]], parla per primo [[preflop]] e per ultimo dal [[flop]] in poi.' },
  { term: 'HJ', also: ['hijack'], meaning: 'Il posto due prima del bottone, subito prima del [[CO]].' },
  { term: 'hole cards', also: ['carte coperte', 'carte private'], meaning: 'Le due carte che ricevi all’inizio e che vedi solo tu.' },
  { term: 'kicker', meaning: 'Una carta che non forma il punto ma completa le cinque migliori. Decide chi vince quando il punto è lo stesso.' },
  { term: 'LJ', also: ['lojack'], meaning: 'Il posto tre prima del bottone, ai tavoli da 7 o più giocatori. Alcune guide usano nomi diversi.' },
  { term: 'main pot', also: ['piatto principale'], meaning: 'La parte di piatto a cui hanno contribuito tutti quelli rimasti in gioco, compreso chi è [[all-in]] con meno fiches.' },
  { term: 'muck', also: ['scartare coperto'], meaning: 'Gettare le carte senza mostrarle, dopo un [[fold]] o allo [[showdown]] quando si è già battuti. È anche il mucchio degli scarti.' },
  { term: 'no-limit', also: ['NL', 'NLHE'], meaning: 'La variante senza tetto alle puntate: in ogni momento puoi mettere tutte le fiches che hai davanti. Il minimo invece c’è.' },
  { term: 'piatto', also: ['pot'], meaning: 'Tutte le fiches in palio nella mano.' },
  { term: 'poker', also: ['quads', 'four of a kind'], meaning: 'Oltre al nome del gioco, il punto con quattro carte dello stesso valore.' },
  { term: 'posizione', also: ['position'], meaning: 'Il tuo posto rispetto al bottone. Essere “in posizione” su un avversario vuol dire parlare dopo di lui dal [[flop]] in poi.' },
  { term: 'preflop', meaning: 'La prima fase: hai solo le tue due carte e il board è vuoto.' },
  { term: 'raise', also: ['rilancio', 'rilanciare'], meaning: 'Aumentare una puntata già fatta. L’aumento, cioè quanto superi la puntata da pareggiare, deve essere almeno pari al più grande già fatto in quella [[street]], contando anche la prima puntata, e mai meno di un [[big blind]]. Puoi stare sotto solo andando [[all-in]]. Dopo un all-in così piccolo, chi aveva già parlato può rilanciare di nuovo solo se da allora la puntata è salita in tutto almeno quanto un raise minimo.' },
  { term: 'rake', also: ['cagnotte'], meaning: 'La parte di piatto che la sala trattiene per ogni mano. Di solito è una percentuale con un tetto massimo, il cap. Al tavolo di questa app è il 5%, al massimo 10 fiches: si arrotonda per difetto e non si paga se la mano finisce prima del [[flop]] o se il [[piatto]] si divide.' },
  { term: 'ricompra', also: ['rebuy'], meaning: 'Comprare altre fiches per continuare a giocare. Al tavolo di questa app è possibile quando le finisci.' },
  { term: 'river', meaning: 'La quinta e ultima carta comune, e l’ultimo giro di puntate.' },
  { term: 'scala', also: ['straight'], meaning: 'Cinque valori in fila, di semi qualsiasi. L’asso può stare in cima (10-J-Q-K-A) o in fondo (A-2-3-4-5).' },
  { term: 'scala colore', also: ['straight flush'], meaning: 'Cinque carte in fila e dello stesso seme. È il punto più forte: se arriva all’asso si chiama [[scala reale]].' },
  { term: 'scala reale', also: ['royal flush'], meaning: 'La [[scala colore]] che arriva all’asso: 10-J-Q-K-A dello stesso seme. Non si può battere.' },
  { term: 'showdown', meaning: 'Il confronto finale: chi è ancora in gioco dopo l’ultimo giro di puntate scopre le carte e vince il punto migliore.' },
  { term: 'side pot', also: ['piatto laterale'], meaning: 'Il piatto separato con le fiches che chi è [[all-in]] non ha potuto coprire. Se lo giocano solo gli altri.' },
  { term: 'small blind', also: ['SB', 'piccolo buio'], meaning: 'La prima e più piccola delle due puntate obbligatorie, subito dopo il bottone. Se si gioca in due la mette il bottone.' },
  { term: 'split pot', also: ['piatto diviso', 'chop'], meaning: 'Il piatto diviso in parti uguali tra chi ha lo stesso punto. Le fiches che avanzano dalla divisione vanno una alla volta ai vincitori, in senso orario a partire dal posto dopo il bottone: chi ha il bottone è l’ultimo.' },
  { term: 'stack', meaning: 'Le fiches che un giocatore ha davanti a sé.' },
  { term: 'street', also: ['strada'], meaning: 'Ognuna delle quattro fasi con un giro di puntate: [[preflop]], [[flop]], [[turn]] e [[river]].' },
  { term: 'tris', also: ['three of a kind', 'set', 'trips'], meaning: 'Tre carte dello stesso valore. Si chiama set se due sono le tue coperte, trips se due sono sul board.' },
  { term: 'turn', meaning: 'La quarta carta comune e il giro di puntate che segue.' },
  { term: 'UTG', also: ['under the gun'], meaning: 'Il posto subito dopo il [[big blind]]: parla per primo [[preflop]].' },
  { term: 'UTG+1 e UTG+2', meaning: 'I posti subito dopo [[UTG]] ai tavoli grandi. In questa app UTG+1 c’è da 8 giocatori in su, UTG+2 solo in 9. Altrove i nomi possono cambiare.' },
]

/** Cerca una voce per nome o per sinonimo. */
export function findTerm(name: string): Term | undefined {
  const wanted = name.toLowerCase()
  return GLOSSARY.find(({ term, also = [] }) => [term, ...also].some((n) => n.toLowerCase() === wanted))
}
