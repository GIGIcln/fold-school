import test from 'node:test'
import assert from 'node:assert/strict'
import { allSaved } from '../src/data/leave.ts'

const never = new Promise<never>(() => {})

test('si può uscire solo se nessuno ha qualcosa da salvare', async () => {
  assert.equal(await allSaved([async () => 0, async () => 0], never), true)
  assert.equal(await allSaved([async () => 0, async () => 2], never), false)
})

test('un errore vale come qualcosa di non salvato', async () => {
  assert.equal(await allSaved([async () => 0, async () => { throw new Error('disco') }], never), false)
})

test('se qualcuno non risponde in tempo non si esce da soli', async () => {
  assert.equal(await allSaved([async () => 0, () => never], Promise.resolve()), false)
})

test('chi viene dopo si controlla quando il primo ha finito', async () => {
  let queued = 0
  const table = async () => { await new Promise((done) => setTimeout(done, 5)); queued = 1; return 0 }
  assert.equal(await allSaved([table, async () => queued], never), false)
})
