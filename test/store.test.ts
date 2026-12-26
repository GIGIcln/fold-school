import test from 'node:test'
import assert from 'node:assert/strict'
import { openStore } from '../src/data/store.ts'
import { memoryDisk } from './disk.ts'

const isList = (value: unknown): value is number[] => Array.isArray(value)

test('salva e ritrova i dati dopo il riavvio', async () => {
  const disk = memoryDisk()
  const store = await openStore(disk, 'dati.json', isList, [])
  assert.deepEqual(store.value, [])
  await store.update((list) => [...list, 1])
  assert.deepEqual((await openStore(disk, 'dati.json', isList, [])).value, [1])
})

test('aggiornamenti contemporanei non si perdono', async () => {
  const disk = memoryDisk()
  const store = await openStore(disk, 'dati.json', isList, [])
  await Promise.all(Array.from({ length: 50 }, (_, i) => store.update((list) => [...list, i])))
  assert.equal((await openStore(disk, 'dati.json', isList, [])).value.length, 50)
})

test('un file illeggibile viene messo da parte, non cancellato', async () => {
  for (const content of ['{"tronc', '{"non":"una lista"}', '']) {
    const disk = memoryDisk({ 'dati.json': content })
    const store = await openStore(disk, 'dati.json', isList, [])
    assert.deepEqual(store.value, [])
    assert.ok(store.setAside)
    assert.equal(disk.files[store.setAside], content)
    await store.update((list) => [...list, 1])
    assert.equal(Object.keys(disk.files).length, 2)
  }
})

test('un byte rovinato dentro un testo mette da parte il file, anche se il JSON si legge', async () => {
  // Rust mette U+FFFD al posto dei byte che non sono UTF-8.
  const content = '["mano-\uFFFD1"]'
  const disk = memoryDisk({ 'dati.json': content })
  const store = await openStore(disk, 'dati.json', isList, [])
  assert.deepEqual(store.value, [])
  assert.equal(disk.files[store.setAside!], content)
})

test('se la scrittura fallisce il valore resta quello su disco', async () => {
  const disk = memoryDisk()
  const store = await openStore(disk, 'dati.json', isList, [])
  await store.update(() => [1])
  disk.broken = true
  await assert.rejects(store.update(() => [9]), /disco pieno/)
  assert.deepEqual(store.value, [1])
  disk.broken = false
  await store.update((list) => [...list, 2])
  assert.deepEqual([store.value, disk.files['dati.json']], [[1, 2], '[1,2]'])
})

test('se è la modifica a fallire, il valore resta quello di prima e la coda va avanti', async () => {
  const disk = memoryDisk()
  const store = await openStore(disk, 'dati.json', isList, [1])
  await assert.rejects(store.update(() => { throw new Error('modifica') }), /modifica/)
  assert.deepEqual(store.value, [1])
  assert.deepEqual(await store.update((list) => [...list, 2]), [1, 2])
})
