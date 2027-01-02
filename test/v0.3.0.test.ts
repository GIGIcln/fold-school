import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { advise } from '../src/coach/advise.ts'
import { KNOWN } from '../src/course/index.ts'
import { openArchive } from '../src/data/archive.ts'
import { applyAction, createHand } from '../src/engine/hand.ts'
import { viewFor } from '../src/engine/view.ts'
import { HERO, type HandRecord } from '../src/table/session.ts'
import { memoryDisk } from './disk.ts'

// Dati e risultati attesi li ha prodotti il codice della v0.3.0 pubblicata: non si rigenerano con quello di oggi.
const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'))
const { now, progressi, mani, attesi } = fixture('v0.3.0.json')
const records: HandRecord[] = JSON.parse(mani)
const open = (files: Record<string, string>) => {
  const disk = memoryDisk(files)
  return openArchive(disk, KNOWN, () => new Date(now)).then((archive) => ({ disk, archive }))
}
const saved = () => ({ 'progressi.json': progressi, 'mani.json': mani })

/** Tutto quello che l'utente vede dei suoi dati, nella forma in cui è scritto nella fixture. */
async function shown({ progress, hands, stats }: Awaited<ReturnType<typeof openArchive>>) {
  const { progress: kept, due, notices } = progress()
  const played = hands().hands.toReversed()
  return {
    progress: kept, due, notices, stats: await stats(),
    stack: Object.fromEntries(played.map(({ id, view }) => [id, view.seats.map((seat) => seat.stack)])),
    rake: Object.fromEntries(played.map(({ id, view }) => [id, view.result!.rake])),
  }
}

test('progressi e mani salvati da v0.3.0 si aprono senza avvisi e con gli stessi risultati', async () => {
  const { disk, archive } = await open(saved())
  assert.deepEqual(await shown(archive), attesi)
  assert.deepEqual(disk.files, saved(), 'aprirli non li riscrive')
  const verdicts = Object.fromEntries(archive.hands().hands.map((hand) => [hand.id, hand.verdicts]))
  for (const { id, verdicts: given = [] } of records) assert.deepEqual(verdicts[id], given, id)
})

test('le mani di v0.3.0 si salvano di nuovo senza perdere campi', async () => {
  const { disk, archive } = await open({})
  for (const hand of records) assert.ok(await archive.addHand(hand), hand.id)
  assert.deepEqual(JSON.parse(disk.files['mani.json']), records)
})

test('i dati di v0.3.0 esportati e riaperti restano uguali', async () => {
  const { archive } = await open(saved())
  const { progress, hands } = JSON.parse(archive.exportText())
  const again = await open({ 'progressi.json': JSON.stringify(progress), 'mani.json': JSON.stringify(hands) })
  assert.deepEqual(await shown(again.archive), attesi)
})

test('al tavolo cash il coach dà gli stessi consigli di v0.3.0', () => {
  const hands = new Map(records.map((hand) => [hand.id, hand]))
  for (const { mano, mossa, testi, ...expected } of fixture('v0.3.0-consigli.json')) {
    const { actions, profiles, ...config } = hands.get(mano)!
    const state = actions.slice(0, mossa).reduce(applyAction, createHand(config))
    const { assumptions, why, calc, ...decision } = advise(viewFor(state, HERO), profiles ?? config.players.map(() => null))
    assert.deepEqual(decision, expected, `${mano}, mossa ${mossa}`)
    // Dei testi basta l'impronta: se cambia una frase del coach nel cash, deve essere una scelta.
    const print = createHash('sha256').update(JSON.stringify([assumptions, why, calc])).digest('hex').slice(0, 16)
    assert.equal(print, testi, `${mano}, mossa ${mossa}: testi`)
  }
})
