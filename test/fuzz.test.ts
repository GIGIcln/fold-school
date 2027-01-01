import test from 'node:test'
import assert from 'node:assert/strict'
import { applyAction, createHand, type HandConfig, type HandState } from '../src/engine/hand.ts'
import { createRng, shuffledDeck, type Rng } from '../src/engine/rng.ts'
import { randomAction } from './helpers.ts'
import { bestKey, compareKeys } from './naive.ts'

/** Vincite attese calcolate fiche per fiche, senza costruire i piatti. */
function fairShares(state: HandState): number[] {
  const shares = state.seats.map(() => 0)
  const live = state.seats.map((s, seat) => seat).filter((seat) => !state.seats[seat].folded)
  const top = Math.max(...state.seats.map((s) => s.total))
  // Calcolate una volta sola: il valutatore di controprova è lento.
  const keys = state.seats.map((s) => (s.folded || live.length === 1 ? [] : bestKey([...s.hole, ...state.board])))
  let winners: number[] = []
  let key = ''
  for (let level = 1; level <= top; level++) {
    const layer = state.seats.filter((s) => s.total >= level).length
    const eligible = live.filter((seat) => state.seats[seat].total >= level)
    if (eligible.join() !== key) {
      key = eligible.join()
      winners = eligible.length === 1 ? eligible
        : eligible.filter((x) => eligible.every((y) => compareKeys(keys[x], keys[y]) >= 0))
    }
    for (const seat of winners) shares[seat] += layer / winners.length
  }
  // L'ante va alla mano migliore tra tutti quelli rimasti, anche se ha messo meno di un ante.
  const best = live.filter((x) => live.length === 1 || live.every((y) => compareKeys(keys[x], keys[y]) >= 0))
  for (const seat of best) shares[seat] += state.seats.reduce((sum, s) => sum + s.ante, 0) / best.length
  return shares
}

/** Gioca a caso una mano e controlla fiches, azioni e piatti a ogni mossa. */
function playOut(i: number, n: number, rng: Rng, seen: Record<string, number>, rules: Pick<HandConfig, 'ante' | 'deadSmall'> = {}) {
  const players = Array.from({ length: n }, (_, p) => ({ id: `P${p}`, stack: 1 + rng.int(rng.next() < 0.5 ? 15 : 200) }))
  const chips = players.reduce((sum, p) => sum + p.stack, 0)
  let state = createHand({ players, button: rng.int(n), smallBlind: 1, bigBlind: 2, deck: shuffledDeck(`f${i}`), ...rules })
  for (let steps = 0; state.toAct !== null; steps++) {
    assert.ok(steps < 500, `mano ${i} non termina`)
    const actor = state.seats[state.toAct]
    assert.ok(!actor.folded && !actor.allIn)
    state = applyAction(state, randomAction(state, rng))
    const total = state.seats.reduce((sum, s) => sum + s.stack + (state.result ? 0 : s.total + s.ante), 0)
    assert.equal(total, chips, `mano ${i}: fiches perse o create`)
    assert.ok(state.seats.every((s) => s.stack >= 0))
  }
  assert.equal(state.street, 'finished')
  assert.equal(state.seats.reduce((sum, s) => sum + s.stack, 0), chips)

  const fair = fairShares(state)
  const pots = state.result!.pots
  state.seats.forEach((s, seat) => {
    const won = s.stack - (players[seat].stack - s.total - s.ante)
    assert.ok(Math.abs(won - fair[seat]) < pots.length + 1e-6, `mano ${i} posto ${seat}: ${won} invece di ${fair[seat]}`)
    if (pots.every((p) => p.winners.length === 1)) assert.ok(Math.abs(won - fair[seat]) < 1e-6)
  })
  if (state.result!.shown.length) seen.showdown++
  else seen.uncontested++
  if (pots.length > 1) seen.sidePots++
  if (pots.some((p) => p.winners.length > 1)) seen.split++
}

const COUNTERS = { showdown: 0, sidePots: 0, split: 0, uncontested: 0 }
const often = (seen: Record<string, number>, least: number) => {
  for (const [name, count] of Object.entries(seen)) assert.ok(count > least, `${name} capitato solo ${count} volte`)
}

test('20.000 mani casuali: fiches conservate, azioni valide, piatti corretti', () => {
  const rng = createRng('fuzz')
  const seen = { ...COUNTERS }
  for (let i = 0; i < 20_000; i++) playOut(i, 2 + rng.int(8), rng, seen)
  often(seen, 100)
})

test('2.000 mani casuali con l’ante, metà senza small blind: valgono le stesse regole', () => {
  const rng = createRng('ante')
  const seen = { ...COUNTERS }
  for (let i = 0; i < 2_000; i++) {
    const n = 2 + rng.int(8)
    playOut(i, n, rng, seen, { ante: 2, ...(n > 2 && i % 2 === 0 && { deadSmall: true }) })
  }
  often(seen, 20)
})
