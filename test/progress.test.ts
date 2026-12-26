import test from 'node:test'
import assert from 'node:assert/strict'
import { applyUpdate, dueToday, emptyProgress, isProgress, parseUpdate, withDefaults, type Update } from '../src/data/progress.ts'

const at = (day: string) => new Date(`${day}T12:00:00`)
const run = (steps: [Update, string][]) => steps.reduce((p, [update, day]) => applyUpdate(p, update, at(day)), emptyProgress())
const wrong: Update = { type: 'answer', exercise: 'basi-kicker', correct: false }
const right: Update = { type: 'answer', exercise: 'basi-kicker', correct: true }

test('una risposta giusta al primo colpo non entra nel ripasso', () => {
  assert.deepEqual(run([[right, '2026-12-23']]).review, {})
})

test('uno sbaglio entra nel ripasso ed esce dopo due risposte giuste in giorni diversi', () => {
  const first = run([[wrong, '2026-12-23']])
  assert.deepEqual(dueToday(first, at('2026-12-23')), ['basi-kicker'])
  const sameDay = run([[wrong, '2026-12-23'], [right, '2026-12-23'], [right, '2026-12-23']])
  assert.deepEqual(sameDay.review, { 'basi-kicker': ['2026-12-23'] })
  assert.deepEqual(dueToday(sameDay, at('2026-12-23')), [], 'per oggi basta')
  assert.deepEqual(dueToday(sameDay, at('2026-12-24')), ['basi-kicker'])
  assert.deepEqual(run([[wrong, '2026-12-23'], [right, '2026-12-23'], [right, '2026-12-24']]).review, {})
})

test('un nuovo sbaglio azzera il conto', () => {
  assert.deepEqual(run([[wrong, '2026-12-23'], [right, '2026-12-23'], [wrong, '2026-12-24']]).review, { 'basi-kicker': [] })
})

test('il giorno è quello del Mac, non quello UTC', () => {
  const night = new Date(2026, 11, 24, 0, 30)
  const p = applyUpdate(applyUpdate(emptyProgress(), wrong, night), right, night)
  assert.deepEqual(p.review['basi-kicker'], ['2026-12-24'])
})

test('la verifica si supera con 8 su 10 e un risultato peggiore non la toglie', () => {
  const quiz = (score: number): Update => ({ type: 'quiz', lesson: 'basi', score })
  assert.deepEqual(run([[quiz(7), '2026-12-23']]).lessons.basi, { step: 0, best: 7, passedAt: null })
  const passed = run([[quiz(7), '2026-12-23'], [quiz(8), '2026-12-24'], [quiz(3), '2026-12-25']]).lessons.basi
  assert.equal(passed.best, 8)
  assert.equal(passed.passedAt, at('2026-12-24').toISOString())
})

test('ricorda il passo della lezione e le impostazioni', () => {
  const p = run([
    [{ type: 'step', lesson: 'la-mano', step: 3 }, '2026-12-23'],
    [{ type: 'settings', settings: { seats: 9, speed: 'veloce' } }, '2026-12-23'],
  ])
  assert.deepEqual(p.lessons['la-mano'], { step: 3, best: null, passedAt: null })
  assert.equal(p.lessons.basi, undefined)
  assert.deepEqual(p.settings, { seats: 9, speed: 'veloce', showProfiles: true, coach: 'guidata' })
})

test('due scelte veloci al tavolo restano tutte e due', () => {
  // Ognuna manda solo ciò che cambia: la seconda può partire prima che la prima sia salvata.
  const p = run([[{ type: 'settings', settings: { seats: 9 } }, '2026-12-23'], [{ type: 'settings', settings: { speed: 'veloce' } }, '2026-12-23']])
  assert.deepEqual(p.settings, { seats: 9, speed: 'veloce', showProfiles: true, coach: 'guidata' })
})

test('rifiuta aggiornamenti senza senso', () => {
  const bad = [
    null, 5, {}, { type: 'boh' }, { type: 'step', lesson: 'basi', step: -1 }, { type: 'step', lesson: 'basi', step: 99 },
    { type: 'step', lesson: 'nove', step: 1 }, { type: 'step', lesson: '__proto__', step: 1 },
    { type: 'answer', exercise: 'inventato', correct: true }, { type: 'answer', exercise: 'toString', correct: false },
    { type: 'quiz', lesson: 'basi', score: 11 }, { type: 'quiz', lesson: 'basi', score: 7.5 },
    { type: 'settings', settings: { seats: 12, speed: 'lenta' } }, { type: 'settings', settings: { seats: 6, speed: 'x' } },
    { type: 'settings', settings: {} }, { type: 'settings', settings: { speed: 'x' } }, { type: 'settings', settings: { seats: undefined } }, { type: 'settings', settings: { showProfiles: 'no' } }, { type: 'settings', settings: { seats: 6, showProfiles: null } }, { type: 'settings', settings: { coach: 'muta' } }, { type: 'settings' },
  ]
  const known = { exercises: new Set(['basi-kicker']), steps: { basi: 7, 'la-mano': 9 } }
  for (const value of bad) assert.throws(() => parseUpdate(value, known), JSON.stringify(value))
  assert.deepEqual(parseUpdate({ ...wrong, extra: 1 }, known), wrong)
  assert.deepEqual(parseUpdate({ type: 'settings', settings: { seats: 3, extra: 1 } }, known), { type: 'settings', settings: { seats: 3 } })
})

test('la scelta di nascondere i profili si salva da sola, e falso non vuol dire assente', () => {
  const update = parseUpdate({ type: 'settings', settings: { showProfiles: false } }, { exercises: new Set(), steps: {} })
  assert.deepEqual(applyUpdate(emptyProgress(), update, at('2026-12-25')).settings, { seats: 6, speed: 'normale', showProfiles: false, coach: 'guidata' })
})

test('un’impostazione non valida torna al predefinito e non fa perdere le lezioni né le altre scelte', () => {
  const lessons = { basi: { step: 3, best: 9, passedAt: null } }
  const read = (settings: unknown) => {
    const file: unknown = JSON.parse(JSON.stringify({ lessons, review: {}, settings }))
    assert.ok(isProgress(file), JSON.stringify(settings))
    return withDefaults(file)
  }
  const defaults = emptyProgress().settings
  const chosen = { seats: 9, speed: 'veloce', showProfiles: false, coach: 'silenziosa' }
  for (const [field, values] of Object.entries({ seats: [12, 1, '6', null], speed: ['x', null], showProfiles: ['no', 1, null], coach: ['muta', true, null] })) {
    for (const value of values) {
      const { settings, lessons: kept } = read({ ...chosen, [field]: value })
      assert.deepEqual(settings, { ...defaults, ...chosen, [field]: defaults[field as keyof typeof defaults] }, `${field}: ${value}`)
      assert.deepEqual(kept, lessons)
    }
  }
  assert.deepEqual(read({ seats: 6, speed: 'normale' }).settings, defaults, 'nei file vecchi mancano')
  for (const settings of [undefined, null, 'x', [], 5]) assert.deepEqual(read(settings).settings, defaults)
})

test('riconosce un file di progressi valido', () => {
  assert.ok(isProgress(JSON.parse(JSON.stringify(run([[wrong, '2026-12-23'], [{ type: 'quiz', lesson: 'basi', score: 9 }, '2026-12-23']])))))
  for (const value of [null, [], {}, { ...emptyProgress(), lessons: { basi: 3 } }, { ...emptyProgress(), review: [] }, { ...emptyProgress(), review: { a: 'b' } }]) {
    assert.ok(!isProgress(value), JSON.stringify(value))
  }
})
