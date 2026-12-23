import test from 'node:test'
import assert from 'node:assert/strict'
import { allSaved } from '../src/data/leave.ts'

const never = new Promise<never>(() => {})

test('si può uscire solo se nessuno ha qualcosa da salvare', async () => {
  assert.equal(await allSaved([Promise.resolve(0), Promise.resolve(0)], never), true)
  assert.equal(await allSaved([Promise.resolve(0), Promise.resolve(2)], never), false)
})

test('un errore vale come qualcosa di non salvato', async () => {
  assert.equal(await allSaved([Promise.resolve(0), Promise.reject(new Error('disco'))], never), false)
})

test('se qualcuno non risponde in tempo non si esce da soli', async () => {
  assert.equal(await allSaved([Promise.resolve(0), never], Promise.resolve()), false)
})
