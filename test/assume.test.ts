import test from 'node:test'
import assert from 'node:assert/strict'
import { PROFILE_IDS, type ProfileId } from '../src/bots/profiles.ts'
import { suppose, SHARES } from '../src/coach/assume.ts'
import { viewFor } from '../src/engine/view.ts'
import { BB_VS_BUTTON, handName, openRange, parseRange } from '../src/strategy/ranges.ts'
import { play, setup } from './helpers.ts'

const SIX = Array<number>(6).fill(200)
const NAMES = ['Tu', 'Ada', 'Bruno', 'Carla', 'Dino', 'Elsa']
interface Spot { hole?: string; board?: string; button?: number; seats?: number; profile?: ProfileId | null }
/** Che cosa suppone chi siede al posto 0 dopo lo script. */
function after(script: string, { hole = '2c 2d', board = '', button = 0, seats = 6, profile = null }: Spot = {}) {
  const state = play(setup({ stacks: SIX.slice(0, seats), button, blinds: [1, 2], names: NAMES, holes: [hole], board }), script)
  return suppose(viewFor(state, 0), NAMES.slice(0, seats).map((_, i) => (i ? profile : null)))
}
const names = (range: number[][]) => new Set(range.map((combo) => handName(combo as [number, number])))
const without = (text: string, out: string) => { const gone = names(parseRange(out)); return new Set([...names(parseRange(text))].filter((n) => !gone.has(n))) }

test('chi apre ha la tabella del suo posto, senza le carte che vedo', () => {
  // Il bottone è mio: UTG è Carla.
  const [carla] = after('r6 f f', { hole: 'As Kd' }).filter(({ seat }) => seat === 3)
  const table = openRange(3, 0, 6)!.range
  assert.deepEqual(names(carla.range), names(table))
  assert.equal(carla.range.length, table.filter((combo) => !combo.some((c) => [51, 45].includes(c))).length)
  assert.equal(carla.percent, (carla.range.length / 1225) * 100, 'su tutte le mani possibili viste le mie carte')
  assert.match(carla.text, /^Suppongo che Carla abbia \d+ combinazioni, il \d+%: /)
})

test('chi chiama un raise non ha né le mani più deboli di quella tabella né le più forti', () => {
  const [, dino] = after('r6 c f').filter(({ seat }) => seat > 2)
  const has = names(dino.range)
  const table = names(openRange(3, 0, 6)!.range)
  assert.ok([...has].every((name) => table.has(name)))
  assert.ok(!has.has('AA') && !has.has('AKo') && !has.has('A2s') && has.has('JJ') && has.has('AQs'))
})

test('chi non ha ancora scelto niente può avere qualsiasi mano; il big blind contro il bottone difende la sua tabella', () => {
  const bruno = after('f f f').find(({ seat }) => seat === 2)!
  assert.equal(bruno.range.length, 1225)
  assert.match(bruno.text, /qualsiasi mano/)
  // Bottone a Elsa: io sono lo small blind, Ada il big blind.
  const ada = after('f f f r5 c c', { button: 5 }).find(({ seat }) => seat === 1)!
  assert.deepEqual(names(ada.range), without(BB_VS_BUTTON, 'QQ+, AKs, AKo'))
})

test('più si rilancia, più il range è stretto', () => {
  const sizes = ['r6 f f', 'f r6 r18', 'r6 r18 r54'].map((script) => after(script).at(script === 'r6 f f' ? 2 : -1)!.range.length)
  assert.ok(sizes[0] > sizes[1] && sizes[1] >= sizes[2], String(sizes))
})

test('dopo il flop chi punta tiene la parte alta e i draw, chi chiama perde la più debole, chi fa check non cambia', () => {
  const board = 'Kh 8h 3c'
  // Bottone mio, Carla apre da UTG e io chiamo.
  const base = after('r6 f f c f f k', { board })[0]
  const bets = after('r6 f f c f f b8', { board })[0]
  assert.ok(bets.range.length < base.range.length)
  assert.ok(bets.range.length >= base.range.length * SHARES.afterFlop.bet)
  assert.ok(names(bets.range).has('AKs') && names(bets.range).has('KK'))
  assert.ok(bets.range.some((c) => handName(c as [number, number]) === 'JTs' && c.every((x) => (x & 3) === 2)), 'il flush draw resta')
  assert.ok(!bets.range.some((c) => handName(c as [number, number]) === 'JTs' && c.every((x) => (x & 3) === 1)), 'le due carte senza niente no')
  const calls = after('r6 f f c f f k b8 c k', { board: `${board} 2s` })[0]
  assert.ok(calls.range.length < base.range.length && calls.range.length > bets.range.length)
})

test('il profilo allarga e restringe, e solo se è visibile', () => {
  const size = (profile: ProfileId | null, script: string, board = '') => after(script, { profile, board }).find(({ seat }) => seat === 3)!.range.length
  for (const [script, board] of [['r6 f f', ''], ['c f f', ''], ['r6 f f c f f b8', 'Kh 8h 3c']]) {
    const by = Object.fromEntries(PROFILE_IDS.map((id) => [id, size(id, script, board)]))
    assert.ok(by.roccia < by.solido && by.solido < by.maniaco, `${script}: ${JSON.stringify(by)}`)
    assert.ok(by.maniaco <= 0.76 * 1326, 'un maniaco non gioca più mani di quante ne dichiara')
    assert.equal(size(null, script, board), by.solido, 'senza profilo vale la tabella')
  }
  assert.ok(size('station', 'c f f') > size('solido', 'c f f') * 1.5)
  assert.match(after('r6 f f', { profile: 'maniaco' })[2].text, /maniaco/i)
})

test('al river chi punta può avere un draw mancato, chi chiama no; una roccia non punta in bluff', () => {
  // AQ di cuori: la apre anche una roccia.
  const missed = (profile: ProfileId | null, script: string) => after(script, { profile, hole: '4c 4d', board: 'Kh 8h 3c 2d 2s' })[0].range
    .some((c) => handName(c as [number, number]) === 'AQs' && c.every((x) => (x & 3) === 2))
  const river = 'r6 f f c f f b8 c b20 c'
  assert.ok(missed(null, `${river} b50`))
  assert.ok(!missed(null, `${river} k b50 c`) && !missed('roccia', `${river} b50`))
})

test('un range non resta mai vuoto, neanche con quattro assi in vista', () => {
  for (const profile of [null, ...PROFILE_IDS]) {
    const all = after('r6 r18 r54 c f f f c b60 c', { hole: 'As Ah', board: 'Ad Ac Ks', button: 3, profile })
    assert.ok(all.length > 0 && all.every(({ range }) => range.length >= 10), `${profile}: ${all.map((a) => a.range.length)}`)
  }
})

test('in due suppone la tabella del bottone e lo dice', () => {
  const [ada] = after('r6', { seats: 2, button: 1 })
  assert.deepEqual(names(ada.range), names(openRange(0, 0, 3)!.range))
  assert.match(ada.text, /in due/)
})
