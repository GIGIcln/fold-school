import test from 'node:test'
import assert from 'node:assert/strict'
import { playBotTurn } from '../src/bots/profiles.ts'
import { createRng } from '../src/engine/rng.ts'
import { ENOUGH_HANDS, fewHands, NOT_SEEN, observe, rate, ratesText } from '../src/table/observe.ts'
import { act, createSession, nextHand } from '../src/table/session.ts'
import { play, setup } from './helpers.ts'

const start = () => [NOT_SEEN, NOT_SEEN, NOT_SEEN]
const table = (script: string) => play(setup({ stacks: [200, 200, 200], blinds: [1, 2] }), script).log

test('entra chi chiama o rilancia prima del flop, una volta per mano', () => {
  // Bottone al posto 0: parla per primo, poi small blind e big blind.
  assert.deepEqual(observe(start(), table('r6 r20 f c')), [
    { hands: 1, entered: 1, raised: 1 }, { hands: 1, entered: 1, raised: 1 }, { hands: 1, entered: 0, raised: 0 },
  ])
  assert.deepEqual(observe(start(), table('c c k')).map((s) => [s.entered, s.raised]), [[1, 0], [1, 0], [0, 0]])
})

test('i bui, il check del big blind e le mosse dopo il flop non contano', () => {
  assert.deepEqual(observe(start(), table('f c k b2 r8 c')).map((s) => [s.entered, s.raised]), [[0, 0], [1, 0], [0, 0]])
  assert.deepEqual(observe(start(), table('f f')).map((s) => [s.hands, s.entered]), [[1, 0], [1, 0], [1, 0]])
})

test('i conti si sommano mano dopo mano senza toccare quelli di prima', () => {
  const first = observe(start(), table('c f k'))
  const second = observe(first, table('r6 f f'))
  assert.deepEqual(second[0], { hands: 2, entered: 2, raised: 1 })
  assert.deepEqual(first[0], { hands: 1, entered: 1, raised: 0 })
})

test('sotto 20 mani dice che sono poche, da 20 in su dà le percentuali', () => {
  assert.equal(ENOUGH_HANDS, 20)
  assert.equal(ratesText({ hands: 19, entered: 10, raised: 2 }), 'Entra 10 su 19, rilancia 2 su 19.')
  assert.match(fewHands([{ hands: 19, entered: 10, raised: 2 }])!, /poche mani.*almeno 20\..*anche 60/)
  assert.equal(fewHands([{ hands: 20, entered: 10, raised: 2 }]), null)
  assert.equal(ratesText({ hands: 40, entered: 22, raised: 2 }), 'Entra 55%, rilancia 5%, su 40 mani.')
  assert.match(ratesText(NOT_SEEN), /Nessuna mano/)
})

test('conta solo mosse pubbliche: lo stesso registro dà gli stessi numeri, chiunque sia il bot', () => {
  let session = nextHand(createSession('osserva', 6))
  const rng = createRng('osserva')
  while (session.hand!.toAct !== null) {
    const before = session.hand!
    const move = playBotTurn(before, session.profiles[before.toAct!] ?? 'solido', rng).log.slice(before.log.length).find((e) => e.type === 'action')!
    session = act(session, (move.action === 'bet' || move.action === 'raise' ? { type: move.action, to: move.to } : { type: move.action }) as Parameters<typeof act>[1])
  }
  const seen = observe(session.players.map(() => NOT_SEEN), session.hand!.log)
  assert.ok(seen.some((s) => s.entered > 0))
  assert.deepEqual(Object.keys(seen[0]).sort(), ['entered', 'hands', 'raised'])
})

test('nella tabella degli avversari ci sono i conti finché le mani sono poche, poi le percentuali', () => {
  assert.deepEqual([rate(3, 5), rate(0, 0), rate(10, 19), rate(10, 20), rate(1, 60)], ['3', '0', '10', '50%', '2%'])
})
