import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { openArchive } from '../src/data/archive.ts'
import { createHand, type HandState } from '../src/engine/hand.ts'
import { takeRake } from '../src/engine/rake.ts'
import { KNOWN } from '../src/course/index.ts'
import { replay } from '../src/table/session.ts'
import { memoryDisk } from './disk.ts'
import { play, setup, stacksOf } from './helpers.ts'

const whole = (...amounts: number[]) => amounts.map((amount) => ({ amount, split: false }))
const RAKE = { percent: 5, cap: 10 }

test('gli esempi del regolamento di Sanremo tornano', () => {
  assert.deepEqual(takeRake(whole(190), { percent: 5, cap: 30 }), [9], '9,5 arrotondato per difetto')
  assert.deepEqual(takeRake(whole(100, 200, 1000), { percent: 5, cap: 30 }), [5, 10, 15])
})

test('il rake si ferma al massimo e sotto le 20 fiches è zero', () => {
  assert.deepEqual(takeRake(whole(199), RAKE), [9])
  assert.deepEqual(takeRake(whole(200), RAKE), [10])
  assert.deepEqual(takeRake(whole(1000), RAKE), [10])
  assert.deepEqual(takeRake(whole(19), RAKE), [0])
})

test('un piatto diviso non paga e non conta per gli altri', () => {
  assert.deepEqual(takeRake([{ amount: 100, split: true }], RAKE), [0])
  assert.deepEqual(takeRake([{ amount: 100, split: true }, { amount: 60, split: false }], RAKE), [0, 3])
})

/** Una mano a 200 fiches e bui 1/2, con il rake del tavolo. */
const table = (script: string, more = {}): HandState =>
  play(setup({ stacks: [200, 200, 200], blinds: [1, 2], holes: ['As Ad', 'Kc Kh', 'Qc Qh'], board: '9d 7s 4c 2h 3s', rake: RAKE, ...more }), script)

test('senza flop niente rake', () => {
  const hand = table('r50 f f')
  assert.deepEqual(hand.result!.rake, [0])
  assert.deepEqual(stacksOf(hand), [203, 199, 198])
})

test('dal flop in poi il vincitore riceve il piatto meno il rake', () => {
  const hand = table('r20 c c k k k k k k k k k')
  assert.deepEqual([hand.result!.pots[0].amount, hand.result!.rake], [60, [3]])
  assert.deepEqual(hand.result!.pots[0].winners, [{ seat: 0, amount: 57 }])
  assert.deepEqual(stacksOf(hand), [237, 180, 180])
})

test('la puntata che nessuno vede non conta', () => {
  const hand = table('r20 c c k k b100 f f')
  assert.deepEqual([hand.result!.pots[0].amount, hand.result!.rake], [60, [3]])
  assert.deepEqual(stacksOf(hand), [237, 180, 180])
})

test('un all-in preflop chiamato paga, perché il flop si vede', () => {
  const hand = table('r200 c f')
  assert.deepEqual(hand.result!.rake, [10])
  assert.deepEqual(stacksOf(hand), [392, 0, 198])
})

test('con un side pot il rake si prende prima dal main pot', () => {
  const hand = table('r50 r120 c', { stacks: [50, 120, 200] })
  assert.deepEqual(hand.result!.pots.map((pot) => pot.amount), [150, 140])
  assert.deepEqual(hand.result!.rake, [7, 3])
  assert.deepEqual(stacksOf(hand), [143, 137, 80])
})

test('un piatto diviso si divide per intero', () => {
  const hand = table('r20 c f k k k k k k', { holes: ['As Kd', 'Ac Kh', 'Qc Qh'], board: 'Ah 7s 4c 2h 3s' })
  assert.deepEqual(hand.result!.rake, [0])
  assert.deepEqual(hand.result!.pots[0].winners.map((w) => w.amount), [21, 21])
})

test('senza regola non c’è rake', () => {
  const hand = table('r20 c c k k k k k k k k k', { rake: undefined })
  assert.deepEqual([hand.result!.rake, stacksOf(hand)], [[0], [240, 180, 180]])
})

test('rifiuta una regola senza senso', () => {
  const { config } = table('')
  for (const rake of [{ percent: -1, cap: 10 }, { percent: 101, cap: 10 }, { percent: 5, cap: 1.5 }, { percent: 5, cap: -1 }, {}, 5]) {
    assert.throws(() => createHand({ ...config, rake } as never), /Rake/, JSON.stringify(rake))
  }
})

test('progressi e mani salvati da v0.2.0 si aprono senza avvisi e senza cambiare', async () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/v0.2.0.json', import.meta.url), 'utf8'))
  const disk = memoryDisk({ 'progressi.json': old.progressi, 'mani.json': old.mani })
  const archive = await openArchive(disk, KNOWN)
  const { progress, notices } = archive.progress()
  assert.deepEqual([notices, progress.settings, progress.lessons.basi.best], [[], { seats: 9, speed: 'veloce', showProfiles: true, coach: 'guidata' }, 9])
  assert.deepEqual(disk.files, { 'progressi.json': old.progressi, 'mani.json': old.mani }, 'aprirli non li riscrive')
  const { total, hands } = archive.hands()
  assert.equal(total, 24)
  assert.deepEqual(Object.fromEntries(hands.map(({ id, net }) => [id, net])), old.net)
  const { progress: after } = await archive.update({ type: 'settings', settings: { showProfiles: false } })
  assert.deepEqual([after.settings, after.lessons, after.review], [{ seats: 9, speed: 'veloce', showProfiles: false, coach: 'guidata' }, progress.lessons, progress.review])
  for (const hand of JSON.parse(old.mani)) assert.ok(replay(hand).result!.rake.every((taken) => taken === 0))
})
