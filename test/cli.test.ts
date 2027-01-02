import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCards } from '../src/engine/cards.ts'
import { viewFor } from '../src/engine/view.ts'
import { callHint, eventLine, madeHand, parseAction, resultLines } from '../src/cli/testo.ts'
import { play, setup } from './helpers.ts'

const seat = (total: number, more = {}) => ({ total, folded: false, allIn: false, ...more })
const hand = (hole: string, board: string) => madeHand(parseCards(hole), parseCards(board))

test('call normale: mostra solo le pot odds', () => {
  assert.equal(callHint([seat(50), seat(150), seat(20, { folded: true })], 0, 100), 'pot odds: equity minima 31%')
})

test('call all-in per meno: dice quanta parte del piatto è in palio', () => {
  assert.equal(callHint([seat(50), seat(550)], 0, 100), 'in palio per te 200 su 600, pot odds: equity minima 33%')
})

test('call non coperto: promette la restituzione solo se nessuno può più aggiungere fiches', () => {
  const shortBlind = seat(30, { allIn: true })
  assert.equal(
    callHint([seat(0), seat(20, { folded: true }), shortBlind], 0, 100),
    'rischi solo 30, il resto torna indietro, pot odds: equity minima 38%',
  )
  assert.equal(callHint([seat(0), seat(20), shortBlind], 0, 100), 'pot odds: equity minima 67%')
})

test('un prezzo minuscolo non diventa 0%', () => {
  assert.equal(callHint([seat(0), seat(371)], 0, 1), 'in palio per te 1 su 371, pot odds: equity minima 50%')
  assert.equal(callHint([seat(185), seat(186)], 0, 1), 'pot odds: equity minima sotto 1%')
})

test('distingue il mio punto da quello che è già sul board', () => {
  assert.equal(hand('8c Ah', 'Ks 5h 5s'), 'coppia di 5, già sul board per tutti: di tuo contano A♥ 8♣')
  assert.equal(hand('Ks 7s', 'Ah 9c 2d'), 'carta alta A, già sul board per tutti: di tuo contano K♠ 7♠')
  assert.equal(hand('8s 6s', '9h 9d 4c 4s'), 'doppia coppia, 9 e 4, già sul board per tutti: di tuo conta 8♠')
  assert.equal(hand('8c 8h', '9h 9d 4c 4s'), 'doppia coppia, 9 e 8')
  assert.equal(hand('Ac 8h', 'Kd 7s 2c'), 'carta alta A')
})

test('allo showdown mostra le cinque carte che decidono e chi scarta coperto', () => {
  const state = play(setup({
    stacks: [5000, 5000, 5000], button: 2, holes: ['Ah 3c', 'Ts Ac', '7d 8d'], board: '2s 2h Kd 9c 5h',
  }), 'c c k k k k k k k k k k')
  assert.deepEqual(resultLines(viewFor(state, 0)), [
    'P0 mostra A♥ 3♣: coppia di 2 (2♠ 2♥ A♥ K♦ 9♣)',
    'P1 mostra 10♠ A♣: coppia di 2 (2♠ 2♥ A♣ K♦ 10♠)',
    'P2 scarta senza mostrare',
    'Piatto (300): P1 vince 300',
  ])
})

test('side pot, restituzione e piatto diviso si leggono senza ambiguità', () => {
  const state = play(setup({
    stacks: [25, 51, 80], blinds: [5, 10], button: 2, holes: ['Qs 8d', 'Ad Kc', 'As Kd'], board: '2c 7d 9h Js 3c',
  }), 'r80 c c')
  assert.deepEqual(resultLines(viewFor(state, 0)).slice(-3), [
    'P2 riprende 29 fiches non chiamate',
    'Main pot (75), diviso: P1 vince 38, P2 vince 37',
    'Side pot 1 (52), diviso: P1 vince 26, P2 vince 26',
  ])
})

test('gli eventi dicono importo totale, all-in e persona giusta', () => {
  const state = setup({ stacks: [1000, 1000, 1], blinds: [1, 2], button: 0 })
  state.seats[0].id = 'Tu'
  const lines = (s: typeof state) => viewFor(s, 0).log.map((event) => eventLine(event, viewFor(s, 0)))
  assert.equal(lines(state)[1], 'P2: big blind 1 (all-in)')
  assert.equal(lines(play(state, 'c r10 r1000')).at(-2), 'P1: raise a 10')
  assert.equal(lines(play(state, 'c r10 r1000')).at(-1), 'Tu: raise a 1.000 (all-in)')
  const won = play(setup({ stacks: [1000, 1000] }), 'r300 f')
  won.seats[0].id = 'Tu'
  assert.deepEqual(resultLines(viewFor(won, 0)), ['È rimasto un solo giocatore: nessuno mostra le carte', 'Tu riprendi 200 fiches non chiamate', 'Piatto (200): Tu vinci 200'])
})

test('capisce i comandi e rifiuta quelli ambigui', () => {
  const view = viewFor(setup({ stacks: [1000, 1000] }), 0)
  assert.deepEqual(parseAction(' R 300 ', view), { type: 'raise', to: 300 })
  assert.deepEqual(parseAction('a', view), { type: 'raise', to: 1000 })
  assert.deepEqual(parseAction('c', view), { type: 'call' })
  for (const text of ['c 100', 'k 5', 'r', 'r 20 fiches', 'r 1e1', 'r 20,5', 'r -5', 'fold', '']) {
    assert.throws(() => parseAction(text, view), /f = fold/, text)
  }
})

test('a non diventa un call se restano fiches', () => {
  // Il posto 1 è all-in per 300 e l'altro ne ha 1000: si può solo chiamare.
  const facing = viewFor(play(setup({ stacks: [1000, 300], button: 1 }), 'r300'), 0)
  assert.throws(() => parseAction('a', facing), /All-in non possibile/)
  const short = viewFor(play(setup({ stacks: [300, 1000], button: 1 }), 'r1000'), 0)
  assert.deepEqual(parseAction('a', short), { type: 'call' })
})

test('dice "ce l’hanno tutti" solo se le mie carte non migliorano il board', () => {
  assert.equal(hand('2c 3d', 'Ts Jd Qs Kh Ad'), 'scala all\'asso, già sul board: ce l’hanno tutti')
  assert.equal(hand('Kh 2c', 'Ah Qh 9h 5h 3h'), 'colore, carta alta A, già sul board per tutti: di tuo conta K♥')
  assert.equal(hand('As 4c', 'Kd Kh 8s 8c 3d'), 'doppia coppia, K e 8, già sul board per tutti: di tuo conta A♠')
  assert.equal(hand('2h 4c', 'Kd Kh 8s 8c Ad'), 'doppia coppia, K e 8, già sul board: ce l’hanno tutti')
})

test('a fine mano si legge quanto ha trattenuto la sala, solo se ha trattenuto qualcosa', () => {
  const hand = (script: string) => resultLines(viewFor(play(setup({
    stacks: [200, 200], blinds: [1, 2], names: ['Tu', 'Ada'], holes: ['As Ad', 'Kc Kh'], board: '9d 7s 4c 2h 3s', rake: { percent: 5, cap: 10 },
  }), script), 0)).slice(-2)
  assert.deepEqual(hand('r20 c k k k k k k'), ['Piatto (40): Tu vinci 38', 'Rake: la sala trattiene 2 fiches'])
  assert.deepEqual(hand('r10 c k k k k k k'), ['Piatto (20): Tu vinci 19', 'Rake: la sala trattiene 1 fiche'])
  assert.deepEqual(hand('r20 f'), ['Tu riprendi 18 fiches non chiamate', 'Piatto (4): Tu vinci 4'])
})
