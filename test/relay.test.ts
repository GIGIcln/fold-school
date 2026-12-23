import test from 'node:test'
import assert from 'node:assert/strict'
import { createRelay } from '../src/table/relay.ts'
import type { HandRecord } from '../src/table/session.ts'

const hand = (id: string) => ({ id }) as HandRecord

test('chiede il salvataggio e aspetta la risposta della sua mano', async () => {
  const asked: string[] = []
  const relay = createRelay(({ id }) => asked.push(id))
  const [first, second] = [relay.save(hand('a')), relay.save(hand('b'))]
  assert.deepEqual(asked, ['a', 'b'])
  relay.saved('b', false)
  relay.saved('a', true)
  assert.deepEqual([await first, await second], [true, false])
})

test('una scrittura fallita è un errore, e la stessa mano si può ritentare', async () => {
  const relay = createRelay(() => {})
  const failed = relay.save(hand('a'))
  relay.saved('a', null)
  await assert.rejects(failed)
  const again = relay.save(hand('a'))
  relay.saved('a', true)
  assert.equal(await again, true)
})

test('una risposta che nessuno aspetta si ignora', () => {
  createRelay(() => {}).saved('mai chiesta', true)
})
