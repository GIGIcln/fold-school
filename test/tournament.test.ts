import test from 'node:test'
import assert from 'node:assert/strict'
import { createRng } from '../src/engine/rng.ts'
import { viewFor } from '../src/engine/view.ts'
import { positionName } from '../src/table/facts.ts'
import { act, createTournament, deal, levelOf, LEVELS, places, prizeOf, type Tournament } from '../src/table/tournament.ts'
import { randomAction } from './helpers.ts'

const ORDER = ['Tu', 'Ada', 'Bruno', 'Carla', 'Dino', 'Elsa', 'Fabio', 'Gina', 'Ugo']
/** Un torneo già avviato: chi non è nell'elenco è stato eliminato. */
const running = (lastBig: string, alive: string[], stacks: Record<string, number> = {}, seed = 'prova'): Tournament => ({
  ...createTournament('t', seed), lastBig, handNumber: 20,
  players: ORDER.map((id) => ({ id, stack: alive.includes(id) ? stacks[id] ?? 10_000 : 0 })),
})
/** Chi ha il bottone e chi paga i bui nella mano appena distribuita. */
function roles({ hand }: Tournament) {
  const { seats, config, log } = hand!
  const paid = (blind: string) => {
    const event = log.find((e) => e.type === 'blind' && e.blind === blind)
    return event?.type === 'blind' ? seats[event.seat].id : null
  }
  return { button: seats[config.button].id, small: paid('small'), big: paid('big') }
}
const next = (...args: Parameters<typeof running>) => roles(deal(running(...args)))
const without = (...out: string[]) => ORDER.filter((id) => !out.includes(id))

test('si parte in nove con 10.000 fiches, livello 50/100 e ante 100', () => {
  const { players, hand, handNumber, place } = deal(createTournament('t', 'inizio'))
  assert.deepEqual([players.map((p) => p.id), new Set(players.map((p) => p.stack)), handNumber, place], [ORDER, new Set([10_000]), 1, null])
  const { smallBlind, bigBlind, ante, rake, deadSmall } = hand!.config
  assert.deepEqual([smallBlind, bigBlind, ante, rake, deadSmall], [50, 100, 100, undefined, undefined])
  const bigs = new Set(Array.from({ length: 200 }, (_, i) => roles(deal(createTournament('t', `s${i}`))).big))
  assert.equal(bigs.size, 9, 'il primo big blind si sorteggia')
})

test('il livello sale ogni dieci mani, e dopo l’ultimo resta quello', () => {
  assert.deepEqual([1, 10, 11, 20, 21, 151, 160, 161, 999].map(levelOf), [1, 1, 2, 2, 3, 16, 16, 16, 16])
  assert.equal(LEVELS.length, 16)
  const blinds = (handNumber: number) => {
    const { smallBlind, bigBlind, ante } = deal({ ...createTournament('t', 'x'), handNumber }).hand!.config
    return [smallBlind, bigBlind, ante]
  }
  assert.deepEqual([blinds(9), blinds(10)], [[50, 100, 100], [75, 150, 150]], 'la decima mano è ancora del primo livello')
  LEVELS.forEach(({ smallBlind, bigBlind }, i) => assert.ok(bigBlind > smallBlind && (i === 0 || bigBlind > LEVELS[i - 1].bigBlind)))
})

test('i bui avanzano di un posto, chiunque sia uscito', () => {
  // Nella mano prima: Ada bottone, Bruno small blind, Carla big blind.
  assert.deepEqual(next('Carla', ORDER), { button: 'Bruno', small: 'Carla', big: 'Dino' })
  assert.deepEqual(next('Carla', without('Ada')), { button: 'Bruno', small: 'Carla', big: 'Dino' }, 'esce il bottone')
  assert.deepEqual(next('Carla', without('Bruno')), { button: 'Ada', small: 'Carla', big: 'Dino' }, 'esce lo small blind: il bottone sarebbe su un posto vuoto')
  assert.deepEqual(next('Carla', without('Carla')), { button: 'Bruno', small: null, big: 'Dino' }, 'esce il big blind')
  assert.deepEqual(next('Carla', without('Bruno', 'Carla')), { button: 'Ada', small: null, big: 'Dino' }, 'escono tutti e due i bui')
  assert.deepEqual(next('Carla', without('Dino')), { button: 'Bruno', small: 'Carla', big: 'Elsa' }, 'esce chi doveva pagare')
  assert.deepEqual(next('Carla', without('Carla', 'Dino')), { button: 'Bruno', small: null, big: 'Elsa' })
  // La mano dopo quella senza small blind: Dino lo paga, e il bottone resta a Bruno.
  assert.deepEqual(next('Dino', without('Carla')), { button: 'Bruno', small: 'Dino', big: 'Elsa' })
})

test('da tre a due nessuno paga il big blind due volte di fila', () => {
  // Bottone, small e big blind della mano prima, e chi esce.
  assert.deepEqual(next('Tu', ['Tu', 'Bruno']), { button: 'Tu', small: 'Tu', big: 'Bruno' }, 'Ada, Bruno, Tu: esce il bottone')
  assert.deepEqual(next('Bruno', ['Tu', 'Bruno']), { button: 'Bruno', small: 'Bruno', big: 'Tu' }, 'Tu, Ada, Bruno: esce lo small blind')
  assert.deepEqual(next('Bruno', ['Tu', 'Ada']), { button: 'Ada', small: 'Ada', big: 'Tu' }, 'Tu, Ada, Bruno: esce il big blind')
})

test('chi esce nella stessa mano si ordina per le fiches che aveva, e a parità divide', () => {
  const at = (from: number, to = from) => ({ from, to })
  assert.deepEqual(places([1000, 400, 600], [2000, 0, 0]), [at(1), at(3), at(2)])
  assert.deepEqual(places([1000, 500, 500], [2000, 0, 0]), [at(1), at(2, 3), at(2, 3)])
  assert.deepEqual(places([900, 900, 300, 300], [1200, 1200, 0, 0]), [null, null, at(3, 4), at(3, 4)], 'a cavallo dei premi')
  assert.deepEqual(places([900, 200, 300, 200, 100], [1700, 0, 0, 0, 0]), [at(1), at(3, 4), at(2), at(3, 4), at(5)])
  assert.deepEqual([at(1), at(2), at(3), at(4), at(2, 3), at(3, 4), at(8, 9)].map((place) => prizeOf(place)), [50, 30, 20, 0, 25, 10, 0])
})

test('dal primo all’ultimo posto i premi fanno sempre 100, anche divisi', () => {
  const rng = createRng('premi')
  let shared = 0
  for (let i = 0; i < 2_000; i++) {
    // Pochi valori diversi, così le parità capitano spesso.
    let stacks = Array.from({ length: 9 }, () => 1 + rng.int(3))
    let paid = 0
    while (stacks.length > 1) {
      const safe = rng.int(stacks.length)
      const after = stacks.map((stack, seat) => (seat !== safe && rng.next() < 0.4 ? 0 : stack))
      const given = places(stacks, after).filter((place) => place !== null)
      paid += given.reduce((sum, place) => sum + prizeOf(place), 0)
      if (given.some(({ from, to }) => from <= 3 && to > from)) shared++
      stacks = after.filter((stack) => stack > 0)
    }
    assert.ok(Math.abs(paid - 100) < 1e-9, `caso ${i}: ${paid}`)
  }
  assert.ok(shared > 100, `premi divisi solo ${shared} volte`)
})

test('tra chi esce insieme contano le fiches dopo l’ante: il big blind può finire dietro', () => {
  // Sono big blind con 600, che dopo l'ante fanno 500; Ada ne ha 550. Bruno copre tutti e due.
  const start = (seed: string) => deal({ ...running('Ugo', ['Tu', 'Ada', 'Bruno'], { Tu: 600, Ada: 550, Bruno: 50_000 }, seed), handNumber: 0 })
  for (let i = 0; ; i++) {
    let t = start(`ante${i}`)
    while (t.hand!.toAct !== null) {
      const { raise } = viewFor(t.hand!, t.hand!.toAct).legal!
      t = act(t, raise ? { type: raise.type, to: raise.max } : { type: 'call' })
    }
    if (t.players.filter((p) => p.stack > 0).length > 1 || t.players[0].stack > 0) continue
    assert.deepEqual(t.place, { from: 3, to: 3 })
    assert.throws(() => deal(t), /finito/)
    break
  }
})

test('500 tornei a caso: fiches conservate, e nessuno salta il big blind né lo paga due volte di fila', () => {
  const seen = { headsUp: 0, deadSmall: 0, won: 0, together: 0 }
  for (let i = 0; i < 500; i++) {
    let t = createTournament('t', `caso${i}`)
    const rng = createRng(`mosse${i}`)
    const bigs: string[] = []
    while (!t.place) {
      const before = t.players.filter((p) => p.stack > 0).length
      t = deal(t)
      const { button, small, big } = roles(t)
      const alive = t.hand!.seats.map((s) => s.id)
      if (bigs.length) assert.notEqual(big, bigs.at(-1), `torneo ${i}: big blind due volte di fila`)
      // Tra un mio big blind e il successivo, chi è ancora in gioco deve averlo pagato una volta sola.
      const last = bigs.lastIndexOf(big!)
      if (last >= 0) for (const id of alive) if (id !== big) assert.equal(bigs.slice(last + 1).filter((x) => x === id).length, 1, `torneo ${i}: ${id}`)
      if (alive.length === 2) assert.equal(small, button)
      else if (bigs.length) assert.equal(small, alive.includes(bigs.at(-1)!) ? bigs.at(-1) : null)
      bigs.push(big!)
      if (alive.length === 2) seen.headsUp++
      if (small === null) seen.deadSmall++
      // Io gioco solo se è gratis: così il torneo arriva spesso in fondo.
      while (t.hand!.toAct !== null) {
        const view = viewFor(t.hand!, t.hand!.toAct)
        t = act(t, view.toAct === 0 && i % 2 ? { type: view.legal!.canCheck ? 'check' : 'fold' } : randomAction(t.hand!, rng))
      }
      assert.equal(t.players.reduce((sum, p) => sum + p.stack, 0), 90_000)
      if (before - t.players.filter((p) => p.stack > 0).length > 1) seen.together++
      assert.ok(t.handNumber < 1000, `torneo ${i} non finisce`)
    }
    const left = t.players.filter((p) => p.stack > 0).length
    if (t.players[0].stack > 0) { seen.won++; assert.deepEqual([t.place, left], [{ from: 1, to: 1 }, 1]) }
    else assert.ok(t.place.from > left)
  }
  for (const [name, count] of Object.entries(seen)) assert.ok(count > 20, `${name} capitato solo ${count} volte`)
})

test('con un posto vuoto la vista resta coerente: nomi dei posti e primo a parlare', () => {
  const t = deal(running('Carla', without('Carla')))
  const view = viewFor(t.hand!, 0)
  assert.equal(view.deadSmall, true)
  assert.equal(positionName(view.toAct!, view.button, view.seats.length, view.deadSmall), 'UTG')
})
