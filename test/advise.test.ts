import test from 'node:test'
import assert from 'node:assert/strict'
import { PROFILE_IDS } from '../src/bots/profiles.ts'
import { advise, type Advice } from '../src/coach/advise.ts'
import { fullDeck, parseCards } from '../src/engine/cards.ts'
import { createHand, type HandState } from '../src/engine/hand.ts'
import { createRng } from '../src/engine/rng.ts'
import { viewFor } from '../src/engine/view.ts'
import { equity, type Combo } from '../src/math/equity.ts'
import { suppose } from '../src/coach/assume.ts'
import { gradesText, verdictText } from '../src/coach/text.ts'
import { LESSONS } from '../src/course/index.ts'
import { play, setup } from './helpers.ts'

const NAMES = ['Tu', 'Ada', 'Bruno', 'Carla', 'Dino', 'Elsa']
const RULE = { percent: 5, cap: 10 }
interface Spot { hole: string; board?: string; button?: number; stacks?: number[]; rake?: typeof RULE; others?: string[] }
const spot = (script: string, { hole, board = '', button = 0, stacks = Array(6).fill(200), rake, others = [] }: Spot): HandState =>
  play(setup({ stacks, button, blinds: [1, 2], names: NAMES, holes: [hole, ...others], board, rake }), script)
const ask = (state: HandState, known = state.seats.map(() => null)): Advice => {
  assert.equal(state.toAct, 0)
  return advise(viewFor(state, 0), known)
}
const close = (a: number, b: number, within: number, label = '') => assert.ok(Math.abs(a - b) <= within, `${label} ${a} invece di ${b}`)

test('prezzo ed EV di un call al river, rifatti a mano, senza rake e con il rake', () => {
  // In due, piatto 40, Ada punta 20: ne servono 20 per vincerne 60. Ho una coppia di K, lei ha i range che suppongo.
  const make = (rake?: typeof RULE) => spot('r20 c k k k k b20', { hole: 'Ks Qd', board: 'Kh 8d 3c 5s 2h', stacks: [200, 200], button: 0, rake })
  for (const rake of [undefined, RULE]) {
    const state = make(rake)
    const { numbers } = ask(state)
    const [ada] = suppose(viewFor(state, 0), [null, null])
    const exact = equity({ hero: parseCards('Ks Qd') as Combo, opponents: [ada.range], board: parseCards('Kh 8d 3c 5s 2h') }, { rng: createRng('') })
    assert.deepEqual([numbers.pot, numbers.call, numbers.rake], [60, 20, rake ? 4 : 0])
    assert.equal(numbers.equity, exact.equity)
    assert.equal(numbers.error, 0, 'al river si contano tutti i casi')
    close(numbers.required!, 20 / (rake ? 76 : 80), 1e-9)
    // Il rake si paga solo se vinco da solo.
    close(numbers.callEv!, exact.win * (rake ? 76 : 80) + (exact.equity - exact.win) * 80 - 20, 1e-9)
  }
  assert.ok(ask(make(RULE)).numbers.callEv! < ask(make()).numbers.callEv!)
})

test('il prezzo di un all-in che non copro conta solo le fiches in palio per me', () => {
  const { numbers } = ask(spot('r200', { hole: 'As Ah', stacks: [50, 200], button: 1 }))
  assert.deepEqual([numbers.pot, numbers.call], [52, 48])
  close(numbers.required!, 0.48, 1e-9)
})

test('un all-in con due side pot: l’EV si somma piatto per piatto, contro chi lo può vincere', () => {
  // Carla 20, Dino 60, Elsa 200, tutti all-in: io al bottone copro tutti.
  const stacks = [200, 200, 200, 20, 60, 200]
  const state = spot('r20 r60 r200', { hole: 'Ks Kd', stacks, rake: RULE })
  const { numbers, best, basis, calc } = ask(state)
  const view = viewFor(state, 0)
  const range = new Map(suppose(view, Array(6).fill(null)).map((s) => [s.seat, s.range]))
  // I bui foldano, per ipotesi, e i loro 3 restano nel main pot.
  const pots = [{ net: 83 - 4, seats: [3, 4, 5] }, { net: 120 - 6, seats: [4, 5] }, { net: 280, seats: [5] }]
  const by = pots.map(({ seats }, i) => equity({ hero: parseCards('Ks Kd') as Combo, opponents: seats.map((s) => range.get(s)!), board: [] },
    { rng: createRng(`prova${i}`), samples: 60_000, exactLimit: 0 }).equity)
  assert.deepEqual([numbers.pot, numbers.call, numbers.rake], [283, 200, 10])
  const total = 83 + 120 + 280 - 10
  close(numbers.callEv!, by.reduce((sum, e, i) => sum + e * pots[i].net, 0) - 200, 5, 'EV')
  close(numbers.equity, by.reduce((sum, e, i) => sum + e * pots[i].net, 0) / total, 0.011, 'quota del piatto')
  close(numbers.required!, 200 / total, 1e-9)
  assert.equal(basis, 'calcolo')
  assert.equal(best[0], 'call')
  assert.ok(['Main pot', 'Side pot 1', 'Side pot 2'].every((label) => calc.some((line) => line.startsWith(label))), calc.join('\n'))
})

test('con chi è già all-in si conta l’equity contro tutti, non solo contro chi ha rilanciato', () => {
  const one = ask(spot('r200 f', { hole: 'Js Jd', button: 1 })).numbers
  const three = ask(spot('r200 c c', { hole: 'Js Jd', button: 0 })).numbers
  assert.ok(three.equity < one.equity - 0.15, `${one.equity} ${three.equity}`)
})

test('se la differenza dal prezzo è sotto i tre punti valgono tutte e due le mosse, altrimenti una sola', () => {
  let near = 0
  let far = 0
  for (const hole of ['Ks Qd', '8s 7s', 'As 4d', '6s 6d', '4s 4d', 'Js Td', 'Ah 8c', 'Kc 9c', '9c 9d']) for (const bet of [5, 10, 20, 40, 80, 160]) {
    const { numbers: { equity: mine, required, callEv, pot, call, rake }, best, basis } = ask(spot(`r20 c k k k k b${bet}`, { hole, board: 'Kh 8d 3c 5s 2h', stacks: [200, 200] }))
    if (best[0] === 'raise') continue
    assert.equal(basis, 'calcolo')
    const gap = callEv! / (pot + call - rake)
    close(gap, mine - required!, 0.01)
    if (Math.abs(gap) <= 0.03) { near++; assert.deepEqual([...best].sort(), ['call', 'fold']) }
    else { far++; assert.deepEqual(best, [gap > 0 ? 'call' : 'fold']) }
  }
  assert.ok(near > 0 && far > 10, `${near} ${far}`)
})

test('a una puntata minuscola non si folda una mano con equity sopra il prezzo', () => {
  for (const hole of ['As 4d', 'Qs Jd', '6c 5c']) {
    const { best, numbers } = ask(spot('r20 c b2', { hole, board: 'Jh 9d 6s', stacks: [200, 200], button: 0 }))
    assert.ok(numbers.equity > numbers.required! + 0.03 && best[0] !== 'fold', hole)
  }
})

test('con il punto imbattibile al river non dice mai fold, neanche se è di tutti', () => {
  const rounds: [string, string][] = [['As 2d', 'Ks Qs Js Ts 3h'], ['9c 9d', '9h 9s 2c 4d 7h'], ['2c 3d', 'As Ks Qs Js Ts'], ['2h 3h', 'Ah Kd Qs Jc Th']]
  for (const [hole, board] of rounds) for (const bet of [2, 20, 180]) for (const rake of [undefined, RULE]) {
    const { best, okay } = ask(spot(`r20 c k k k k b${bet}`, { hole, board, stacks: [200, 200], rake }))
    assert.ok(![...best, ...okay].includes('fold'), `${hole} su ${board}, puntata ${bet}`)
  }
  // Dividere un piatto da 4 pagandone 198: per i soli conti sarebbe al limite, ma non si perde mai niente.
  const split = ask(spot('c k k k k k b198', { hole: '2c 3d', board: 'As Ks Qs Js Ts', stacks: [200, 200], rake: RULE }))
  assert.deepEqual([split.best, split.okay], [['call'], []])
  assert.ok(split.numbers.callEv! > 0)
  // Il board è di tutti: il piatto si divide di sicuro e il rake non si paga.
  assert.deepEqual([split.numbers.rake, split.numbers.required, split.numbers.callEv], [0, 198 / 400, 2])
  assert.ok(!split.calc.some((line) => line.includes('rake')), split.calc.join(' '))
  const beaten = ask(spot('r20 c k k k k b20', { hole: '3c 2d', board: 'Kh 8d 7c 5s Jh', stacks: [200, 200], rake: RULE }))
  assert.deepEqual([beaten.numbers.equity, beaten.numbers.rake], [0, 4], 'chi perde sempre vede comunque il rake del piatto')
})

test('il consiglio non cambia se cambiano le carte che non vedo, né il mazzo', () => {
  for (const [script, board] of [['', ''], ['r6 f f', ''], ['r6 f f c f f b8', 'Kh 8h 3c'], ['r6 f f c f f k', 'Kh 8h 3c'], ['r6 f f c f f b8 c k k b30', 'Kh 8h 3c 2d 9s']]) {
    const button = script ? 0 : 3
    const advices = [['4c 4d', '7c 7d', 'Ac Ad'], ['Qc Qh', '2s 3s', 'Th 9h']].map((others) => {
      const state = spot(script, { hole: 'Ks Qd', board, button, others })
      return ask(state)
    })
    assert.deepEqual(advices[0], advices[1], script)
  }
})

test('stessa vista, stesso consiglio, e la vista non cambia', () => {
  const state = spot('r6 c c', { hole: '8s 7s' })
  const view = viewFor(state, 0)
  const before = structuredClone(view)
  assert.deepEqual(advise(view, Array(6).fill(null)), advise(structuredClone(view), Array(6).fill(null)))
  assert.deepEqual(view, before)
})

test('un profilo visibile cambia i numeri, uno sconosciuto no', () => {
  const state = spot('r6 f f c f f b12', { hole: 'Ks Td', board: 'Kh 8h 3c' })
  const by = PROFILE_IDS.map((id) => ask(state, [null, null, null, id, null, null] as never).numbers.equity)
  const [roccia, , solido, maniaco] = by
  assert.ok(roccia < solido && solido < maniaco, String(by))
  assert.equal(ask(state).numbers.equity, solido)
})

test('per puntare e rilanciare dichiara una regola e non dà un EV della puntata', () => {
  const strong = ask(spot('r6 f f c f f k', { hole: '8s 8d', board: 'Kh 8h 3c' }))
  assert.deepEqual([strong.best, strong.basis, strong.topic], [['bet'], 'regola', 'valore'])
  assert.deepEqual([strong.numbers.callEv, strong.numbers.required], [null, null])
  assert.equal(strong.to, 8, 'metà del piatto da 15')
  const air = ask(spot('r6 f f c f f k', { hole: '6s 5s', board: 'Kh Jh 9c' }))
  assert.deepEqual([air.best, air.topic], [['check'], 'bluff'])
  const draw = ask(spot('r6 f f c f f k', { hole: 'Ah 5h', board: 'Kh 8h 3c' }))
  assert.deepEqual([[...draw.best].sort(), draw.topic, draw.numbers.outs! >= 9], [['bet', 'check'], 'draw', true])
  const raise = ask(spot('r6 f f c f f b8', { hole: '8s 8d', board: 'Kh 8h 3c' }))
  assert.deepEqual([raise.best, raise.okay, raise.basis, raise.to], [['raise'], ['call'], 'regola', 24])
})

test('l’importo consigliato è sempre legale, e poche fiches diventano un all-in', () => {
  const short = ask(spot('f f f', { hole: 'As Ah', stacks: [10, 200, 200, 200, 200, 200] }))
  assert.deepEqual([short.best, short.to], [['raise'], 10])
  assert.equal(ask(spot('f f f', { hole: 'As Ah' })).to, 6)
  assert.equal(ask(spot('c c f', { hole: 'As Ah' })).to, 10)
  assert.equal(ask(spot('r6 c f', { hole: 'As Ah' })).to, 24, '3 volte il raise, più una per il call')
})

test('preflop con fiches da giocare: contro un raise decide la regola della lezione, all-in decide il conto', () => {
  const vsUtg = (hole: string, script = 'r6 f f') => ask(spot(script, { hole }))
  // K-J offsuit da UTG non si apre: l’equity è vicina al prezzo, ma la lezione dice fold.
  assert.deepEqual([vsUtg('Kc Jd').best, vsUtg('Kc Jd').topic], [['fold'], 'preflop-risposta'])
  assert.deepEqual([vsUtg('Qs Qd').best, vsUtg('Qs Qd').to], [['raise'], 18])
  assert.match(vsUtg('Qs Qd').why.join(' '), /3 volte il raise, perché dal flop parli dopo/)
  assert.deepEqual([vsUtg('Js Jd').best, vsUtg('Js Jd').okay], [['call'], ['raise']])
  // La mia mano si cerca nella tabella intera: togliere le carte che vedo non la deve far sparire.
  assert.deepEqual([vsUtg('Kd Qd').best, vsUtg('Ad 5d').best, vsUtg('Ad 5d').okay], [['call'], ['fold'], ['call']])
  const allIn = vsUtg('Kc Jd', 'r200 f f')
  assert.deepEqual([allIn.best, allIn.basis], [['fold'], 'calcolo'])
  // Una coppia piccola va a caccia del set solo se restano abbastanza fiches da vincere.
  assert.equal(vsUtg('3c 3d', 'r5 f f').best[0], 'call')
  assert.equal(ask(spot('r5 f f', { hole: '3c 3d', stacks: [200, 200, 200, 20, 200, 200] })).best[0], 'fold')
})

test('con poche fiches decide il conto, e il coach dice perché non vale la tabella della lezione', () => {
  const short = (stack: number) => ask(spot('r6 f f', { hole: 'Kc Jd', stacks: [stack, 200, 200, 200, 200, 200] }))
  const [few, many] = [short(8), short(200)]
  assert.deepEqual([few.basis, few.best], ['calcolo', ['call', 'fold']])
  assert.ok(few.why.some((line) => line.includes('100 big blind')), few.why.join(' '))
  assert.deepEqual([many.basis, many.best], ['regola', ['fold']])
  assert.ok(!many.why.some((line) => line.includes('100 big blind')))
})

test('dallo small blind la regola 3-bet o fold vale solo per chi non è ancora entrato', () => {
  const first = ask(spot('f f f r6', { hole: 'As Td', button: 5 }))
  assert.ok(first.why[0].startsWith('Dallo small blind'), first.why.join(' '))
  for (const hole of ['Js Jd', 'Ts Td', 'As Qs']) {
    const again = ask(spot('f f f f r6 r18', { hole, button: 5 }))
    assert.equal(again.best[0], 'call', `${hole}: ${again.why.join(' ')}`)
    assert.ok(!again.why.some((line) => line.includes('small blind')), again.why.join(' '))
  }
})

test('senza raise, se il call mette quasi tutto e nessuno deve più parlare, decide il conto', () => {
  const poor = ask(spot('f f f f', { hole: '7s 2d', button: 5, stacks: [2, 200, 200, 200, 200, 200] }))
  const rich = ask(spot('f f f f', { hole: '9s 4d', button: 5, stacks: [200, 2, 200, 200, 200, 200] }))
  for (const { best, basis, numbers } of [poor, rich]) {
    assert.deepEqual([best[0], basis, numbers.required], ['call', 'calcolo', 0.25])
    assert.ok(numbers.callEv! > 0)
  }
  // Chi deve ancora parlare non è nel conto: resta la tabella, ma il call non è un errore.
  const waiting = ask(spot('f f f', { hole: 'Qs 7d', stacks: [2, 200, 200, 200, 200, 200] }))
  assert.deepEqual([waiting.best, waiting.okay], [['fold'], ['call']])
  const blindIn = ask(spot('f f f', { hole: 'Qs 7d', stacks: [200, 200, 2, 200, 200, 200] }))
  assert.deepEqual([blindIn.best, blindIn.okay], [['fold'], []], 'il big blind è all-in, ma io e lo small blind abbiamo ancora tutto da giocare')
  const deep = ask(spot('f f f f', { hole: '7s 2d', button: 5 }))
  assert.deepEqual([deep.best, deep.okay, deep.basis], [['fold'], [], 'regola'])
})

test('dal big blind un call troppo largo contro UTG è un errore, come contro il bottone', () => {
  const [utg, button] = ['r6 f f f f', 'f f f r6 f'].map((script) => ask(spot(script, { hole: 'Js 3d', button: 4 })))
  assert.deepEqual([utg.best, utg.okay], [['fold'], []])
  assert.deepEqual([button.best, button.okay], [['fold'], []])
  assert.deepEqual(ask(spot('r6 f f f f', { hole: 'Ks 5s', button: 4 })).okay, ['call'], 'dove le fonti non concordano resta tollerato')
})

test('le motivazioni dicono il vero', () => {
  const why = (state: HandState) => ask(state).why.join(' ')
  // Il 57% non è contro mani migliori: è contro tutte quelle che chiamerebbero.
  const pair = why(spot('f f f r6 f c k', { hole: '9s 8d', board: 'Kh 8h 3c' }))
  assert.match(pair, /contro le mani che chiamerebbero/i)
  assert.ok(!pair.includes('mani migliori'), pair)
  // Contro una 3-bet il paragone con la tabella di apertura non c'entra.
  const reraised = why(spot('f f r6 r18 f f', { hole: 'As Jd', button: 1 }))
  assert.ok(!reraised.includes('non si aprirebbe'), reraised)
  // Con cento big blind a testa il motivo non è quante fiches ho.
  assert.match(why(spot('r200 f f', { hole: '9s 9d' })), /100 big blind e raise normali/)
  // L'importo detto è quello consigliato, e si capisce anche nel commento dopo una mossa con un altro importo.
  for (const text of [why(spot('', { hole: 'As Ad', button: 3 })), why(spot('f f r6', { hole: 'As Ad' })), why(spot('f f f r6 f c k', { hole: 'Ks 8d', board: 'Kh 8h 3c' }))]) {
    assert.ok(!text.includes('L’importo:'), text)
  }
  assert.match(why(spot('', { hole: 'As Ad', button: 3 })), /L’importo consigliato: 3 big blind/)
  const all = ask(spot('', { hole: '5s 5d', button: 3, stacks: [10, 200, 200, 200, 200, 200] }))
  assert.equal(all.to, 10)
  assert.ok(!all.why.join(' ').includes('3 big blind') && all.why.join(' ').includes('metti tutto'), all.why.join(' '))
  const calc = (stacks: number[], script: string) => ask(spot(script, { hole: 'Ks Kd', stacks })).calc.join(' ')
  assert.match(calc([200, 200, 200, 20, 60, 200], 'r20 r60 r200'), /Ogni piatto è contato da solo/)
  assert.ok(!calc(Array(6).fill(200), 'r200 f f').includes('Ogni piatto'))
  // In due il conto si ferma al call, e lo dice.
  assert.match(why(spot('r6', { hole: 'Ks 9s', button: 1, stacks: [200, 200] })), /si ferma qui/)
})

test('le frasi restano vere anche vicino ai bordi', () => {
  const why = (state: HandState) => ask(state).why.join(' ')
  const two = (hole: string) => why(spot('r6', { hole, button: 1, stacks: [200, 200] }))
  assert.match(two('9s 4d'), /Il prezzo è al limite/)
  assert.match(two('Ks 6d'), /Il prezzo basterebbe/)
  assert.ok(!verdictText({ grade: 'al limite', cost: 0, best: ['call', 'fold'] }).includes('quasi uguale'))
  const cold = why(spot('r6 f f r18', { hole: 'Js Jd', button: 5 }))
  assert.ok(!cold.includes('si sceglie tra 3-bet e fold') && cold.includes('small blind'), cold)
  const poor = ask(spot('f f f', { hole: 'As Ad', stacks: [2, 200, 200, 200, 200, 200] }))
  assert.deepEqual(poor.best, ['call'])
  assert.ok(!poor.why.join(' ').includes('rilanciando'), poor.why.join(' '))
  const blind = why(spot('f f f f c r8', { hole: 'As 9d', button: 5 }))
  assert.ok(!blind.includes('non si aprirebbe'), blind)
})

test('con poche fiches e altri che devono parlare il call è tollerato solo se il prezzo c’è', () => {
  const utg = ask(spot('', { hole: '7s 2d', button: 3, stacks: [2, 200, 200, 200, 200, 200] }))
  assert.deepEqual([utg.best, utg.okay], [['fold'], []])
})

test('dal big blind contro un raise grande non si tollera più di quanto si difende dal bottone', () => {
  for (const script of ['c r8 f f f', 'c f f r8 f']) {
    const { best, okay } = ask(spot(script, { hole: '8s 7d', button: 4 }))
    assert.deepEqual([best, okay], [['fold'], []], script)
  }
})

test('le mani che chiamerebbero non comprendono chi è già all-in', () => {
  const state = spot('r6 c c k k b12 c c k', { hole: 'Kh 4c', board: '4d Qd Td Ks', stacks: [200, 200, 18] })
  const { best, why } = ask(state)
  assert.deepEqual(best, ['check'])
  assert.match(why[0], /il 55% di equity/)
  // Con qualcuno all-in un bluff non vince subito il piatto: non si tollera.
  const air = ask(spot('r6 c c k k b12 c c k', { hole: '7h 6c', board: '4d Qd Td Ks', stacks: [200, 200, 18] }))
  assert.deepEqual([air.best, air.okay], [['check'], []])
  const draw = ask(spot('r6 c c k k b12 c c k', { hole: 'Ah 6h', board: 'Kh Qh 4s 2c', stacks: [200, 200, 18] }))
  assert.deepEqual([draw.topic, draw.best, draw.okay], ['draw', ['check'], ['bet']])
})

test('chi è all-in non può chiamare un raise: per valore si rilancia contro chi deve ancora rispondere', () => {
  const before = ask(spot('r12 f f', { hole: 'As Kd', stacks: [200, 200, 200, 12, 200, 200] }))
  assert.equal(before.best[0], 'raise')
  assert.match(before.why[0], /Carla è già all-in/)
  // Bruno è all-in; Ada, che può ancora rispondere, chiamerebbe con mani contro cui non basta.
  const river = ask(spot('r6 c c k k k k k k k b30', { hole: 'Ks 4d', board: 'Kh 8h 3c 2d 9s', stacks: [200, 200, 36] }))
  assert.deepEqual([river.best, river.okay], [['call'], ['raise']])
})

test('dal big blind contro il bottone la difesa è quella della lezione, ed è più stretta contro un raise grande', () => {
  const defend = (hole: string, script = 'f f f r5 f') => ask(spot(script, { hole, button: 4 }))
  for (const hole of ['Qs 8d', 'Kc 7d', '9c 8c']) assert.equal(defend(hole).best[0], 'call', hole)
  assert.deepEqual([defend('7c 2d').best, defend('7c 2d').topic], [['fold'], 'difesa-bb'])
  assert.deepEqual([defend('Ks Kd').best, defend('Ks Kd').to], [['raise'], 20])
  assert.match(defend('Ks Kd').why.join(' '), /4 volte il raise, perché dal flop parli prima/)
  assert.equal(defend('Kc 7d', 'f f f r12 f').best[0], 'fold')
})

test('in due dice che la tabella non c’è, e entrare con una mano debole non è un errore', () => {
  const weak = ask(spot('', { hole: 'Jc 4d', stacks: [200, 200] }))
  assert.deepEqual([weak.best, weak.okay], [['fold'], ['call', 'raise']])
  assert.ok(weak.why.some((line) => /in due/i.test(line)))
})

test('in due il fold di una mano fuori dalla difesa della lezione non è un errore, dentro sì', () => {
  const two = (hole: string, script = 'r6', stacks = [200, 200]) => ask(spot(script, { hole, button: 1, stacks }))
  const weak = two('Qs 2d')
  assert.deepEqual([weak.best, weak.basis], [['call', 'fold'], 'regola'])
  assert.ok(weak.numbers.callEv! > 0 && weak.why.some((line) => line.includes('dopo il flop')), weak.why.join(' '))
  assert.deepEqual([two('Ks 9s').best, two('Ks 9s').basis], [['call'], 'calcolo'])
  assert.deepEqual(two('7s 2d', 'r20').best, ['fold'], 'sotto il prezzo resta un fold')
  assert.equal(two('Qs 2d', 'r6', [6, 200]).basis, 'calcolo', 'se non resta niente da puntare decide il conto')
})

test('coach e lezioni danno la stessa mossa', () => {
  let compared = 0
  const letter = (label: string) => label.split(' ')[0].toLowerCase()
  // “Avversari” dà profili visibili e “Tornei” i premi: le confrontano `avversari.test.ts` e `tornei.test.ts`.
  for (const { steps, quiz } of LESSONS.filter(({ id }) => id !== 'avversari' && id !== 'tornei')) for (const exercise of [...steps.map((s) => s.exercise), ...quiz]) {
    if (exercise.kind !== 'choice' || !exercise.scene || !('view' in exercise.scene)) continue
    const { view } = exercise.scene
    const moves = exercise.options.map(letter)
    if (!view.legal || !moves.every((m) => ['fold', 'check', 'call', 'raise', 'bet'].includes(m)) || !/che cosa fai/i.test(exercise.prompt)) continue
    compared++
    const { best } = advise(view, view.seats.map(() => null))
    assert.ok(best[0] === moves[exercise.answer], `${exercise.id}: ${best} invece di ${moves[exercise.answer]}`)
  }
  assert.ok(compared >= 15, `solo ${compared} esercizi confrontati`)
})

test('in partite a caso il consiglio è sempre legale, completo e coerente con i suoi numeri', () => {
  const rng = createRng('coach')
  let asked = 0
  for (let hand = 0; hand < 130; hand++) {
    const seats = 2 + rng.int(8)
    const deck = fullDeck()
    for (let i = 51; i > 0; i--) { const j = rng.int(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]] }
    let state = createHand({
      players: Array.from({ length: seats }, (_, i) => ({ id: `P${i}`, stack: rng.int(3) ? 200 : 1 + rng.int(60) })),
      button: rng.int(seats), smallBlind: 1, bigBlind: 2, deck, ...(rng.int(2) && { rake: RULE }),
    })
    while (state.toAct !== null) {
      const seat: number = state.toAct
      const view = viewFor(state, seat)
      const legal = view.legal!
      if (rng.int(4) === 0) {
        asked++
        const known = view.seats.map((_, i) => (i === seat || rng.int(2) ? null : PROFILE_IDS[rng.int(4)]))
        const { best, okay, to, numbers, assumptions, why } = advise(view, known)
        const allowed = [...(legal.canCheck ? ['check'] : ['fold', 'call']), ...(legal.raise ? [legal.raise.type] : [])]
        assert.ok(best.length && [...best, ...okay].every((m) => allowed.includes(m)), `${best} ${okay} tra ${allowed}`)
        assert.ok(new Set([...best, ...okay]).size === best.length + okay.length)
        const raises = [...best, ...okay].some((m) => m === 'bet' || m === 'raise')
        assert.equal(to !== null, raises)
        if (to !== null) assert.ok(Number.isInteger(to) && to >= legal.raise!.min && to <= legal.raise!.max)
        for (const n of Object.values(numbers)) assert.ok(n === null || Number.isFinite(n))
        assert.ok(numbers.equity >= 0 && numbers.equity <= 1)
        assert.equal(assumptions.length, view.seats.filter((s, i) => i !== seat && !s.folded && (legal.canCheck || s.allIn || s.committed === view.currentBet)).length)
        assert.ok(why.length > 0)
        if (best.includes('fold') && !best.includes('call') && numbers.callEv! > 0) assert.equal(view.street, 'preflop')
      }
      const roll = rng.int(10)
      state = play(state, legal.raise && roll < 2 ? `${legal.raise.type[0]}${roll ? legal.raise.min : legal.raise.max}` : legal.canCheck ? 'k' : roll < 5 ? 'f' : 'c')
    }
  }
  assert.ok(asked > 150, String(asked))
})

test('il conto dei giudizi usa singolare e plurale', () => {
  assert.equal(gradesText(1, 0, 1), '1 buona, 0 al limite, 1 errore')
  assert.equal(gradesText(0, 1, 2), '0 buone, 1 al limite, 2 errori')
})
