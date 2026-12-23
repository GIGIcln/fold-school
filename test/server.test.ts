import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { request, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../src/server/server.ts'
import { act, createSession, nextHand, record, type HandRecord } from '../src/table/session.ts'

const known = { exercises: new Set(['basi-kicker']), steps: { basi: 7 } }
let root: string
let server: Server
let port: number

async function start(): Promise<Server> {
  const app = await createApp({ dataDir: join(root, 'dati'), staticDir: join(root, 'dist'), known })
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve))
  port = (app.address() as AddressInfo).port
  return app
}

before(async () => {
  root = await mkdtemp(join(tmpdir(), 'learnpoker-server-'))
  await mkdir(join(root, 'dist', 'assets'), { recursive: true })
  await writeFile(join(root, 'dist', 'index.html'), '<title>LearnPoker</title>')
  await writeFile(join(root, 'dist', 'assets', 'app.js'), 'void 0')
  await writeFile(join(root, 'segreto.txt'), 'segreto')
  server = await start()
})
after(() => { server.close() })

/** Richiesta con gli header scelti da me: fetch non lascia impostare Host e Origin. */
function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  return new Promise<{ status: number; text: string; type: string; json: any }>((resolve, reject) => {
    const sent = method === 'POST' ? { origin: `http://127.0.0.1:${port}`, 'content-type': 'application/json' } : {}
    const req = request({ host: '127.0.0.1', port, method, path, headers: { host: `127.0.0.1:${port}`, ...sent, ...headers } }, (res) => {
      let text = ''
      res.setEncoding('utf8').on('data', (chunk) => { text += chunk }).on('end', () => {
        const type = String(res.headers['content-type'])
        resolve({ status: res.statusCode!, text, type, json: type.includes('json') ? JSON.parse(text) : null })
      })
    })
    req.on('error', reject)
    req.end(body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body))
  })
}

const wrong = { type: 'answer', exercise: 'basi-kicker', correct: false }

function finishedHand(id: string): HandRecord {
  let session = nextHand(createSession(id, 2))
  while (session.hand!.toAct !== null) session = act(session, { type: 'fold' })
  return record(session, id, '2026-12-23T10:00:00.000Z')
}

test('serve la pagina e i file compilati', async () => {
  const page = await call('GET', '/')
  assert.deepEqual([page.status, page.type], [200, 'text/html; charset=utf-8'])
  assert.match(page.text, /LearnPoker/)
  assert.equal((await call('GET', '/assets/app.js')).type, 'text/javascript; charset=utf-8')
  assert.equal((await call('GET', '/assets/manca.js')).status, 404)
})

test('non esce dalla cartella dei file compilati', async () => {
  for (const path of ['/../segreto.txt', '/%2e%2e/segreto.txt', '/assets/..%2f..%2fsegreto.txt', '/%00', '/%zz']) {
    const { status, text } = await call('GET', path)
    assert.ok(status === 404 || status === 400, `${path}: ${status}`)
    assert.ok(!text.includes('segreto'))
  }
})

test('rifiuta Host e Origin diversi dal proprio', async () => {
  for (const host of ['evil.example', `evil.example:${port}`, '127.0.0.1:1', '127.0.0.1']) {
    assert.equal((await call('GET', '/api/progress', undefined, { host })).status, 403, host)
  }
  assert.equal((await call('GET', '/api/progress', undefined, { origin: 'http://evil.example' })).status, 403)
  for (const origin of ['http://evil.example', 'null', `https://127.0.0.1:${port}`, '']) {
    assert.equal((await call('POST', '/api/progress', wrong, { origin })).status, 403, origin)
  }
  // Un browser manda text/plain senza chiedere permesso: va rifiutato anche con Origin giusta.
  assert.equal((await call('POST', '/api/progress', wrong, { 'content-type': 'text/plain' })).status, 415)
  assert.deepEqual((await call('GET', '/api/progress')).json.progress.review, {})
  assert.equal((await call('GET', '/api/progress', undefined, { host: `localhost:${port}` })).status, 200)
})

test('salva i progressi e li ritrova dopo il riavvio', async () => {
  const saved = await call('POST', '/api/progress', wrong)
  assert.equal(saved.status, 200)
  assert.deepEqual(saved.json.due, ['basi-kicker'])
  await new Promise((resolve) => server.close(resolve))
  server = await start()
  assert.deepEqual((await call('GET', '/api/progress')).json, saved.json)
})

test('rifiuta dati non validi, troppo grandi o non JSON', async () => {
  assert.equal((await call('POST', '/api/progress', { type: 'boh' })).status, 400)
  assert.equal((await call('POST', '/api/progress', '{"tronc')).status, 400)
  assert.equal((await call('POST', '/api/progress', JSON.stringify({ x: 'a'.repeat(100_000) }))).status, 413)
  assert.equal((await call('DELETE', '/api/progress')).status, 403, 'senza Origin')
  assert.equal((await call('GET', '/api/altro')).status, 404)
})

test('salva una mano una volta sola e la restituisce come la vedo io', async () => {
  const hand = finishedHand('mano-1')
  assert.equal((await call('POST', '/api/hands', hand)).status, 200)
  assert.equal((await call('POST', '/api/hands', hand)).status, 200)
  await call('POST', '/api/hands', finishedHand('mano-2'))
  const { json, text } = await call('GET', '/api/hands')
  assert.equal(json.total, 2)
  assert.deepEqual(json.hands.map((h: { id: string }) => h.id), ['mano-2', 'mano-1'], 'prima le più recenti')
  assert.equal(json.hands[0].view.seats[0].hole.length, 2)
  assert.equal(json.hands[0].view.seats[1].hole, null)
  assert.ok(!text.includes('deck'))
  const { view, net } = json.hands[0]
  assert.equal(net, view.seats[0].stack - 200)
})

test('rifiuta una mano che il motore non riesce a rigiocare', async () => {
  const hand = finishedHand('mano-3')
  for (const bad of [{ ...hand, actions: [] }, { ...hand, deck: [1, 2] }, { ...hand, id: 7 }, { ...hand, players: null }, null]) {
    assert.equal((await call('POST', '/api/hands', bad)).status, 400)
  }
  assert.equal((await call('GET', '/api/hands')).json.total, 2)
})

test('esporta progressi e mani in un file', async () => {
  const { json, status } = await call('GET', '/api/export')
  assert.equal(status, 200)
  assert.deepEqual(json.progress.review, { 'basi-kicker': [] })
  assert.equal(json.hands.length, 2)
  assert.deepEqual(json.hands, JSON.parse(await readFile(join(root, 'dati', 'mani.json'), 'utf8')))
})

test('un esercizio che non esiste più non torna nel ripasso, ma resta nel file', async () => {
  const path = join(root, 'dati', 'progressi.json')
  await new Promise((resolve) => server.close(resolve))
  const stored = JSON.parse(await readFile(path, 'utf8'))
  await writeFile(path, JSON.stringify({ ...stored, review: { sparito: [], 'basi-kicker': [] } }))
  server = await start()
  const { json } = await call('GET', '/api/progress')
  assert.deepEqual([json.due, Object.keys(json.progress.review)], [['basi-kicker'], ['basi-kicker']])
  assert.ok('sparito' in (await call('GET', '/api/export')).json.progress.review)
  assert.equal(json.dataDir, join(root, 'dati'))
})

test('un indirizzo malformato è una richiesta sbagliata, non un errore del server', async () => {
  assert.equal((await call('GET', '//')).status, 400)
})

test('avvisa se un file era illeggibile', async () => {
  await new Promise((resolve) => server.close(resolve))
  await writeFile(join(root, 'dati', 'progressi.json'), 'rotto')
  server = await start()
  const { json } = await call('GET', '/api/progress')
  assert.equal(json.notices.length, 1)
  assert.match(json.notices[0], /progressi\.json\.illeggibile-\d+/)
})
