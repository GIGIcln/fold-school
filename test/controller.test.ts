import test from 'node:test'
import assert from 'node:assert/strict'
import { assignProfiles, PROFILE_IDS } from '../src/bots/profiles.ts'
import { advise } from '../src/coach/advise.ts'
import { contrast, judge } from '../src/coach/judge.ts'
import type { Action } from '../src/engine/hand.ts'
import type { PlayerView } from '../src/engine/view.ts'
import { createTable, type CoachMode, type TableUpdate } from '../src/table/controller.ts'
import { NOT_SEEN, observe } from '../src/table/observe.ts'
import { replay, type HandRecord } from '../src/table/session.ts'

function harness(seats: number, seed = 'tavolo', save: (r: HandRecord) => Promise<void | false> = async () => {}, showProfiles = true, coach: CoachMode = 'guidata') {
  const updates: TableUpdate[] = []
  const saved: HandRecord[] = []
  const waits: number[] = []
  let ids = 0
  const table = createTable({
    seed, seats, speed: 'normale', showProfiles, coach,
    emit: (update) => updates.push(structuredClone(update)),
    wait: async (ms) => { waits.push(ms) },
    save: async (r) => {
      if (await save(r) === false) return false
      saved.push(r)
      return true
    },
    newId: () => `m${ids++}`,
    now: () => '2026-12-23T10:00:00.000Z',
  })
  const view = () => updates.filter((u) => u.type === 'view').at(-1)!.view
  return { table, updates, saved, waits, view }
}

const passive = (view: PlayerView): Action => (view.legal!.canCheck ? { type: 'check' } : { type: 'call' })

test('gioca più mani a 2, 6 e 9 posti e salva ogni mano una volta sola', async () => {
  for (const seats of [2, 6, 9]) {
    const { table, saved, view } = harness(seats)
    await table.next()
    for (let hand = 0; hand < 10; hand++) {
      while (!view().result) {
        assert.equal(view().toAct, 0, 'si ferma solo quando tocca a me')
        await table.act(passive(view()))
      }
      assert.equal(saved.length, hand + 1)
      assert.deepEqual(replay(saved[hand]).result, view().result)
      if (view().seats[0].stack === 0) await table.rebuy()
      await table.next()
    }
    assert.equal(new Set(saved.map((r) => r.id)).size, 10)
  }
})

test('nessun messaggio contiene carte altrui prima dello showdown', async () => {
  const { table, updates, view } = harness(6, 'segreto')
  await table.next()
  while (!view().result) await table.act(passive(view()))
  for (const update of updates) {
    if (update.type !== 'view') continue
    const { seats, result } = update.view
    seats.forEach((s, seat) => assert.ok(seat === 0 || s.hole === null || result?.shown.includes(seat)))
    assert.ok(!('deck' in update.view) && !JSON.stringify(update).includes('deck'))
  }
})

/** Gioca `hands` mani facendo solo check e call. */
async function playHands({ table, view }: ReturnType<typeof harness>, hands: number) {
  for (let hand = 0; hand < hands; hand++) {
    if (hand > 0 && view().seats[0].stack === 0) await table.rebuy()
    await table.next()
    while (!view().result) await table.act(passive(view()))
  }
}

test('a profili nascosti nessun messaggio li contiene finché non mi alzo, neanche la mano da salvare', async () => {
  const hidden = harness(6, 'nascosti', undefined, false)
  await playHands(hidden, 5)
  assert.equal(await hidden.table.close(), 0)
  const sent = JSON.stringify([hidden.updates, hidden.saved])
  for (const id of PROFILE_IDS) assert.ok(!sent.includes(id), id)
  assert.ok(hidden.updates.every((u) => u.type !== 'view' || u.profiles === null))
  assert.ok(hidden.saved.length === 5 && hidden.saved.every((r) => !('profiles' in r)))
  // Chiudere non è alzarsi: la finestra può restare aperta e la partita continuare.
  await playHands(hidden, 1)
  assert.ok(!hidden.updates.some((u) => u.type === 'left'))

  hidden.table.leave()
  const left = hidden.updates.at(-1)!
  assert.ok(left.type === 'left')
  assert.deepEqual(left.players.map((p) => p.profile), assignProfiles('nascosti', 6).slice(1))
  assert.deepEqual(left.players.map((p) => p.id), hidden.view().seats.slice(1).map((s) => s.id))
  assert.ok(left.players.every((p) => p.seen.hands === 6))
})

test('a profili visibili arrivano con ogni vista e si salvano con la mano', async () => {
  const shown = harness(6, 'nascosti')
  await playHands(shown, 2)
  const profiles = assignProfiles('nascosti', 6)
  for (const update of shown.updates) if (update.type === 'view') assert.deepEqual(update.profiles, profiles)
  assert.deepEqual(shown.saved.map((r) => r.profiles), [profiles, profiles])
})

test('nascondere i profili non cambia come giocano i bot', async () => {
  const [shown, hidden] = [harness(6, 'uguali'), harness(6, 'uguali', undefined, false)]
  for (const h of [shown, hidden]) await playHands(h, 5)
  assert.deepEqual(shown.saved.map((r) => r.actions), hidden.saved.map((r) => r.actions))
})

test('i conti su chi entra e rilancia crescono solo quando la mano si è vista finire', async () => {
  const h = harness(6, 'conti')
  await playHands(h, 4)
  for (const update of h.updates) {
    if (update.type !== 'view') continue
    const finished = update.view.result ? update.handNumber : update.handNumber - 1
    assert.ok(update.seen.every((s) => s.hands === finished))
  }
  const last = h.updates.findLast((u) => u.type === 'view')!
  assert.deepEqual(last.seen, h.saved.reduce((seen, r) => observe(seen, replay(r).log), last.seen.map(() => NOT_SEEN)))
})

test('il rake pagato compare solo quando la mano è finita', async () => {
  const { table, updates, view } = harness(2, 'rake4')
  await table.next()
  let before = 0
  let paid = 0
  for (let hand = 0; hand < 100; hand++) {
    const start = updates.length
    while (!view().result) {
      const { legal } = view()
      // All-in appena posso: le carte escono una street alla volta e il finale non si deve capire prima.
      await table.act(legal!.raise && hand % 2 ? { type: legal!.raise.type, to: legal!.raise.max } : passive(view()))
    }
    for (const update of updates.slice(start)) {
      if (update.type !== 'view') continue
      if (!update.view.result) assert.equal(update.rakePaid, before)
      else paid = update.rakePaid
    }
    before = paid
    if (view().seats[0].stack === 0) await table.rebuy()
    await table.next()
  }
  assert.ok(paid >= 20, 'nel campione devo vincere più di un all-in')
})

test('dopo il mio fold posso saltare le attese', async () => {
  const { table, waits, view } = harness(6, 'salto')
  await table.next()
  assert.ok(!view().result && view().legal && !view().legal!.canCheck)
  const before = waits.length
  const playing = table.act({ type: 'fold' })
  table.finish()
  await playing
  assert.ok(view().result)
  assert.deepEqual(new Set(waits.slice(before)), new Set([0]))
  await table.next()
  assert.ok(waits.slice(-1)[0] !== 0 || view().toAct === 0, 'la mano dopo torna al ritmo scelto')
})

test('un doppio clic non fa due mosse e una mossa illegale non rompe la mano', async () => {
  const { table, updates, view } = harness(2, 'doppio')
  await table.next()
  while (view().toAct !== 0) await table.next()
  await table.act({ type: 'raise', to: 999_999 })
  assert.equal(updates.at(-1)!.type, 'error')
  assert.equal(view().toAct, 0)
  const own = () => view().log.filter((e) => e.type === 'action' && e.seat === 0).length
  const count = own()
  const action = passive(view())
  await Promise.all([table.act(action), table.act(action)])
  assert.equal(own(), count + 1)
})

test('se il salvataggio fallisce lo dice e riprova alla mano dopo', async () => {
  let broken = true
  const { table, updates, saved, view } = harness(2, 'disco', async () => { if (broken) throw new Error('server spento') })
  const playHand = async () => {
    await table.next()
    while (!view().result) await table.act(view().legal!.canCheck ? { type: 'check' } : { type: 'fold' })
  }
  await playHand()
  assert.deepEqual(updates.at(-1), { type: 'unsaved', count: 1 })
  assert.ok(view().result, 'la mano resta visibile')
  broken = false
  await playHand()
  assert.deepEqual(updates.at(-1), { type: 'unsaved', count: 0 })
  assert.deepEqual(saved.map((r) => r.id), ['m0', 'm1'])
})

test('si passa alla mano dopo anche mentre la precedente si sta ancora salvando', async () => {
  const release: (() => void)[] = []
  const { table, saved, view, updates } = harness(2, 'lento', () => new Promise<void>((resolve) => { release.push(resolve) }))
  const tick = () => new Promise((r) => setImmediate(r))
  const finishHand = async () => {
    while (!view().result) {
      // Senza aspettare la mossa: la sua promessa si chiude solo a salvataggio finito.
      if (view().legal) void table.act(view().legal!.canCheck ? { type: 'check' } : { type: 'fold' })
      await tick()
    }
    await tick()
  }
  void table.next()
  await finishHand()
  const next = table.next()
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(updates.filter((u) => u.type === 'view').at(-1)!.handNumber, 2)
  await finishHand()
  while (saved.length < 2) {
    release.shift()?.()
    await tick()
  }
  await next
  assert.deepEqual(saved.map((r) => r.id), ['m0', 'm1'])
})

test('il saldo della sessione non conta come perse le fiches ancora in gioco', async () => {
  const { table, updates, view } = harness(2, 'saldo')
  await table.next()
  while (!view().result) await table.act(passive(view()))
  const views = updates.filter((u) => u.type === 'view')
  const last = views.at(-1)!
  assert.ok(views.slice(0, -1).every((u) => u.sessionNet === 0), 'durante la prima mano il saldo è zero')
  assert.equal(last.sessionNet, last.view.seats[0].stack - 200)
})

test('alzandosi si finisce la mano già lasciata e si salva quello che manca', async () => {
  const { table, saved, view } = harness(6, 'salto')
  await table.next()
  assert.ok(view().legal && !view().legal!.canCheck)
  const folding = table.act({ type: 'fold' })
  assert.equal(await table.close(), 0)
  await folding
  assert.equal(saved.length, 1)
})

test('alzandosi dice quante mani finite non riesce a salvare, e si può riprovare', async () => {
  let broken = true
  const { table, saved, view } = harness(2, 'disco', async () => { if (broken) throw new Error('server spento') })
  await table.next()
  while (!view().result) await table.act(view().legal!.canCheck ? { type: 'check' } : { type: 'fold' })
  assert.equal(await table.close(), 1)
  broken = false
  assert.equal(await table.close(), 0)
  assert.equal(saved.length, 1)
})

test('alzandosi a metà mano, con le carte ancora in gioco, non resta in attesa', async () => {
  const { table, saved, waits } = harness(6, 'salto')
  await table.next()
  assert.equal(await table.close(), 0)
  assert.equal(saved.length, 0)
  waits.length = 0
  await table.act({ type: 'fold' })
  assert.ok(waits.length > 0 && !waits.includes(0), 'se resto e continuo, tornano le pause')
})

test('una mano rifiutata si segnala, non si ritenta e non blocca le altre', async () => {
  const { table, updates, saved, view } = harness(2, 'disco', async (r) => (r.id === 'm0' ? false : undefined))
  for (let i = 0; i < 2; i++) {
    await table.next()
    while (!view().result) await table.act(view().legal!.canCheck ? { type: 'check' } : { type: 'fold' })
  }
  assert.deepEqual(saved.map((r) => r.id), ['m1'])
  assert.equal(updates.filter((u) => u.type === 'refused').length, 1)
  assert.ok(!updates.some((u) => u.type === 'unsaved'))
  assert.equal(await table.close(), 0)
})

test('con il server fermo si fa un solo tentativo, non uno per ogni mano in attesa', async () => {
  let attempts = 0
  const { table, view } = harness(2, 'disco', async () => { attempts++; throw new Error('server fermo') })
  for (let i = 0; i < 3; i++) {
    await table.next()
    while (!view().result) await table.act(view().legal!.canCheck ? { type: 'check' } : { type: 'fold' })
  }
  attempts = 0
  assert.equal(await table.close(), 3)
  assert.equal(attempts, 1)
})

type ViewUpdate = Extract<TableUpdate, { type: 'view' }>
const views = (h: ReturnType<typeof harness>) => h.updates.filter((u): u is ViewUpdate => u.type === 'view')
/** Sempre call o check, ma la prima mossa di ogni mano con una puntata davanti è un fold una volta su due. */
async function playMixed(h: ReturnType<typeof harness>, hands: number) {
  for (let hand = 0; hand < hands; hand++) {
    if (hand > 0 && h.view().seats[0].stack === 0) await h.table.rebuy()
    await h.table.next()
    while (!h.view().result) await h.table.act(hand % 2 && !h.view().legal!.canCheck ? { type: 'fold' } : passive(h.view()))
  }
}

test('guidata: il consiglio arriva quando tocca a me, con la stessa vista, e mai dopo', async () => {
  const h = harness(6, 'guida')
  await playMixed(h, 6)
  const all = views(h)
  assert.ok(all.some((u) => u.view.legal))
  for (const { view, coach, profiles } of all) {
    assert.deepEqual(coach.advice, view.legal ? advise(view, profiles!) : null)
    assert.equal(coach.comment, null)
  }
})

test('feedback: niente prima della mossa, il commento subito dopo, fino alla mano nuova', async () => {
  const h = harness(6, 'guida', undefined, true, 'feedback')
  await h.table.next()
  for (let hand = 0; hand < 6; hand++) {
    while (!h.view().result) {
      const before = h.view()
      const start = h.updates.length
      const action = passive(before)
      const index = before.log.filter((e) => e.type === 'action').length
      await h.table.act(action)
      const { comment } = (h.updates[start] as ViewUpdate).coach
      const expected = advise(before, assignProfiles('guida', 6))
      assert.deepEqual([comment!.advice, comment!.verdict], [expected, judge(expected, action, index)])
      assert.equal(comment!.played, action.type)
    }
    const start = h.updates.length
    if (h.view().seats[0].stack === 0) await h.table.rebuy()
    await h.table.next()
    assert.equal((h.updates[start] as ViewUpdate).coach.comment, null)
  }
  assert.ok(views(h).every((u) => u.coach.advice === null))
})

test('silenziosa: niente durante il gioco, il riepilogo quando mi alzo', async () => {
  const h = harness(6, 'zitto', undefined, true, 'silenziosa')
  await playMixed(h, 12)
  assert.ok(views(h).every((u) => u.coach.advice === null && u.coach.comment === null && u.coach.contrast === null))
  h.table.leave()
  const left = h.updates.at(-1)!
  assert.ok(left.type === 'left' && left.review)
  const { total, good, close, errors, worst } = left.review
  const verdicts = h.saved.flatMap((r) => r.verdicts!)
  assert.equal(total, verdicts.length)
  assert.deepEqual([good, close, errors], ['buona', 'al limite', 'errore'].map((g) => verdicts.filter((v) => v.grade === g).length))
  assert.ok(errors > 0 && worst.length === Math.min(3, errors), `${errors} errori`)
  const cost = Math.max(...verdicts.map((v) => v.cost ?? 0))
  assert.ok(worst[0].text.includes(`In media costa ${cost.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} fiches`), worst[0].text)
  assert.match(worst[0].title, /^Mano \d+\. (Preflop|Flop|Turn|River): \w+/)
})

test('nelle altre modalità alzandosi non c’è un riepilogo', async () => {
  for (const mode of ['guidata', 'feedback'] as const) {
    const h = harness(6, 'zitto', undefined, true, mode)
    await playMixed(h, 2)
    h.table.leave()
    assert.equal((h.updates.at(-1) as Extract<TableUpdate, { type: 'left' }>).review, null)
  }
})

test('la modalità si cambia mentre tocca a me: il consiglio compare o sparisce', async () => {
  const h = harness(6, 'cambio', undefined, true, 'silenziosa')
  h.table.setCoach('silenziosa') // prima della prima mano non c'è ancora niente da mostrare
  assert.equal(h.updates.length, 0)
  await h.table.next()
  assert.ok(h.view().legal)
  h.table.setCoach('guidata')
  assert.ok(views(h).at(-1)!.coach.advice)
  assert.ok(h.view().legal, 'la mano resta dov’era')
  h.table.setCoach('feedback')
  assert.equal(views(h).at(-1)!.coach.advice, null)
})

test('i giudizi si salvano con la mano, uno per ogni mia mossa e uguali in ogni modalità', async () => {
  const [guided, quiet] = (['guidata', 'silenziosa'] as const).map((mode) => harness(6, 'salva', undefined, true, mode))
  for (const h of [guided, quiet]) await playMixed(h, 6)
  assert.deepEqual(guided.saved.map((r) => r.verdicts), quiet.saved.map((r) => r.verdicts))
  for (const record of guided.saved) {
    const mine = replay(record).log.filter((e) => e.type === 'action').flatMap((e, i) => (e.type === 'action' && e.seat === 0 ? [i] : []))
    assert.deepEqual((record.verdicts ?? []).map((v) => v.action), mine)
  }
  // Il contrasto con il risultato arriva solo a mano finita.
  for (const { view, coach } of views(guided)) if (!view.result) assert.equal(coach.contrast, null)
  for (const [i, last] of views(guided).filter((u) => u.view.result).entries()) assert.equal(last.coach.contrast, contrast(guided.saved[i].verdicts ?? [], last.view))
})

test('una mossa illegale non lascia un voto', async () => {
  const h = harness(6, 'cambio', undefined, true, 'feedback')
  await h.table.next()
  await h.table.act({ type: 'raise', to: 999_999 })
  assert.equal(h.updates.at(-1)!.type, 'error')
  await playMixed({ ...h, table: { ...h.table, next: async () => {} } }, 1)
  assert.equal(h.saved[0].verdicts!.length, replay(h.saved[0]).log.filter((e) => e.type === 'action' && e.seat === 0).length)
})

test('a profili nascosti il consiglio non li usa e non dice che esistono', async () => {
  const h = harness(6, 'nascosti', undefined, false)
  await playMixed(h, 6)
  for (const { view, coach } of views(h)) if (view.legal) assert.deepEqual(coach.advice, advise(view, Array(6).fill(null)))
  const sent = JSON.stringify([h.updates, h.saved]).toLowerCase()
  for (const word of [...PROFILE_IDS, 'conto che è']) assert.ok(!sent.includes(word), word)
  // Lo stesso tavolo a profili visibili dà numeri diversi: il profilo, quando c'è, conta.
  const shown = harness(6, 'nascosti')
  await playMixed(shown, 6)
  assert.notDeepEqual(views(shown).map((u) => u.coach.advice?.numbers), views(h).map((u) => u.coach.advice?.numbers))
})
