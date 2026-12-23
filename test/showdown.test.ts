import test from 'node:test'
import assert from 'node:assert/strict'
import { play, setup, stacksOf } from './helpers.ts'

const DRY = '2c 7d 9h Js 3c'

test('main pot e side pot vanno a vincitori diversi', () => {
  const state = play(setup({
    stacks: [100, 300, 300], button: 0, holes: ['As Ad', 'Ks Kd', 'Qs Qd'], board: DRY,
  }), 'c r300 c')
  assert.deepEqual(stacksOf(state), [300, 400, 0])
})

test('tre side pot con quattro all-in', () => {
  const state = play(setup({
    stacks: [500, 100, 200, 300], button: 0, holes: ['Ts Td', 'As Ad', 'Ks Kd', 'Qs Qd'], board: DRY,
  }), 'r300 r500 c c')
  // Main 400 agli assi, 300 ai re, 200 alle donne, 200 restituiti ai dieci.
  assert.deepEqual(stacksOf(state), [200, 400, 300, 200])
  assert.deepEqual(state.result!.refund, { seat: 0, amount: 200 })
})

test('il board è la mano migliore: piatto diviso', () => {
  const state = play(setup({
    stacks: [1000, 1000], holes: ['2c 3d', '4h 4d'], board: 'Ts Js Qs Ks As',
  }), 'r1000 c')
  assert.deepEqual(stacksOf(state), [1000, 1000])
})

test('fiche dispari al primo vincitore a sinistra del bottone', () => {
  // Piatto 25: 10 a testa più lo small blind foldato da 5.
  const state = play(setup({
    stacks: [1000, 1000, 1000], blinds: [5, 10], button: 0, holes: ['As Kd', '2h 3h', 'Ad Kc'], board: DRY,
  }), 'c f k k k k k k k')
  assert.deepEqual(stacksOf(state), [1002, 995, 1003])
})

test('ogni side pot divide le proprie fiches dispari separatamente', () => {
  // Main 3×25 = 75 diviso tra posti 0 e 1; side 2×26 = 52 + 0: tutto al posto 1.
  const state = play(setup({
    stacks: [25, 51, 51], blinds: [5, 10], button: 2, holes: ['As Kd', 'Ad Kc', 'Qs 8d'], board: DRY,
  }), 'r51 c c')
  assert.deepEqual(stacksOf(state), [38, 37 + 52, 0])
})

test('con un all-in tutte le mani si scoprono', () => {
  const state = play(setup({
    stacks: [1000, 1000], holes: ['2h 4d', 'As Ad'], board: DRY,
  }), 'r1000 c')
  assert.deepEqual([...state.result!.shown].sort(), [0, 1])
})

test('senza all-in mostra per primo l’ultimo aggressore del river; chi perde può non mostrare', () => {
  const base = setup({ stacks: [5000, 5000], button: 0, holes: ['As Ad', 'Kh Qd'], board: DRY })
  const river = play(base, 'c k k k k k')
  assert.deepEqual(play(river, 'k b200 c').result!.shown, [0])
  assert.deepEqual(play(river, 'b200 c').result!.shown, [1, 0])
})

test('senza puntate al river mostra per primo chi è a sinistra del bottone', () => {
  const base = setup({ stacks: [5000, 5000], button: 0, holes: ['As Ad', 'Kh Qd'], board: DRY })
  assert.deepEqual(play(base, 'c k k k k k k k').result!.shown, [1, 0])
})

test('se al river tutti fanno check, chi aveva puntato prima non mostra per primo', () => {
  const base = setup({ stacks: [5000, 5000], button: 0, holes: ['As Ad', 'Kh Qd'], board: DRY })
  assert.deepEqual(play(base, 'c k k k k b200 c k k').result!.shown, [1, 0])
})

test('chi divide il piatto mostra sempre', () => {
  const base = setup({ stacks: [5000, 5000], button: 0, holes: ['As Kd', 'Ad Kc'], board: DRY })
  assert.deepEqual(play(base, 'c k k k k k k k').result!.shown, [1, 0])
})
