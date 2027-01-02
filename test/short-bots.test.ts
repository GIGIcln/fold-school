import test from 'node:test'
import assert from 'node:assert/strict'
import { PROFILE_IDS, profileBot, SHORT, type ProfileId } from '../src/bots/profiles.ts'
import { cardName, fullDeck, parseCards } from '../src/engine/cards.ts'
import { createRng } from '../src/engine/rng.ts'
import { viewFor } from '../src/engine/view.ts'
import { allCombos } from '../src/math/equity.ts'
import { pushRange } from '../src/strategy/push.ts'
import { handName } from '../src/strategy/ranges.ts'
import { PRIZES } from '../src/table/tournament.ts'
import { play, setup } from './helpers.ts'

const BIG = 100
interface Point { stacks: number[]; script?: string; seat: number; button?: number; prizes?: number[] | null; board?: string; deadSmall?: true }

/** La mossa di torneo con ogni mano possibile: bui 50/100, ante 100. Gli stack sono in big blind. Basta una combinazione per nome. `prizes: null` è il cash. */
function everyHand(profile: ProfileId, { stacks, script = '', seat, button = 0, prizes = PRIZES, board = '', deadSmall }: Point) {
  return [...Map.groupBy(allCombos(parseCards(board)), handName)].map(([name, [combo, ...rest]]) => {
    const others = fullDeck().filter((card) => !combo.includes(card) && !parseCards(board).includes(card))
    const holes = stacks.map((_, i) => (i === seat ? combo : others.splice(0, 2)).map(cardName).join(' '))
    const state = play(setup({ stacks: stacks.map((stack) => stack * BIG), button, ante: BIG, holes, board, deadSmall }), script)
    assert.equal(state.toAct, seat)
    return { name, weight: rest.length + 1, move: profileBot(viewFor(state, seat), profile, createRng('x'), prizes ?? undefined) }
  })
}
type Hands = ReturnType<typeof everyHand>
const goesOn = (hands: Hands) => hands.reduce((sum, { move, weight }) => sum + (move.type === 'fold' || move.type === 'check' ? 0 : weight), 0) / 13.26
const playing = (hands: Hands) => new Set(hands.filter(({ move }) => move.type !== 'fold' && move.type !== 'check').map(({ name }) => name))
const each = (measure: (id: ProfileId) => number) => Object.fromEntries(PROFILE_IDS.map((id) => [id, measure(id)])) as Record<ProfileId, number>

const NINE = Array<number>(9).fill(10)

test('con 12 big blind o meno si entra solo in all-in, e il solido segue le tabelle', () => {
  for (const profile of PROFILE_IDS) {
    for (const { move } of everyHand(profile, { stacks: NINE, seat: 3 })) {
      assert.ok(move.type === 'fold' || (move.type === 'raise' && move.to === 1000), `${profile}: ${JSON.stringify(move)}`)
    }
  }
  const folds = (n: number) => Array(n).fill('f').join(' ')
  for (const [seat, behind] of [[3, 8], [6, 5], [8, 3], [0, 2]]) {
    const range = new Set(pushRange(behind, 10).map(handName))
    assert.deepEqual(playing(everyHand('solido', { stacks: NINE, seat, script: folds(8 - behind) })), range, `${behind} dietro`)
  }
  // In due, al bottone: lo stack giocabile è quello del big blind, che ha pagato l'ante.
  assert.deepEqual(playing(everyHand('solido', { stacks: [10, 10], seat: 0 })), new Set(pushRange(1, 9).map(handName)))
})

test('senza small blind il bottone spinge meno, e chi risponde lo sa', () => {
  const stacks = Array<number>(5).fill(10)
  const button = { stacks, seat: 0, script: 'f f f' }
  assert.deepEqual(playing(everyHand('solido', { ...button, deadSmall: true })), new Set(pushRange(1, 9, true).map(handName)), 'al big blind, pagato l’ante, ne restano 9')
  const facing = (deadSmall?: true) => goesOn(everyHand('solido', { stacks, seat: 1, button: deadSmall ? 0 : 4, script: 'f f f r1000', prizes: [100], deadSmall }))
  // Spinge il posto 0: da bottone senza small blind, oppure da small blind. Il prezzo è lo stesso, le mani di chi spinge no.
  assert.ok(facing(true) < facing() - 3, `${facing(true)} ${facing()}`)
})

test('con mezzo big blind si chiama quasi con tutto, anche con altri dietro', () => {
  const hands = everyHand('solido', { stacks: [30, 30, 30, 30, 0.5, 30], seat: 4, script: 'r300' })
  assert.ok(goesOn(hands) > 60, String(goesOn(hands)))
})

test('sopra i 12 big blind, e nel cash, si gioca come prima', () => {
  assert.equal(SHORT, 12)
  const opens = (stack: number, prizes: number[] | undefined) => {
    const state = setup({ stacks: NINE.map(() => stack * BIG), ante: BIG, holes: NINE.map((_, i) => (i === 3 ? 'As Ad' : '')) })
    const move = profileBot(viewFor(state, 3), 'solido', createRng('x'), prizes)
    return 'to' in move ? move.to : move.type
  }
  assert.deepEqual([opens(12, PRIZES), opens(12.5, PRIZES), opens(12, undefined)], [1200, 300, 300])
})

test('conta lo stack effettivo: chi ha tanto entra per quello che possono perdere gli altri', () => {
  const stacks = NINE.map((_, i) => (i === 3 ? 80 : 8))
  const moves = everyHand('solido', { stacks, seat: 3 }).map(({ move }) => move).filter((move) => 'to' in move)
  assert.ok(moves.length > 0 && moves.every((move) => 'to' in move && move.to === 800), 'mette in gioco 8 big blind, non 80')
  assert.deepEqual(playing(everyHand('solido', { stacks, seat: 3 })), new Set(pushRange(8, 8).map(handName)))
})

test('a 10 big blind i profili restano distinguibili: chi spinge di più e chi chiama di più', () => {
  const pushes = each((id) => goesOn(everyHand(id, { stacks: NINE, seat: 3 })))
  const calls = each((id) => goesOn(everyHand(id, { stacks: NINE, seat: 2, script: 'r1000 f f f f f f f' })))
  const label = JSON.stringify({ pushes, calls })
  assert.ok(pushes.roccia * 1.3 < pushes.station && pushes.station * 1.15 < pushes.solido && pushes.solido * 1.3 < pushes.maniaco, label)
  assert.ok(calls.roccia * 1.3 < calls.solido && calls.solido * 1.3 < calls.maniaco && calls.maniaco * 1.1 < calls.station, label)
})

test('contro un all-in corto si suppone la tabella di chi è corto, non quella da 100 big blind', () => {
  // Lo small blind in nove a 10 big blind spinge con circa il 72% delle mani: il big blind deve chiamare largo.
  const wide = goesOn(everyHand('solido', { stacks: NINE, seat: 2, script: 'f f f f f f f r1000', prizes: [100] }))
  const tight = goesOn(everyHand('solido', { stacks: NINE, seat: 2, script: 'r1000 f f f f f f f', prizes: [100] }))
  assert.ok(wide > 35 && wide < 60, `contro lo small blind ${wide.toFixed(1)}%`)
  assert.ok(tight > 8 && tight < 16, `contro UTG ${tight.toFixed(1)}%`)
})

test('chi ha giocatori dietro, o un call già davanti, chiama di meno', () => {
  for (const profile of ['solido', 'maniaco'] as const) {
    const [first, last] = [[4, 'r1000'], [1, 'r1000 f f f f f f']].map(([seat, script]) => goesOn(everyHand(profile, { stacks: NINE, seat: +seat, script: `${script}`, prizes: [100] })))
    assert.ok(first < last, `${profile}: ${first.toFixed(1)}% subito dopo, ${last.toFixed(1)}% dallo small blind`)
    const over = everyHand(profile, { stacks: NINE, seat: 2, script: 'r1000 c f f f f f f', prizes: [100] })
    const alone = goesOn(everyHand(profile, { stacks: NINE, seat: 2, script: 'r1000 f f f f f f f', prizes: [100] }))
    assert.ok(goesOn(over) < alone, `${profile}: ${goesOn(over).toFixed(1)}% con un call davanti, ${alone.toFixed(1)}% da solo`)
    assert.ok(playing(over).has('AA'))
  }
})

test('chi è corto davanti a un raise normale va all-in o folda', () => {
  const stacks = NINE.map((_, i) => (i === 4 ? 8 : 60))
  for (const profile of PROFILE_IDS) {
    const hands = everyHand(profile, { stacks, seat: 4, script: 'r300' })
    assert.ok(hands.every(({ move }) => move.type === 'fold' || (move.type === 'raise' && move.to === 800)), profile)
    assert.ok(playing(hands).has('AA') && !playing(hands).has('72o'), profile)
  }
})

test('l’ante conta nel prezzo: con l’ante in palio si chiama di più', () => {
  const call = (ante: number) => [...Map.groupBy(allCombos([]), handName)].filter(([, [combo]]) => {
    const others = fullDeck().filter((card) => !combo.includes(card))
    const holes = [others.splice(0, 2), combo, others.splice(0, 2)].map((cards) => cards.map(cardName).join(' '))
    // Il bottone spinge, lo small blind decide; l'ante lo ha messo il big blind, che ne ha in più per pagarlo.
    const state = play(setup({ stacks: [1000, 1000, 1000 + ante], ante, holes }), 'r1000')
    return profileBot(viewFor(state, 1), 'maniaco', createRng('x'), [100]).type === 'call'
  }).length
  assert.ok(call(300) > call(0), `${call(300)} mani contro ${call(0)}`)
})

test('sulla bolla il solido, e solo lui, chiama meno di quanto direbbero le fiches', () => {
  // In quattro, tre premi, stack uguali: perdere costa 1,9 volte quanto rende vincere.
  const spot = { stacks: [10, 10, 10, 10], seat: 2, script: 'f f r1000' }
  for (const profile of PROFILE_IDS) {
    const [bubble, chips] = [PRIZES, [100]].map((prizes) => goesOn(everyHand(profile, { ...spot, prizes })))
    if (profile === 'solido') assert.ok(bubble < chips * 0.6, `${bubble.toFixed(1)}% sulla bolla, ${chips.toFixed(1)}% in fiches`)
    else assert.equal(bubble, chips, profile)
  }
})

test('il prezzo in premi, rifatto a mano', () => {
  // Quattro giocatori con 1000 fiches, premi 50/30/20. Lo small blind va all-in, il big blind ha messo 100 di buio e 100 di ante.
  // Foldo: 800 a me, 1200 a lui. Chiamo e vinco: 1900 a me (900 miei, 900 suoi, 100 di ante) e 100 a lui. Chiamo e perdo: 0, quarto, niente premio.
  // Con l'ICM 800 fiches valgono 21,59 e 1900 ne valgono 37,17: serve il 58,1% di equity. In fiches basta 800 su 1900, il 42,1%.
  const hole = (cards: string) => {
    const state = play(setup({ stacks: [1000, 1000, 1000, 1000], ante: 100, holes: ['', '', cards] }), 'f f r1000')
    return [PRIZES, [100]].map((prizes) => profileBot(viewFor(state, 2), 'solido', createRng('x'), prizes).type)
  }
  assert.deepEqual(hole('Kh 9c'), ['fold', 'call'])
  assert.deepEqual(hole('As Ad'), ['call', 'call'])
})

test('con il punto imbattibile nessuno folda, neanche se i premi direbbero di non rischiare', () => {
  // Scala reale sul board: si divide di sicuro, cioè il 50% di equity, meno di quanto chiede l'ICM.
  const state = play(setup({ stacks: [3000, 3000, 3000, 3000], ante: 100, holes: ['', '', '7d 2c', '6s 5d'], board: 'Ah Kh Qh Jh Th' }), 'f f c k k k k k b2800')
  for (const profile of PROFILE_IDS) assert.equal(profileBot(viewFor(state, 2), profile, createRng('x'), PRIZES).type, 'call', profile)
})

test('la decisione non cambia con le carte che il bot non vede', () => {
  const seen = new Set<string>()
  for (const profile of PROFILE_IDS) for (const script of ['', 'f', 'r1000', 'r1000 c', 'r250']) for (const mine of ['As Kd', '9h 8h', '7c 2d', '5s 5c']) {
    const moves = [['Ah Ac', 'Qs Qd'], ['3h 4d', '2s 6c']].map((rest) => {
      const seat = (3 + script.split(' ').filter(Boolean).length) % 5
      // Le carte che cambiano sono di chi è subito prima e di chi è subito dopo.
      const holes = Array.from({ length: 5 }, (_, i) => (i === seat ? mine : i === (seat + 1) % 5 ? rest[0] : i === (seat + 4) % 5 ? rest[1] : ''))
      const state = play(setup({ stacks: [1000, 1000, 1000, 1000, 1000], ante: 100, holes }), script)
      assert.equal(state.toAct, seat)
      return profileBot(viewFor(state, seat), profile, createRng('x'), PRIZES)
    })
    assert.deepEqual(moves[0], moves[1], `${profile}, ${script}, ${mine}`)
    seen.add(moves[0].type)
  }
  assert.deepEqual(seen, new Set(['raise', 'fold', 'call']))
})

test('chi è già entrato senza rilanciare conta doppio: contro di lui si spinge meno', () => {
  const hands = everyHand('solido', { stacks: [10, 10, 10], seat: 2, script: 'f c' })
  assert.deepEqual(playing(hands), new Set(pushRange(2, 9).map(handName)))
  assert.ok(hands.every(({ move }) => move.type !== 'fold'), 'il check è gratis')
})

test('un raise piccolo di chi è corto non vale come il suo all-in', () => {
  const [small, all] = ['f r250', 'f r1000'].map((script) => goesOn(everyHand('solido', { stacks: [10, 10, 10], seat: 2, script, prizes: [100] })))
  assert.ok(small < all * 0.9, `${small.toFixed(1)}% contro 250, ${all.toFixed(1)}% contro l’all-in`)
})

test('con tanti big blind i premi contano solo se qualcuno rischia tutto', () => {
  const both = (spot: Point) => [PRIZES, [100]].map((prizes) => goesOn(everyHand('solido', { ...spot, prizes })))
  const [bubble, chips] = both({ stacks: [30, 30, 30, 30], seat: 2, script: 'f f r3000' })
  assert.ok(bubble < chips * 0.7, `all-in da 30 big blind: ${bubble.toFixed(1)}% e ${chips.toFixed(1)}%`)
  const [one, two] = both({ stacks: [60, 60, 60, 60], seat: 2, script: 'f f r300 c b2000', board: 'Jh 9d 6s' })
  assert.equal(one, two, 'una puntata grande, ma nessuno è all-in')
})

test('subito dopo un all-in, con sette ancora da parlare, serve molto più del prezzo', () => {
  const calls = goesOn(everyHand('solido', { stacks: NINE.map(() => 5), seat: 4, script: 'r500', prizes: [100] }))
  assert.ok(calls > 5 && calls < 13, `${calls.toFixed(1)}%`)
})

test('chi è corto davanti a un raise conta tutto lo stack che mette, non solo il raise', () => {
  const calls = goesOn(everyHand('solido', { stacks: NINE.map((_, i) => (i === 4 ? 12 : 60)), seat: 4, script: 'r300', prizes: [100] }))
  assert.ok(calls > 2 && calls < 8, `${calls.toFixed(1)}%`)
})

test('anche dopo il flop, a chi era andato all-in corto si dà la tabella di chi è corto', () => {
  // UTG va all-in con 4 big blind e lo chiamano i due bui, che hanno altre fiches; poi lo small blind punta.
  const stacks = NINE.map((_, i) => (i === 3 ? 4 : 60))
  const folds = [PRIZES, null].map((prizes) => 100 - goesOn(everyHand('maniaco', { stacks, seat: 2, script: 'r400 f f f f f f c c b900', board: 'Ah 9d 6s', prizes })))
  assert.ok(folds[0] < folds[1], `folda ${folds[0].toFixed(1)}% in torneo, ${folds[1].toFixed(1)}% supponendo la tabella da 100 big blind`)
})

test('chi è all-in solo per aver pagato il buio non conta come uno che ha chiamato', () => {
  // Il big blind ha giusto buio e ante: è all-in senza aver scelto niente, e il piatto è quello di sempre. Lo small blind guarda l'all-in del bottone.
  const [blind, normal] = [2, 10].map((big) => goesOn(everyHand('solido', { stacks: [10, 10, big, 10], seat: 1, script: 'f r1000', prizes: [100] })))
  assert.ok(blind >= normal && blind < normal * 1.5, `${blind.toFixed(1)}% con il big blind già all-in, ${normal.toFixed(1)}% con il big blind ancora da parlare`)
})
