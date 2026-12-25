import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement, type ReactElement } from 'react'
import { renderToString } from 'react-dom/server'
import { createServer } from 'vite'

// I file di src/web si controllano con un altro tsconfig: qui si caricano senza tipi.
const web = (file: string) => import(new URL(`../src/web/${file}`, import.meta.url).href)
const settle = () => new Promise((done) => setTimeout(done, 20))

test('il worker manda i profili nascosti solo quando mi alzo, non quando salva', async () => {
  const sent: any[] = []
  const scope: any = { postMessage: (message: unknown) => sent.push(structuredClone(message)) }
  Object.assign(globalThis, { self: scope })
  await web('table.worker.ts')
  const tell = (data: unknown) => scope.onmessage({ data })
  const views = () => sent.filter(({ type }) => type === 'view')

  tell({ type: 'start', seats: 6, speed: 'veloce', showProfiles: true, coach: 'silenziosa' })
  await settle()
  assert.equal(views()[0].profiles.length, 6)

  sent.length = 0
  tell({ type: 'start', seats: 6, speed: 'veloce', showProfiles: false, coach: 'guidata' })
  await settle()
  assert.ok(views().length > 0 && views().every(({ profiles }) => profiles === null))
  await tell({ type: 'leave' })
  assert.equal(sent.find(({ type }) => type === 'left').players.length, 5)
})

test('il worker parte con la modalità del coach scelta e la cambia a mano in corso', async (t) => {
  t.mock.method(crypto, 'randomUUID', () => 'coach')
  const sent: any[] = []
  const scope: any = { postMessage: (message: unknown) => sent.push(structuredClone(message)) }
  Object.assign(globalThis, { self: scope })
  await web('table.worker.ts?coach') // un worker nuovo
  const last = () => sent.findLast(({ type }) => type === 'view')
  for (const [mode, other] of [['silenziosa', 'guidata'], ['guidata', 'feedback']]) {
    sent.length = 0
    scope.onmessage({ data: { type: 'start', seats: 2, speed: 'veloce', showProfiles: false, coach: mode } })
    for (let i = 0; i < 100 && !last()?.view.legal; i++) await settle()
    assert.ok(last().view.legal, 'tocca a me')
    assert.equal(last().coach.advice !== null, mode === 'guidata')
    scope.onmessage({ data: { type: 'coach', mode: other } })
    assert.equal(last().coach.advice !== null, other === 'guidata')
  }
})

test('la pagina si siede con la scelta fatta, e si alza davvero solo se non resta niente da salvare', async () => {
  const sent: any[] = []
  let worker: any
  Object.assign(globalThis, { Worker: class { constructor() { worker = this } postMessage(command: unknown) { sent.push(command) } terminate() {} } })
  const { useTable } = await web('useTable.ts')
  let table: any
  renderToString(createElement(() => { table = useTable(); return null }))
  for (const showProfiles of [true, false]) {
    sent.length = 0
    table.sit(6, 'veloce', showProfiles, 'feedback')
    assert.deepEqual(sent, [{ type: 'start', seats: 6, speed: 'veloce', showProfiles, coach: 'feedback' }])
  }
  sent.length = 0
  table.leave()
  worker.onmessage({ data: { type: 'closed', unsaved: 1 } })
  assert.deepEqual(sent, [{ type: 'close' }])
  worker.onmessage({ data: { type: 'closed', unsaved: 0 } })
  assert.deepEqual(sent, [{ type: 'close' }, { type: 'leave' }])
})

test('"Siediti al tavolo" passa la scelta salvata, e i due pulsanti la cambiano', async () => {
  const vite = await createServer({ configFile: false, logLevel: 'silent', appType: 'custom', server: { middlewareMode: true, ws: false, watch: null } })
  try {
    const { PlayPage } = await vite.ssrLoadModule('/src/web/PlayPage.tsx')
    const buttons = (node: any): ReactElement<any>[] =>
      Array.isArray(node) ? node.flatMap(buttons) : !node?.props ? [] : [...(node.type === 'button' ? [node] : []), ...buttons(node.props.children)]
    for (const showProfiles of [true, false]) {
      const calls: unknown[] = []
      const page = PlayPage({
        table: { state: null, sit: (...args: unknown[]) => calls.push(args) },
        settings: { seats: 4, speed: 'lenta', showProfiles, coach: 'silenziosa' },
        saveSettings: (changed: unknown) => calls.push(changed),
      })
      const press = (label: string) => buttons(page.type(page.props)).find(({ props }) => props.children === label)!.props.onClick()
      press('Siediti al tavolo')
      press('No, li indovino')
      press('Sì')
      assert.deepEqual(calls, [[4, 'lenta', showProfiles, 'silenziosa'], { showProfiles: false }, { showProfiles: true }])
    }
  } finally {
    await vite.close()
  }
})
