import test from 'node:test'
import assert from 'node:assert/strict'
import { assignProfiles, profileBot, PROFILE_IDS, type ProfileId } from '../src/bots/profiles.ts'
import { advise, type Advice } from '../src/coach/advise.ts'
import { suppose } from '../src/coach/assume.ts'
import { isVerdicts, judge } from '../src/coach/judge.ts'
import { numbersText, verdictText } from '../src/coach/text.ts'
import { findTerm } from '../src/course/glossary.ts'
import { parseCards } from '../src/engine/cards.ts'
import type { Action } from '../src/engine/hand.ts'
import { createRng } from '../src/engine/rng.ts'
import { viewFor } from '../src/engine/view.ts'
import type { Combo } from '../src/math/equity.ts'
import { icm } from '../src/math/icm.ts'
import { callRange, pushRange } from '../src/strategy/push.ts'
import { handName, percentOf } from '../src/strategy/ranges.ts'
import { act, createTournament, deal, PRIZES } from '../src/table/tournament.ts'
import { play, setup } from './helpers.ts'

const close = (a: number, b: number, within: number, label = '') => assert.ok(Math.abs(a - b) <= within, `${label} ${a} invece di ${b}`)
interface Spot { stacks: number[]; hole: string; seat?: number; script?: string; board?: string; others?: string; known?: (ProfileId | null)[]; prizes?: number[] | null }
/** Bui 50/100, ante 100 dal big blind, bottone al posto 0: il big blind è il posto 2, chi apre in nove è il posto 3. */
const at = ({ stacks, hole, seat = 0, script = '', board, others }: Spot) => {
  const holes = stacks.map((_, i) => (i === seat ? hole : i === (seat + 1) % stacks.length && others ? others : ''))
  const state = play(setup({ stacks, ante: 100, holes, board }), script)
  assert.equal(state.toAct, seat)
  return viewFor(state, seat)
}
const ask = (spot: Spot): Advice => advise(at(spot), spot.known ?? spot.stacks.map(() => null), spot.prizes === null ? undefined : spot.prizes ?? PRIZES)
const nine = (stack: number) => Array<number>(9).fill(stack)
const BUBBLE = { stacks: [1000, 1000, 1000, 1000], seat: 2, script: 'f f r1000' }

test('sulla bolla un call giusto in fiches diventa un fold: il prezzo si rifà a mano', () => {
  // Foldo e resto con 800: 21,587 punti. Vinco e ho 1900: 37,168. Perdo ed esco quarto: 0. Ne serve il 58,1% invece del 42,1%.
  const chips = ask({ ...BUBBLE, hole: 'Ks 2d', prizes: [100] })
  const prizes = ask({ ...BUBBLE, hole: 'Ks 2d' })
  assert.deepEqual([chips.best, prizes.best], [['call'], ['fold']])
  close(prizes.numbers.required!, 0.5808, 0.0001)
  close(prizes.prize!.chips!, 800 / 1900, 1e-9)
  close(chips.numbers.required!, 800 / 1900, 1e-9)
  close(prizes.prize!.fold, 21.587, 0.001)
  // Con chi divide resto con 950: 24,24 punti, più della metà di 37,17.
  const shared = icm([1000, 1050, 950, 1000], PRIZES)[2]
  const line = prizes.calc.find((each) => each.startsWith('Se chiami, in media'))!
  const [won, whole, split, half] = [...line.matchAll(/\d+,\d+/g)].map(([n]) => Number(n.replace(',', '.')))
  assert.deepEqual([whole, half], [37.17, Number(shared.toFixed(2))], line)
  close(prizes.prize!.play, (won * 37.168 + split * shared) / 100, 0.03, line)
  close(prizes.numbers.equity, (won + split / 2) / 100, 0.001)
  assert.deepEqual([prizes.basis, prizes.topic, prizes.prize!.move], ['calcolo', 'push-fold', 'call'])
  assert.ok(prizes.why.some((line) => /In fiches basterebbe 42,1%, in premi serve 58,1%.*esci senza premio/.test(line)), prizes.why.join('\n'))
  assert.ok(prizes.calc.includes('Prezzo in premi: (21,59 − 0,00) / (37,17 − 0,00) = 58,1%.'), prizes.calc.join('\n'))
  const last = prizes.calc.at(-1)!.match(/: (.*) − (.*) = −(.*) punti/)!.slice(1).map((n) => Number(n.replace(',', '.')))
  close(last[1] - last[0], last[2], 1e-9, 'la sottrazione torna con i numeri scritti')
  assert.match(numbersText(prizes.numbers, prizes.prize), /ne serve 58,1% \(in fiches 42,1%\), call contro fold −.* punti di montepremi/)
})

test('con un premio solo, o in due, i premi danno il consiglio delle fiches', () => {
  const spots: Spot[] = [
    ...['Ks 2d', 'As Jd', '7s 2d', '9s 8s'].map((hole) => ({ ...BUBBLE, hole })),
    { stacks: nine(1000), seat: 2, script: 'r1000 f f f f f f f', hole: 'As Jd' },
    { stacks: [1000, 2500, 1700], seat: 2, script: 'r1000 r2500', hole: 'Ts Td' },
    { stacks: [3000, 3000, 3000], seat: 2, script: 'r250 f c k b2750', board: 'Kh 8d 3c', hole: 'Ks 9d' },
  ]
  for (const spot of spots) {
    const { numbers, prize, calc } = ask({ ...spot, prizes: [100] })
    close(numbers.required!, prize!.chips!, 0.012, `${spot.hole} ${calc.join('\n')}`)
    const total = spot.stacks.reduce((a, b) => a + b)
    close(prize!.play - prize!.fold, (numbers.callEv! / total) * 100, 1.2, spot.hole)
  }
  for (const hole of ['Ks 2d', '7s 2d', 'Qs Td']) {
    const { numbers, prize } = ask({ stacks: [900, 2100], seat: 1, script: 'r900', hole })
    close(numbers.required!, prize!.chips!, 1e-9, hole)
  }
})

test('chi entra per primo con 12 big blind o meno segue la tabella, e mette tutto', () => {
  const table = new Set(pushRange(8, 10).map(handName))
  for (const hole of ['As Ts', 'As 9d', '2s 2d', 'Ks Qs', '7s 2d', 'Qs Jd']) {
    const { best, to, basis, topic, numbers, why } = ask({ stacks: nine(1000), seat: 3, hole })
    const inside = table.has(handName(parseCards(hole) as Combo))
    assert.deepEqual([best, to, basis, topic], [[inside ? 'raise' : 'fold'], inside ? 1000 : null, 'regola', 'push-fold'], hole)
    assert.deepEqual([numbers.required, numbers.callEv], [null, null])
    assert.match(why[0], /tabella degli all-in con 8 giocatori dietro/)
  }
  // Sopra i 12 big blind valgono le regole del cash, con importi a multipli di 25.
  const deep = ask({ stacks: nine(1300), seat: 3, hole: 'As Ad' })
  assert.deepEqual([deep.topic, deep.to], ['preflop-apertura', 300])
  assert.equal(ask({ stacks: nine(1200), seat: 3, hole: 'As Ad' }).topic, 'push-fold')
  // Contano le fiches in gioco: chi ne ha tante contro tutti corti mette solo quello che possono perdere.
  const big = ask({ stacks: [1000, 1000, 1000, 9000, 1000], seat: 3, hole: 'As Ad' })
  assert.deepEqual([big.topic, big.to], ['push-fold', 1000])
})

test('dal big blind, se qualcuno è entrato con un call, non si folda mai gratis', () => {
  const spot = { stacks: [1000, 1000, 1000, 1000, 1000], seat: 2, script: 'f f c f' }
  const [strong, weak] = ['As Kd', '7s 2d'].map((hole) => ask({ ...spot, hole }))
  assert.deepEqual([strong.best, strong.okay, weak.best, weak.okay], [['raise'], ['check'], ['check'], []])
})

test('in due decide il calcolo, e sopra i 12 big blind il coach dice che manca una tabella', () => {
  const push = new Set(pushRange(1, 8).map(handName))
  for (const hole of ['Js 7d', '7s 2d', 'As 2d']) {
    const { best, okay, basis, topic, prize } = ask({ stacks: [800, 1200], hole })
    assert.deepEqual(okay, ['call'], 'dallo small blind si può anche fare call')
    assert.equal(best[0], push.has(handName(parseCards(hole) as Combo)) ? 'raise' : 'fold', hole)
    assert.deepEqual([basis, topic, prize!.move, prize!.to], ['calcolo', 'push-fold', 'raise', 800])
  }
  assert.match(ask({ stacks: [4000, 5000], hole: 'As Kd' }).why[0], /In due non c’è una tabella affidabile/)
})

test('se il conto in premi contraddice la tabella, nessuna delle due mosse è un errore', () => {
  const spot = { stacks: [1000, 3000, 3000, 1000], script: 'f', hole: 'Ks 7s' }
  const advice = ask(spot)
  assert.deepEqual(advice.best, ['fold', 'raise'], 'prima la mossa che dicono i premi')
  assert.ok(advice.prize!.play < advice.prize!.fold)
  assert.ok(advice.why.some((line) => line.includes('dice il contrario')))
  for (const action of [{ type: 'fold' }, { type: 'raise', to: 1000 }] as Action[]) assert.equal(judge(advice, action, 0).grade, 'al limite')
  const clear = ask({ ...spot, hole: 'As Ad' })
  assert.deepEqual([clear.best, clear.prize!.play > clear.prize!.fold], [['raise'], true])
  // Con più di tre giocatori dietro il conto non si fa.
  assert.equal(ask({ stacks: nine(1000), seat: 3, hole: 'As Ad' }).prize, undefined)
})

test('il conto in premi controlla la tabella quando dietro restano al massimo tre giocatori, a qualunque tavolo', () => {
  // Due sono quasi fuori: l'all-in del solo small blind contro chi lo copre rischia un premio quasi sicuro.
  const risky = found([600, 7600, 60000, 500, 21300], 0, 800, 1, 'Qs 5d', 'f f f')
  assert.ok(risky.prize!.play < risky.prize!.fold - 1)
  assert.deepEqual(risky.best, ['fold', 'raise'])
  const button = { stacks: nine(1000), seat: 0, hole: 'As Ad' }
  assert.ok(ask({ ...button, script: 'f f f f f f' }).prize, 'bottone: due dietro')
  assert.ok(ask({ ...button, seat: 8, script: 'f f f f f' }).prize, 'tre dietro')
  assert.equal(ask({ ...button, seat: 7, script: 'f f f f' }).prize, undefined, 'quattro dietro')
})

test('dallo small blind, con qualcuno entrato in call, chiamare non è un errore se l’equity supera il prezzo', () => {
  const stacks = [20000, 4000, 9000, 14000, 18000, 25000]
  const cheap = found(stacks, 0, 400, 1, '7s 6s', 'c c f c')
  assert.deepEqual([cheap.best, cheap.okay], [['fold'], ['call']])
  assert.ok(cheap.why.some((line) => /costa 200, hai il 20% di equity e ne serve l’8%/.test(line)), cheap.why.join('\n'))
  // Dal bottone no: paga un big blind intero.
  assert.ok(!found([4000, 20000, 20000, 20000], 0, 400, 0, '7s 6s', 'c').okay.includes('call'))
  // Se il call è già la mossa consigliata non si ripete.
  const all = found([20000, 400, 9000, 14000, 18000, 25000], 0, 400, 1, 'As Ad', 'c c f c')
  assert.deepEqual([all.best, all.okay], [['call'], []])
})

test('senza small blind il bottone spinge con le mani del calcolo rifatto', () => {
  const stacks = [4000, 20000, 20000, 20000, 26000]
  const without = found(stacks, 0, 800, 0, 'Ts 2d', 'f f f', { deadSmall: true })
  assert.match(without.why[0], /Non è nella tabella degli all-in con un giocatore dietro: il 67%/)
  const view = viewFor(play(setup({ stacks, button: 0, blinds: [400, 800], ante: 800, deadSmall: true }), 'f f f r4000'), 1)
  const range = suppose(view, stacks.map(() => null), true).find(({ seat }) => seat === 0)!.before
  assert.equal(Math.round(percentOf(range)), 67, 'anche chi gli risponde lo sa')
})

test('chi ha ancora giocatori dietro chiede più equity per chiamare; chi chiude la mano no', () => {
  const early = ask({ stacks: nine(1000), seat: 4, script: 'r1000', hole: 'As Td' })
  assert.deepEqual(early.best, ['fold'])
  close(early.numbers.required!, 0.5 + 0.03, 0.002)
  assert.ok(early.calc.some((line) => line.startsWith('Più 3,0 punti di equity, perché in 7 possono ancora chiamare')))
  const last = ask({ stacks: nine(1000), seat: 2, script: 'r1000 f f f f f f f', hole: 'As Td' })
  assert.ok(!last.calc.some((line) => line.startsWith('Più ')))
  assert.ok(last.numbers.required! < early.numbers.required!)
})

test('se è solo la regola dei giocatori dietro a far foldare, il coach non lo chiama calcolo e il call non è un errore', () => {
  const ranks = '23456789TJQKA'
  let seen = 0
  for (let high = 6; high < 13; high++) for (let low = 4; low < high; low++) {
    const { best, okay, basis, prize, numbers, why } = ask({ stacks: nine(500), seat: 4, script: 'r500', hole: `${ranks[high]}s ${ranks[low]}s` })
    if (numbers.equity > numbers.required! - 0.03 || prize!.play <= prize!.fold) continue
    seen++
    assert.deepEqual([best, okay, basis], [['fold'], ['call'], 'regola'], `${ranks[high]}${ranks[low]}s`)
    assert.ok(why.some((line) => /Il solo conto direbbe (call|che call e fold)/.test(line)), why.join('\n'))
  }
  assert.ok(seen > 0, 'il caso capita')
  // Dove il conto da solo basta a foldare, resta un calcolo.
  const clear = ask({ stacks: nine(500), seat: 4, script: 'r500', hole: '7s 2d' })
  assert.deepEqual([clear.best, clear.okay, clear.basis], [['fold'], [], 'calcolo'])
})

/** Casi trovati da una verifica indipendente, con i bui di quel livello. */
const found = (stacks: number[], button: number, bigBlind: number, seat: number, hole: string, script: string, more: { deadSmall?: true } = {}, prizes: number[] | undefined = PRIZES) => {
  const state = play(setup({ stacks, button, blinds: [bigBlind / 2, bigBlind], ante: bigBlind, holes: stacks.map((_, i) => (i === seat ? hole : '')), ...more }), script)
  assert.equal(state.toAct, seat)
  return advise(viewFor(state, seat), stacks.map(() => null), prizes)
}

test('chi è all-in solo per il buio non fa partire il conto in premi, se altri devono ancora parlare', () => {
  for (const advice of [found([14150, 18950, 56900, 25], 1, 400, 0, 'Js 6d', ''), found([24000, 20000, 15600, 400, 15000, 15000], 1, 800, 4, 'As Kd', '')]) {
    assert.deepEqual([advice.topic, advice.prize], ['preflop-apertura', undefined])
    assert.ok(!advice.why.some((line) => /equity in più|solo conto/.test(line)), advice.why.join('\n'))
  }
  assert.deepEqual(found([14150, 18950, 56900, 25], 1, 400, 0, 'Js 6d', '').okay, [], 'un limp con J6o resta un errore')
})

test('anche un call quasi pari, che solo la regola dei giocatori dietro fa foldare, non è un errore', () => {
  const advice = found([13175, 5400, 13750, 24025, 18850, 4775, 10025], 0, 400, 6, 'Ad 6d', 'f f r4775')
  assert.ok(advice.prize!.play < advice.prize!.fold)
  assert.deepEqual([advice.best, advice.okay, advice.basis], [['fold'], ['call'], 'regola'])
  assert.ok(advice.why.some((line) => line.includes('Il solo conto direbbe che call e fold valgono quasi uguale')), advice.why.join('\n'))
})

test('isolare un all-in corto con le mani più forti non è un errore, anche se qualcuno ha già chiamato', () => {
  const stacks = [15000, 1600, 25000, 20000, 25000, 3400]
  for (const [hole, script] of [['As Ks', 'r1600 c f'], ['As Ks', 'r1600 c c'], ['Qs Qd', 'r1600 c c']]) {
    const advice = found(stacks, 4, 400, 4, hole, script)
    assert.ok([...advice.best, ...advice.okay].includes('raise'), `${hole} ${script}`)
  }
  assert.ok(!found(stacks, 4, 400, 4, '9s 8s', 'r1600 c f').okay.includes('raise'))
  // Lo stesso sopra i 12 big blind: due all-in da 15, e dietro qualcuno con tante fiches.
  const deep = found([25000, 6000, 6000, 25000, 25000, 25000], 4, 400, 3, 'As Ks', 'r6000 c')
  assert.ok(deep.topic === 'preflop-risposta' && deep.numbers.equity < 0.5 && deep.okay.includes('raise'), JSON.stringify(deep))
})

test('con pochissime fiches e più all-in il prezzo in premi non scende sotto zero', () => {
  const { numbers, why, best } = found([1400, 75625, 7475, 25, 100, 1000, 4350], 6, 3000, 3, '9d 3c', 'r7475')
  assert.deepEqual([numbers.required, best], [0, ['call']])
  assert.ok(!why.some((line) => line.includes('−')), why.join('\n'))
})

test('con mezzo big blind e mani forti si chiama, anche con altri dietro', () => {
  for (const [stack, hole] of [[400, 'As Kd'], [400, 'Ks Kd'], [800, 'Ks Qs'], [1200, 'Ts 9s']] as [number, string][]) {
    const { best, numbers } = found([25000, stack, 20000, 20000, 15000, 9200], 3, 800, 1, hole, 'r2400')
    assert.equal(best[0], 'call', `${stack} ${hole} ${JSON.stringify(numbers)}`)
  }
})

test('senza small blind il bottone non è lo small blind', () => {
  const button = found([4000, 20000, 20000, 20000, 26000], 0, 800, 0, '7s 2d', 'f f f', { deadSmall: true })
  assert.ok(!button.okay.includes('call') && !button.why.some((line) => line.includes('small blind')), button.why.join('\n'))
})

test('se il conto in premi è pari entro il suo errore, nessuna delle due mosse è un errore', () => {
  let even = 0
  for (const hole of ['Ks 7s', 'Qs 5s', 'Js 7s', 'Ts 6s', '9s 6s', 'Ks 5d', 'Qs 9d', 'Js 9d', 'Ts 9d', '8s 5s', '7s 5s', 'Qs 3s', 'Ks 4d', 'Qs 8d', 'Js 8d']) {
    for (const stacks of [[3000, 1000, 1000, 1000], [2000, 1000, 1000, 1000], [1000, 1000, 1000, 1000]]) {
      const { best, prize, why } = ask({ stacks, script: 'f', hole })
      if (Math.abs(prize!.play - prize!.fold) > prize!.error) continue
      even++
      assert.equal(best.length, 2, hole)
      assert.equal(best[0] === 'raise', why[0].startsWith('È nella'), 'a parità viene prima la tabella')
      assert.ok(why.some((line) => line.includes('quasi lo stesso')) && !why.some((line) => line.includes('contrario')), why.join('\n'))
    }
  }
  assert.ok(even > 0, 'il caso capita')
})

test('i conti di un all-in contro un raise normale dicono che cosa suppongono, e non lo chiamano call', () => {
  const { calc } = ask({ stacks: [3000, 3000, 1000, 3000], seat: 2, script: 'r250 f f', hole: 'As Ad' })
  assert.match(calc[0], /come se P3 avesse già messo 900/)
  assert.ok(calc.some((line) => line.startsWith('Premio atteso dell’all-in')) && !calc.some((line) => line.includes('call')), calc.join('\n'))
})

test('con qualcuno già dentro si conta contro tutti, e chi ha chiamato ha mani buone', () => {
  const spot: Spot = { stacks: [1000, 1000, 1000, 1000, 1000], seat: 2, script: 'r1000 f c f', hole: 'As Td' }
  const view = at(spot)
  const [caller, pusher] = [0, 3].map((seat) => suppose(view, Array(5).fill(null), true).find((s) => s.seat === seat)!)
  assert.match(pusher.text, /all-in con pochi big blind, vale la tabella/)
  assert.match(caller.text, /ha chiamato un all-in con pochi big blind/)
  assert.ok(percentOf(caller.before) < percentOf(pusher.before))
  assert.ok(caller.before.some((combo) => handName(combo) === 'AA'), 'chi chiama un all-in può avere anche gli assi')
  const { numbers, calc } = ask(spot)
  // Di fiches ne posso pareggiare 900: dei due all-in contano quelle, più i bui e l'ante.
  assert.equal(numbers.pot, 900 + 900 + 50 + 100 + 100)
  assert.ok(calc.some((line) => line.includes('Gli esiti contro tutti insieme sono simulati')))
  // Con chi ha già chiamato la regola dei giocatori dietro non si usa: lo dice il conto, che suppone il fold degli altri.
  const more = ask({ ...spot, seat: 1, script: 'r1000 f c' })
  assert.ok(!more.calc.some((line) => line.startsWith('Più ')) && more.calc.some((line) => line.startsWith('Deve ancora rispondere P2')))
  const isolated = suppose(at({ stacks: [1000, 1000, 1000, 500], seat: 2, script: 'r500 f r1000', hole: 'As Td' }), Array(4).fill(null), true)
  assert.match(isolated.find(({ seat }) => seat === 1)!.text, /ha risposto a un raise con un all-in/)
  const alone = ask({ ...spot, script: 'r1000 f f f' })
  assert.ok(numbers.equity < alone.numbers.equity - 0.1)
})

test('contro un raise normale con pochi big blind si conta tutto lo stack: all-in o fold, e dal big blind anche call', () => {
  const spot = { stacks: [3000, 3000, 1000, 3000], seat: 2, script: 'r250 f f' }
  const [strong, weak] = ['As Ad', '7s 2d'].map((hole) => ask({ ...spot, hole }))
  assert.deepEqual([strong.best, strong.okay, strong.to, strong.basis], [['raise'], ['call'], 900, 'regola'])
  assert.deepEqual([weak.best, weak.topic, weak.numbers.call], [['fold'], 'push-fold', 800])
  assert.ok(strong.why.some((line) => line.includes('conto come se P3 mettesse tutto')))
  // Le fiches in tutto restano 10.000: se foldo ne ho 800.
  close(ask({ ...spot, hole: '7s 2d', prizes: [100] }).prize!.fold, 8, 1e-9)
  // Dal bottone non si chiama per vedere: o tutto o niente.
  const button = ask({ stacks: [1000, 3000, 3000, 3000], script: 'r250', hole: 'As Ad' })
  assert.deepEqual([button.best, button.okay, button.to], [['raise'], [], 1000])
})

test('un all-in grosso sulla bolla: neanche QQ rilancia per regola se i premi dicono fold', () => {
  const spot = { stacks: [2000, 6000, 6000, 1000], seat: 2, script: 'f f r6000', hole: 'Ts Td' }
  const [prizes, chips] = [PRIZES, [100]].map((list) => ask({ ...spot, prizes: list }))
  assert.equal(prizes.topic, 'difesa-bb')
  assert.ok(prizes.numbers.required! > chips.numbers.required! + 0.1)
  const strong = ask({ stacks: [6000, 6000, 6000, 3000], seat: 0, script: 'r3000', hole: 'Qs Qd' })
  assert.notEqual(strong.best[0], 'raise')
  assert.equal(strong.basis, 'calcolo', 'decide il prezzo, non la regola del raise per valore')
})

test('fuori dagli all-in il coach scrive il bubble factor, e foldare per poco non è un errore', () => {
  const spot = { stacks: [3000, 3000, 3000, 3000], seat: 2, script: 'f r300 f c k b400', board: 'Jh 8d 3c' }
  const bubble = ask({ ...spot, hole: 'As Js' })
  assert.ok(bubble.why.some((line) => /\[\[Bubble factor\]\] 1,9 contro P0/.test(line)), bubble.why.join('\n'))
  assert.ok(findTerm('Bubble factor'), 'è nel glossario')
  assert.ok(!bubble.okay.includes('fold'), 'con tanta equity foldare resta un errore')
  assert.equal(bubble.prize, undefined)
  // Un call giusto in fiches per pochi punti: in torneo si può foldare, nel cash no.
  let seen = 0
  for (const hole of ['9s 9d', 'As 8s', '8s 7s', 'Ks Qs', 'Ts 9s', '7s 7d', 'As Ks', 'Qs Td', '5s 5d', 'Ah 4h', 'Kh Th', '4s 3s']) {
    for (const bet of [200, 400, 600, 900]) {
      const script = `f r300 f c k b${bet}`
      const [event, cash] = [PRIZES, null].map((prizes) => ask({ ...spot, script, hole, prizes }))
      if (event.prize || cash.best[0] !== 'call' || cash.best.length > 1) continue
      const { equity, required } = event.numbers
      const careful = (required! * 1.9) / (required! * 1.9 + 1 - required!)
      if (Math.abs(equity - careful) < 0.02) continue
      assert.equal(event.okay.includes('fold'), equity < careful, `${hole} ${bet}`)
      if (event.okay.includes('fold')) {
        seen++
        assert.ok(!cash.okay.includes('fold') && event.why.some((line) => line.includes('Foldare qui non è un errore')))
      }
    }
  }
  assert.ok(seen > 0, 'il caso capita')
  // In due perdere e vincere pesano uguale.
  const two = ask({ stacks: [3000, 3000], seat: 0, script: 'r300 c b400', board: 'Jh 8d 3c', hole: 'As Js' })
  assert.ok(!two.why.some((line) => line.includes('Bubble')))
})

test('le mani che suppongo per chi chiama il mio all-in vengono dal prezzo di ognuno', () => {
  const { calc } = ask({ stacks: [1000, 1000, 1000], hole: 'Ks 7s' })
  const push = pushRange(2, 10)
  // Lo small blind aggiunge 950 a un piatto di 1250 e ha ancora uno dietro; il big blind 800 a 1150.
  const small = percentOf(callRange(push, 950 / 2200, { behind: 1, stack: 10 }))
  const big = percentOf(callRange(push, 800 / 1950, { behind: 0, stack: 9 }))
  assert.ok(small < big)
  assert.ok(calc[0].includes(`P1 con il ${Math.round(small)}%, P2 con il ${Math.round(big)}%`), `${calc[0]} ${small} ${big}`)
})

test('in torneo gli importi sono multipli della fiche più piccola', () => {
  const spot = { stacks: [9000, 9000, 9000, 9000], seat: 2, script: 'f r310 f c', board: 'Jh 8d 3c', hole: 'As Js' }
  assert.deepEqual([ask(spot).to, ask({ ...spot, prizes: null }).to], [375, 385], 'metà di un piatto da 770')
})

test('con il punto imbattibile al river non si folda mai, neanche sulla bolla', () => {
  for (const [hole, board] of [['As 2d', 'Ks Qs Js Ts 3h'], ['2c 3d', 'As Ks Qs Js Ts'], ['9c 9d', '9h 9s 2c 4d 7h']]) {
    for (const bet of [200, 900, 2700]) {
      const { best, okay } = ask({ stacks: [3000, 3000, 3000, 3000], seat: 2, script: `f r300 f c k k k k k b${bet}`, hole, board })
      assert.ok(![...best, ...okay].includes('fold'), `${hole} ${bet}`)
    }
  }
})

test('il consiglio non cambia con le carte nascoste; un profilo visibile sì', () => {
  const spots: Spot[] = [
    { ...BUBBLE, hole: 'Ks 9d' }, { stacks: [1000, 3000, 3000, 1000], script: 'f', hole: 'Ks 7s' },
    { stacks: [3000, 3000, 1000, 3000], seat: 2, script: 'r250 f f', hole: 'Ks 9s' }, { stacks: nine(1000), seat: 3, hole: 'As 9d' },
  ]
  for (const spot of spots) assert.deepEqual(ask({ ...spot, others: '4c 4d' }), ask({ ...spot, others: 'Ac Ah' }))
  const by = PROFILE_IDS.map((id) => ask({ ...BUBBLE, hole: 'Ks 9d', known: [null, id, null, null] }).numbers.equity)
  const unknown = ask({ ...BUBBLE, hole: 'Ks 9d' }).numbers.equity
  const [roccia, station, solido, maniaco] = by
  assert.ok(roccia < station && station < solido && solido < maniaco && solido === unknown, String(by))
  // Anche chi deve ancora chiamare il mio all-in.
  const calls = PROFILE_IDS.map((id) => ask({ stacks: [1000, 1000, 1000], hole: 'Ks 7s', known: [null, id, id] }).calc[0])
  assert.equal(new Set(calls).size, 4, calls.join('\n'))
})

test('il voto di un errore costa punti di montepremi, e solo per la mossa calcolata', () => {
  const advice = ask({ ...BUBBLE, hole: '7s 2d' })
  const wrong = judge(advice, { type: 'call' }, 3)
  assert.deepEqual([wrong.grade, wrong.unit, wrong.topic], ['errore', 'premio', 'push-fold'])
  close(wrong.cost!, advice.prize!.fold - advice.prize!.play, 1e-9)
  assert.match(verdictText(wrong), /In media costa \d+,\d punti di montepremi su 100\./)
  assert.ok(isVerdicts([wrong], 4) && !isVerdicts([{ ...wrong, unit: 'fiches' }], 4))
  const good = judge(advice, { type: 'fold' }, 3)
  assert.deepEqual([good.grade, good.cost, 'unit' in good], ['buona', 0, false])
  // Foldare gli assi costa; un raise piccolo con una mano da foldare è un errore, ma quanto costi non si sa.
  const three = { stacks: [1000, 1000, 1000] }
  const fold = judge(ask({ ...three, hole: 'As Ad' }), { type: 'fold' }, 0)
  assert.deepEqual([fold.grade, fold.unit], ['errore', 'premio'])
  const weak = ask({ ...three, hole: '7s 2d' })
  assert.deepEqual(weak.best, ['fold'])
  assert.equal(judge(weak, { type: 'raise', to: 200 }, 0).cost, null)
  assert.ok(judge(weak, { type: 'raise', to: 1000 }, 0).cost! > 0)
  assert.match(verdictText({ grade: 'errore', cost: 0.01, unit: 'premio', best: ['fold'] }), /meno di 0,1 punti/)
  assert.match(verdictText({ grade: 'errore', cost: 0.7, best: ['fold'] }, null, 100), /0,7 fiches \(meno di 0,1 big blind\)\./)
  assert.match(verdictText({ grade: 'errore', cost: 250, best: ['fold'] }, null, 100), /250,0 fiches \(2,5 big blind\)\./)
})

test('senza premi il consiglio è quello del cash, anche con pochi big blind', () => {
  const { topic, prize } = ask({ stacks: nine(1000), seat: 3, hole: 'As 9d', prizes: null })
  assert.deepEqual([topic, prize], ['preflop-apertura', undefined])
})

test('in tornei interi ogni consiglio è una mossa possibile, con numeri veri', () => {
  const topics = new Set<string>()
  for (let i = 0; i < 6; i++) {
    let tournament = createTournament(`t${i}`, `coach${i}`)
    const rng = createRng(`coach${i}/bot`)
    const profiles = new Map(assignProfiles(`coach${i}`, 9).map((id, seat) => [tournament.players[seat].id, id ?? 'solido'] as [string, ProfileId]))
    while (!tournament.place) {
      tournament = deal(tournament)
      while (tournament.hand!.toAct !== null) {
        const seat = tournament.hand!.toAct!
        const view = viewFor(tournament.hand!, seat)
        if (seat === 0) {
          const { best, okay, to, numbers, prize, topic, why, calc } = advise(view, view.seats.map(() => null), PRIZES)
          topics.add(topic)
          const legal = view.legal!
          for (const move of [...best, ...okay]) {
            assert.ok(move === 'fold' ? !legal.canCheck : move === 'check' ? legal.canCheck : move === 'call' ? legal.callAmount > 0 : legal.raise?.type === move, `${move} ${JSON.stringify(legal)}`)
          }
          assert.equal(new Set([...best, ...okay]).size, best.length + okay.length)
          if (to !== null) assert.ok(Number.isInteger(to) && to >= legal.raise!.min && to <= legal.raise!.max, String(to))
          for (const n of [...Object.values(numbers), ...(prize ? [prize.fold, prize.play, prize.error] : [])]) assert.ok(n === null || Number.isFinite(n), JSON.stringify(numbers))
          assert.ok(![...why, ...calc].some((line) => /NaN|undefined|Infinity|null/.test(line)), [...why, ...calc].join('\n'))
        }
        tournament = act(tournament, profileBot(view, profiles.get(view.seats[seat].id)!, rng, PRIZES))
      }
    }
  }
  assert.ok(topics.has('push-fold') && topics.size >= 5, [...topics].join())
})
