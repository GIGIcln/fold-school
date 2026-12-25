import test from 'node:test'
import assert from 'node:assert/strict'
import { PROFILE_IDS, profileBot, resize, type ProfileId } from '../src/bots/profiles.ts'
import { cardName, fullDeck, parseCards } from '../src/engine/cards.ts'
import { createRng } from '../src/engine/rng.ts'
import { viewFor } from '../src/engine/view.ts'
import { allCombos, equity } from '../src/math/equity.ts'
import { handName, openRange } from '../src/strategy/ranges.ts'
import { play, setup } from './helpers.ts'

/** La mossa con ogni mano possibile, nello stesso punto della partita. Basta una combinazione per nome, che pesa quanto tutte. */
function everyHand(profile: ProfileId, script: string, seat: number, stacks: number[], board = '') {
  return [...Map.groupBy(allCombos(parseCards(board)), handName).values()].map((combos) => {
    const [combo] = combos
    const others = fullDeck().filter((card) => !combo.includes(card) && !parseCards(board).includes(card))
    const holes = stacks.map((_, i) => (i === seat ? combo : others.splice(0, 2)).map(cardName).join(' '))
    const state = play(setup({ stacks, blinds: [1, 2], holes, board }), script)
    assert.equal(state.toAct, seat)
    return { combo, weight: combos.length, name: handName(combo), move: profileBot(viewFor(state, seat), profile, createRng('x')).type }
  })
}
const SIX = Array<number>(6).fill(200)
const goesOn = (hands: ReturnType<typeof everyHand>) => (hands.reduce((sum, { move, weight }) => sum + (move === 'fold' ? 0 : weight), 0) / 1326) * 100

test('più giocatori sono già all-in, meno mani deboli chiama', () => {
  for (const profile of PROFILE_IDS) {
    for (const script of ['r200 c', 'r200 c c', 'r200 c c c']) {
      const hands = everyHand(profile, script, 3 + script.split(' ').length, [...SIX, 200, 200])
      const calls = goesOn(hands)
      assert.ok(calls < 25, `${profile} dopo ${script}: chiama il ${calls.toFixed(1)}%`)
      assert.ok(hands.every(({ name, move }) => name !== 'AA' || move !== 'fold'), `${profile} dopo ${script}: folda AA`)
    }
  }
})

test('allargare o stringere un range non divide mai una mano secondo i semi, e gli assi restano', () => {
  const total = Map.groupBy(allCombos([]), handName)
  for (const range of [openRange(3, 0, 6)!.range, openRange(0, 0, 6)!.range]) {
    for (let percent = 0; percent <= 60; percent += 0.1) {
      const names = Map.groupBy(resize(range, percent), handName)
      assert.equal(names.get('AA')?.length, 6)
      for (const [name, combos] of names) assert.equal(combos.length, total.get(name)!.length, `${name} al ${percent.toFixed(1)}%`)
    }
  }
})

test('contro una puntata grande non c’è un salto quando si passa a giocare quasi tutto', () => {
  for (const profile of PROFILE_IDS) {
    const [under, over] = ['r79', 'r80'].map((script) => goesOn(everyHand(profile, script, 4, SIX)))
    assert.ok(under / over > 0.5 && under / over < 2, `${profile}: ${under.toFixed(1)}% contro 79, ${over.toFixed(1)}% contro 80`)
  }
})

test('in due, andare all-in a ogni mano perde contro tutti, anche da un posto solo', () => {
  const rng = createRng('all-in')
  /** Fiche a mano di chi va all-in, con le carte del bot che pesano per nome. Se il bot chiama si giocano 400 fiches meno 10 di rake. */
  const gain = (hands: ReturnType<typeof everyHand>, folded: number) => hands.reduce((sum, { combo, move, weight }) =>
    sum + weight * (move === 'fold' ? folded : (1 - equity({ hero: combo, opponents: [allCombos([])], board: [] }, { rng, samples: 1000, exactLimit: 0 }).equity) * 390 - 200), 0) / 1326
  for (const profile of PROFILE_IDS) {
    const atBigBlind = gain(everyHand(profile, 'r200', 1, [200, 200]), 2)
    assert.ok(atBigBlind < 0, `${profile} al big blind: chi va sempre all-in guadagna ${atBigBlind.toFixed(2)} fiches a mano`)
    // Con il bot al bottone, solo le mani con cui entra vedono l'all-in: con le altre lascia lo small blind.
    const atButton = everyHand(profile, '', 0, [200, 200]).map((opened) => {
      if (opened.move === 'fold') return { ...opened, put: 1 }
      const put = opened.move === 'raise' ? 6 : 2
      const state = play(setup({ stacks: [200, 200], blinds: [1, 2], holes: [opened.combo.map(cardName).join(' ')] }), `${put === 6 ? 'r6' : 'c'} r200`)
      return { ...opened, put, move: profileBot(viewFor(state, 0), profile, createRng('x')).type }
    })
    const total = atButton.reduce((sum, hand) => sum + gain([hand], hand.put), 0)
    assert.ok(total < 0, `${profile} al bottone: chi va sempre all-in guadagna ${total.toFixed(2)} fiches a mano`)
  }
})

test('a una puntata minuscola si folda solo una mano quasi senza speranza', () => {
  // 2 fiches per vincerne 42: basta meno del 5% di equity. Chi punta ha chiamato prima del flop.
  const rng = createRng('minimo')
  const board = 'Jh 9d 6s'
  const caller = resize(allCombos([]), 45)
  for (const profile of PROFILE_IDS) {
    for (const { combo, name, move } of everyHand(profile, 'r20 c b2', 0, [200, 200], board)) {
      if (move !== 'fold') continue
      const { equity: mine } = equity({ hero: combo, opponents: [caller], board: parseCards(board) }, { rng, samples: 1000, exactLimit: 0 })
      assert.ok(mine < 0.08, `${profile} folda ${name} con il ${(mine * 100).toFixed(0)}% di equity`)
    }
  }
})
