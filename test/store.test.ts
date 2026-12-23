import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openStore } from '../src/server/store.ts'

const dir = () => mkdtemp(join(tmpdir(), 'learnpoker-'))
const isList = (value: unknown): value is number[] => Array.isArray(value)

test('crea la cartella, salva e ritrova i dati dopo il riavvio', async () => {
  const path = join(await dir(), 'nuova', 'cartella')
  const store = await openStore(path, 'dati.json', isList, [])
  assert.deepEqual(store.value, [])
  await store.update((list) => [...list, 1])
  assert.deepEqual((await openStore(path, 'dati.json', isList, [])).value, [1])
  assert.deepEqual(await readdir(path), ['dati.json'], 'nessun file temporaneo resta in giro')
})

test('aggiornamenti contemporanei non si perdono', async () => {
  const path = await dir()
  const store = await openStore(path, 'dati.json', isList, [])
  await Promise.all(Array.from({ length: 50 }, (_, i) => store.update((list) => [...list, i])))
  assert.equal((await openStore(path, 'dati.json', isList, [])).value.length, 50)
})

test('un file illeggibile viene messo da parte, non cancellato', async () => {
  for (const content of ['{"tronc', '{"non":"una lista"}', '']) {
    const path = await dir()
    await writeFile(join(path, 'dati.json'), content)
    const store = await openStore(path, 'dati.json', isList, [])
    assert.deepEqual(store.value, [])
    assert.ok(store.setAside)
    assert.equal(await readFile(join(path, store.setAside), 'utf8'), content)
    await store.update((list) => [...list, 1])
    assert.equal((await readdir(path)).length, 2)
  }
})

test('se la scrittura fallisce il valore resta quello su disco', async () => {
  const path = await dir()
  const store = await openStore(path, 'dati.json', isList, [])
  await store.update(() => [1])
  await assert.rejects(store.update(() => { throw new Error('no') }))
  assert.deepEqual(store.value, [1])
  await store.update((list) => [...list, 2])
  assert.deepEqual(store.value, [1, 2])
})
