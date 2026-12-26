import test from 'node:test'
import assert from 'node:assert/strict'
import type { ProfileId } from '../src/bots/profiles.ts'
import { advise } from '../src/coach/advise.ts'
import { AVVERSARI } from '../src/course/avversari.ts'
import { solution, type Exercise } from '../src/course/exercises.ts'

const exercises: Exercise[] = [...AVVERSARI.steps.map((s) => s.exercise), ...AVVERSARI.quiz]

/** Risposte trovate a mano, leggendo le tabelle dei profili. */
const BY_HAND: Record<string, string> = {
  'avv-es-assi': 'Loose e passivo',
  'avv-es-profili': 'Roccia',
  'avv-es-roccia': 'Fold',
  'avv-es-station': 'Bet 24',
  'avv-es-maniaco': 'Call 24',
  'avv-es-solido': 'Call 6',
  'avv-es-quante': 'Quasi niente: è troppo presto',
  'avv-es-tell': 'Al raise: una roccia lo fa quasi solo con mani forti',
  'avv-q-chi-station': 'Calling station',
  'avv-q-chi-solido': 'Solido',
  'avv-q-chi-maniaco': 'Maniaco',
  'avv-q-ordine': 'Roccia, Solido, Calling station, Maniaco',
  'avv-q-aj-roccia': 'Fold',
  'avv-q-at-maniaco': 'Call 6',
  'avv-q-tt-roccia': 'Fold',
  'avv-q-aq-maniaco': 'Call 12',
  'avv-q-station-punta': 'Fold',
  'avv-q-a9-maniaco': 'Call 17',
  'avv-q-kj-station': 'Bet 24',
  'avv-q-bluff': 'Calling station',
  'avv-q-sconosciuto': 'Con le tabelle e le regole di base, finché non vedo come giocano',
  'avv-q-venti': 'Forse, ma potrebbe anche essere un solido',
  'avv-q-showdown': 'Che il suo range è più largo di quanto pensavi',
  'avv-q-studio': 'I movimenti delle braccia',
  'avv-q-miei': 'Fare sempre gli stessi gesti, con gli stessi tempi',
  'avv-q-arrabbiato': 'Niente: continuo a puntare le mani buone',
}

test('ogni risposta torna con quella trovata a mano', () => {
  assert.deepEqual(Object.fromEntries(exercises.map((e) => [e.id, solution(e)])), BY_HAND)
})

/** Chi è l'avversario di ogni situazione, scritto qui di nuovo: posto e profilo. */
const RIVALS: Record<string, [string, number, ProfileId]> = {
  'avv-es-roccia': ['Bruno', 2, 'roccia'], 'avv-es-station': ['Bruno', 2, 'station'], 'avv-es-maniaco': ['Bruno', 2, 'maniaco'], 'avv-es-solido': ['Carla', 3, 'solido'],
  'avv-q-aj-roccia': ['Carla', 3, 'roccia'], 'avv-q-at-maniaco': ['Carla', 3, 'maniaco'], 'avv-q-tt-roccia': ['Ada', 1, 'roccia'], 'avv-q-aq-maniaco': ['Ada', 1, 'maniaco'],
  'avv-q-station-punta': ['Bruno', 2, 'station'], 'avv-q-a9-maniaco': ['Bruno', 2, 'maniaco'], 'avv-q-kj-station': ['Bruno', 2, 'station'],
}
const ask = (id: string, profile: ProfileId | null) => {
  const { scene } = exercises.find((e) => e.id === id)!
  assert.ok(scene && 'view' in scene, id)
  return advise(scene.view, scene.view.seats.map((_, seat) => (seat === RIVALS[id][1] ? profile : null)))
}

test('cambiare gioco secondo il profilo: la stessa mossa del coach con quel profilo visibile', () => {
  assert.deepEqual(exercises.filter((e) => e.scene && 'view' in e.scene).map((e) => e.id).toSorted(), Object.keys(RIVALS).toSorted())
  for (const [id, [name, seat, profile]] of Object.entries(RIVALS)) {
    const e = exercises.find((x) => x.id === id)!
    assert.ok(e.kind === 'choice' && e.scene && 'view' in e.scene, id)
    assert.equal(e.scene.view.seats[seat].id, name, id)
    assert.match(e.prompt, new RegExp(`${name}(?: è|,) un[a’]? ?(?:calling )?${profile}`), id)
    const { best, okay } = ask(id, profile)
    assert.equal(best.length, 1, id)
    const offered = e.options.map((option) => option.split(' ')[0].toLowerCase())
    assert.equal(offered[e.answer], best[0], id)
    assert.ok(!offered.some((move) => (okay as string[]).includes(move)), `${id}: ${okay}`)
  }
})

test('i confronti scritti nelle spiegazioni: con un altro avversario il consiglio cambia davvero', () => {
  const first = (id: string, profile: ProfileId | null) => ask(id, profile).best.join('/')
  assert.equal(first('avv-es-roccia', null), 'call')
  assert.equal(first('avv-es-station', 'roccia'), 'check')
  assert.equal(first('avv-es-maniaco', null), 'fold')
  assert.deepEqual([first('avv-es-solido', null), first('avv-es-solido', 'roccia')], ['call', 'fold'])
  assert.equal(first('avv-q-at-maniaco', null), 'fold')
  assert.equal(first('avv-q-aq-maniaco', 'roccia'), 'fold')
  assert.equal(first('avv-q-a9-maniaco', null), 'fold')
})

const bodies = Object.fromEntries(AVVERSARI.steps.map((s) => [s.id, s.body.map((b) =>
  'p' in b ? b.p : 'list' in b ? b.list.join('\n') : 'steps' in b ? b.steps.join('\n') : 'caption' in b ? b.caption ?? '' : '').join('\n')]))

/** Gli intervalli su 20, 60 e 200 mani sono rifatti con la somma binomiale, fuori dalla lezione. */
const IN_THE_TEXT: Record<string, string[]> = {
  'avv-profili': ['entra in 8-16 mani su 100 e rilancia con 3-9', 'entra in 45-65 mani su 100 e rilancia con 2-8', 'entra in 18-28 mani su 100 e rilancia con 14-22', 'entra in 55-75 mani su 100 e rilancia con 35-55'],
  'avv-roccia': ['folda circa 51 volte su 100', 'il 33% delle volte'],
  'avv-station': ['folda solo 14 volte su 100'],
  'avv-maniaco': ['ti dà il 59% di equity se le fa un maniaco, meno dell’1% se le fa un solido', 'folda circa 61 volte su 100'],
  'avv-quante': ['la roccia ne gioca di solito da 0 a 5, il solido da 2 a 8, la calling station da 7 a 15', 'da 3 a 12, il solido da 9 a 19, la calling station da 27 a 39', 'da 17 a 32, il solido da 36 a 56, la calling station da 98 a 122', 'Con 20 mani'],
  'avv-es-quante': ['entra 23 volte su 100', 'il 18% delle volte'],
  'avv-q-aj-roccia': ['il 36%'],
  'avv-q-venti': ['di solito da 2 a 8: 3 ci sta'],
  'avv-q-tt-roccia': ['il 19%', 'il 32%'],
  'avv-q-bluff': ['circa 14 volte su 100, il solido 45, la roccia 51'],
}

test('i numeri nelle spiegazioni tornano', () => {
  for (const [id, wanted] of Object.entries(IN_THE_TEXT)) {
    const text = bodies[id] ?? exercises.find((e) => e.id === id)!.why
    for (const piece of wanted) assert.ok(text.includes(piece), `${id}: manca "${piece}"`)
  }
  const texts = [...Object.values(bodies), ...exercises.map((e) => `${e.prompt} ${e.why}`)]
  assert.ok(!texts.some((text) => /undefined|NaN|\d\.\d{1,2}(?!\d)|\d\.\d{4}|\bil (?:1|8|11|8\d)%/.test(text)))
})

test('sui tell nessuna percentuale, e il limite dello studio è scritto', () => {
  assert.doesNotMatch(bodies['avv-tell'], /%/)
  assert.match(bodies['avv-tell'], /un solo studio/)
  assert.match(bodies['avv-tell'], /un resoconto, non l’articolo originale/)
  assert.match(bodies['avv-profili'], /caricature.*non sono statistiche di giocatori veri/)
})
