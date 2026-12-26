import test from 'node:test'
import assert from 'node:assert/strict'
import { assignProfiles, playBotTurn, PROFILE_IDS, profileBot, PROFILES, type ProfileId } from '../src/bots/profiles.ts'
import { createHand, type HandState } from '../src/engine/hand.ts'
import { createRng, shuffledDeck } from '../src/engine/rng.ts'
import { viewFor } from '../src/engine/view.ts'
import { play, setup } from './helpers.ts'

/** Gioca la mano fino in fondo: una mossa illegale fa fallire il motore. */
function playOut(state: HandState, profiles: ProfileId[], rng = createRng('mani')): HandState {
  while (state.toAct !== null) state = playBotTurn(state, profiles[state.toAct], rng)
  return state
}

/** Come gioca ogni profilo, in volte su cento, a 6 posti e con profili che cambiano come al tavolo. */
function measure(hands: number) {
  const counts = Object.fromEntries(PROFILE_IDS.map((id) => [id, { dealt: 0, entered: 0, raised: 0, bets: 0, checks: 0, calls: 0, folds: 0 }]))
  const rng = createRng('misura')
  let players = Array.from({ length: 6 }, (_, i) => ({ id: `P${i}`, stack: 200 }))
  for (let hand = 0; hand < hands; hand++) {
    // Sei bot: il primo gioca nel posto che al tavolo è il mio.
    const profiles = assignProfiles(`misura${Math.floor(hand / 25)}`, 7).slice(1) as ProfileId[]
    const state = playOut(createHand({ players, button: hand % 6, smallBlind: 1, bigBlind: 2, deck: shuffledDeck(`misura/${hand}`) }), profiles, rng)
    profiles.forEach((profile, seat) => {
      const moves = state.log.flatMap((e) => (e.type === 'action' && e.street === 'preflop' && e.seat === seat ? [e.action] : []))
      const count = counts[profile]
      count.dealt++
      if (moves.some((move) => move === 'call' || move === 'raise')) count.entered++
      if (moves.includes('raise')) count.raised++
      for (const e of state.log) {
        if (e.type !== 'action' || e.street === 'preflop' || e.seat !== seat) continue
        count[e.action === 'check' ? 'checks' : e.action === 'call' ? 'calls' : e.action === 'fold' ? 'folds' : 'bets']++
      }
    })
    players = state.seats.map(({ id, stack }) => ({ id, stack: stack || 200 }))
  }
  return Object.fromEntries(Object.entries(counts).map(([id, { dealt, entered, raised, bets, checks, calls, folds }]) => [id, {
    enters: (entered / dealt) * 100,
    raises: (raised / dealt) * 100,
    /** Dopo il flop: quanto punta o rilancia su tutte le mosse, e quanto folda davanti a una puntata che non rilancia. */
    bets: (bets / (bets + checks + calls + folds)) * 100,
    folds: (folds / (calls + folds)) * 100,
  }]))
}

const rates = measure(2000)

test('in 2.000 mani a 6 posti ogni profilo sta negli intervalli dichiarati', () => {
  for (const id of PROFILE_IDS) {
    for (const what of ['enters', 'raises'] as const) {
      const [min, max] = PROFILES[id][what]
      const value = rates[id][what]
      assert.ok(value >= min && value <= max, `${id}, ${what}: ${value.toFixed(1)}, atteso ${min}-${max}`)
    }
  }
})

test('anche dopo il flop i profili si riconoscono', () => {
  const { roccia, station, solido, maniaco } = rates
  assert.ok(station.bets < 10 && station.bets < roccia.bets && roccia.bets < solido.bets && solido.bets < maniaco.bets, JSON.stringify(rates))
  assert.ok(station.folds < 30 && station.folds < solido.folds && solido.folds < roccia.folds, JSON.stringify(rates))
})

test('gli intervalli bastano a distinguere ogni coppia di profili', () => {
  const apart = ([a, b]: number[], [c, d]: number[]) => b < c || d < a
  for (const one of PROFILE_IDS) {
    for (const two of PROFILE_IDS) {
      if (one === two) continue
      const [a, b] = [PROFILES[one], PROFILES[two]]
      assert.ok(apart(a.enters, b.enters) || apart(a.raises, b.raises), `${one} e ${two}`)
    }
  }
})

test('da 2 a 9 posti, con stack di ogni misura, ogni mano arriva in fondo con sole mosse valide', () => {
  const rng = createRng('stack')
  for (let i = 0; i < 400; i++) {
    const n = 2 + (i % 8)
    const players = Array.from({ length: n }, (_, p) => ({ id: `P${p}`, stack: 1 + rng.int(i % 3 ? 400 : 20) }))
    const profiles = players.map(() => PROFILE_IDS[rng.int(4)])
    const state = playOut(createHand({ players, button: i % n, smallBlind: 1, bigBlind: 2, deck: shuffledDeck(`b${i}`) }), profiles, rng)
    assert.equal(state.street, 'finished')
  }
})

test('la decisione non cambia se cambiano le carte che il bot non vede', () => {
  const stacks = [200, 200, 200]
  const holes = (a: string, b: string) => [a, 'Jh Td', b]
  const scripts = ['r6', 'r6 c f', 'r6 c f k', 'r6 c f k b8 c', 'r6 c f k b8 c k k']
  const seen = new Set<string>()
  for (const profile of PROFILE_IDS) {
    for (const script of scripts) {
      for (let i = 0; i < 10; i++) {
        const [strong, weak] = [holes('As Ac', '8s 8d'), holes('4s 5d', '3h 6c')].map((h) => play(setup({ stacks, blinds: [1, 2], holes: h, board: '2c 9d Th Js 3c' }), script))
        const actions = [strong, weak].map((state) => profileBot(viewFor(state, state.toAct!), profile, createRng(`${i}`)))
        if (strong.toAct !== 1) continue
        assert.deepEqual(actions[0], actions[1], `${profile}, ${script}`)
        seen.add(actions[0].type)
      }
    }
  }
  assert.ok(seen.size >= 3, `mosse viste: ${[...seen]}`)
})

test('nessuno folda quando può fare check, né con il punto imbattibile', () => {
  // Il board è scala reale: nessuno può perdere.
  const checked = play(setup({ stacks: [200, 200], blinds: [1, 2], holes: ['Ks Qs', '7d 2c'], board: '9h 4h Qh Jc 4s' }), 'c k')
  const shoved = play(setup({ stacks: [200, 200], blinds: [1, 2], holes: ['7d 2c', '6s 5d'], board: 'Ah Kh Qh Jh Th' }), 'c k k k k k b198')
  for (const profile of PROFILE_IDS) {
    for (let i = 0; i < 30; i++) {
      assert.notEqual(profileBot(viewFor(checked, 1), profile, createRng(`${i}`)).type, 'fold', profile)
      assert.equal(profileBot(viewFor(shoved, shoved.toAct!), profile, createRng(`${i}`)).type, 'call', profile)
    }
  }
})

test('davanti a un all-in preflop di 100 big blind tutti foldano 7-2 e nessuno folda gli assi', () => {
  const shove = (hole: string) => viewFor(play(setup({ stacks: [200, 200], blinds: [1, 2], holes: ['Kd Kc', hole] }), 'r200'), 1)
  for (const profile of PROFILE_IDS) {
    assert.equal(profileBot(shove('7h 2c'), profile, createRng('x')).type, 'fold', profile)
    assert.equal(profileBot(shove('Ah Ac'), profile, createRng('x')).type, 'call', profile)
  }
})

test('chi ha quasi tutto nel piatto non folda per le ultime fiches', () => {
  const state = play(setup({ stacks: [200, 24], blinds: [1, 2], holes: ['Kd Kc', '9h 8h'] }), 'r6 r20 r200')
  for (const profile of PROFILE_IDS) assert.equal(profileBot(viewFor(state, 1), profile, createRng('x')).type, 'call', profile)
})

test('i profili si assegnano dal seed: gli stessi con lo stesso seed, almeno due diversi, mai al mio posto', () => {
  const places = new Set<string>()
  for (let seats = 2; seats <= 9; seats++) {
    for (let i = 0; i < 50; i++) {
      const profiles = assignProfiles(`s${i}`, seats)
      assert.deepEqual(profiles, assignProfiles(`s${i}`, seats))
      assert.equal(profiles.length, seats)
      assert.equal(profiles[0], null)
      assert.ok(profiles.slice(1).every((id) => PROFILE_IDS.includes(id!)))
      assert.ok(new Set(profiles.slice(1)).size >= Math.min(2, seats - 1), `${seats} posti: ${profiles}`)
      places.add(`${profiles[1]}`)
    }
  }
  assert.equal(places.size, 4, 'al primo posto si vedono tutti e quattro')
})
