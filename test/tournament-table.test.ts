import test from 'node:test'
import assert from 'node:assert/strict'
import { assignProfiles, PROFILE_IDS, profileBot } from '../src/bots/profiles.ts'
import { advise } from '../src/coach/advise.ts'
import { Invalid, openArchive } from '../src/data/archive.ts'
import type { Action } from '../src/engine/hand.ts'
import { createRng } from '../src/engine/rng.ts'
import { viewFor, type PlayerView } from '../src/engine/view.ts'
import { createTable, type CoachMode, type TableUpdate } from '../src/table/controller.ts'
import { replay, type HandRecord } from '../src/table/session.ts'
import { act, deal, handsToNextLevel, newTournament, parseTournament, PRIZES, recordTournament, resumeTournament, type SavedTournament } from '../src/table/tournament.ts'
import { memoryDisk } from './disk.ts'

const known = { exercises: new Set<string>(), steps: {} }
const SECRET = 'seme-dei-profili'
const fresh = (seed: string, showProfiles = false) => newTournament(`t-${seed}`, `${seed}/inizio`, SECRET, showProfiles)
type ViewUpdate = Extract<TableUpdate, { type: 'view' }>
type Saved = { record: HandRecord; tournament: SavedTournament | null }

function sit(tournament: SavedTournament, seed: string, { coach = 'feedback' as CoachMode, save = async (_: Saved) => {} } = {}) {
  const updates: TableUpdate[] = []
  const saved: Saved[] = []
  let ids = 0
  const table = createTable({
    seed, seats: 2, speed: 'veloce', showProfiles: true, tournament, coach,
    emit: (update) => updates.push(structuredClone(update)),
    wait: async () => {},
    save: async (record, state) => {
      const both = structuredClone({ record, tournament: state! })
      await save(both)
      saved.push(both)
      return true
    },
    newId: () => `${seed}-${ids++}`,
    now: () => '2027-01-02T10:00:00.000Z',
  })
  const views = () => updates.filter((u): u is ViewUpdate => u.type === 'view')
  return { table, updates, saved, views, last: () => views().at(-1)! }
}
type Seat = ReturnType<typeof sit>

/** Entro solo con le mani che mi portano lontano: abbastanza per vedere uscire qualcuno, in fretta. */
const careful = ({ legal }: PlayerView): Action => ({ type: legal!.canCheck ? 'check' : 'fold' })
const loose = ({ legal }: PlayerView): Action => ({ type: legal!.canCheck ? 'check' : 'call' })
async function play(seat: Seat, hands = Infinity, move = careful) {
  for (let i = 0; i < hands && !(seat.updates.length && seat.last().standing!.place); i++) {
    await seat.table.next()
    while (!seat.last().view.result) await seat.table.act(move(seat.last().view))
  }
}

/** Un torneo intero a profili nascosti: serve a più test. */
const whole = sit(fresh('intero'), 'mazzo')
const played = play(whole)

test('un torneo si gioca fino in fondo, e i bot guardano i premi', async () => {
  await played
  const { place } = whole.last().standing!
  assert.ok(place && place.from <= 7, `fuori troppo presto per vedere qualcosa: ${place?.from}`)
  // Lo stesso torneo, senza tavolo: con i premi viene identico, senza no.
  const profiles = new Map(whole.saved[0].tournament!.players.map(({ id }, seat) => [id, assignProfiles(SECRET, 9)[seat]]))
  const moves = (prizes?: number[]) => {
    let t = resumeTournament(fresh('intero'), 'mazzo')
    const rng = createRng('mazzo/bot')
    const all: Action[][] = []
    for (let hand = 0; hand < whole.saved.length && !t.place; hand++) {
      t = deal(t)
      while (t.hand!.toAct !== null) {
        const view = viewFor(t.hand!, t.hand!.toAct)
        t = act(t, view.seat === 0 ? careful(view) : profileBot(view, profiles.get(view.seats[view.seat].id)!, rng, prizes))
      }
      all.push(t.actions)
    }
    return all
  }
  assert.deepEqual(whole.saved.map(({ record }) => record.actions), moves(PRIZES))
  assert.notDeepEqual(whole.saved.map(({ record }) => record.actions), moves())
})

test('il coach guarda i premi, e a profili nascosti non li usa', async () => {
  await played
  const guided = sit(whole.saved.at(-8)!.tournament!, 'guida', { coach: 'guidata' })
  await play(guided, 4)
  const asked = guided.views().filter(({ view }) => view.legal)
  assert.ok(asked.length > 0)
  for (const { view, coach } of asked) assert.deepEqual(coach.advice, advise(view, view.seats.map(() => null), PRIZES))
  assert.ok(asked.some(({ view, coach }) => JSON.stringify(coach.advice) !== JSON.stringify(advise(view, view.seats.map(() => null)))), 'senza premi direbbe altro')
})

test('chi esce si vede solo a mano finita, e nessun messaggio svela i profili o il loro seed', async () => {
  await played
  let out = 0
  for (const { view, standing, profiles, seen } of whole.views()) {
    const gone = standing!.players.filter(({ place }) => place).map(({ id }) => id)
    if (!view.result) assert.equal(standing!.players.length - gone.length, view.seats.length, 'chi è nella mano è ancora in gioco')
    assert.ok(gone.length >= out)
    out = gone.length
    assert.deepEqual([profiles, seen.length], [null, view.seats.length])
  }
  assert.ok(out > 1)
  const sent = JSON.stringify([whole.updates, whole.saved.map(({ record }) => record)])
  for (const word of [...PROFILE_IDS, SECRET, 'mazzo/']) assert.ok(!sent.includes(word), word)
  assert.ok(!JSON.stringify(whole.updates).includes('"deck"'))
  // Il seed del mazzo non va su disco neanche nello stato del torneo.
  assert.ok(!JSON.stringify(whole.saved.map(({ tournament }) => tournament)).includes('mazzo'))
})

test('a fine torneo si scopre chi erano gli altri e dove sono arrivati; sospendendolo no', async () => {
  await played
  const paused = sit(whole.saved[3].tournament!, 'pausa')
  await play(paused, 1)
  await paused.table.close()
  paused.table.leave()
  assert.deepEqual(paused.updates.at(-1), { type: 'left', players: [], review: null, finished: null })

  await whole.table.close()
  whole.table.leave()
  const left = whole.updates.at(-1)!
  assert.ok(left.type === 'left' && left.finished)
  assert.deepEqual(left.finished, { place: whole.last().standing!.place, hands: whole.saved.length })
  assert.deepEqual(left.players.map(({ profile }) => profile), assignProfiles(SECRET, 9).slice(1))
  assert.deepEqual(left.players.map(({ id, place }) => ({ id, place })), whole.last().standing!.players.slice(1))
  assert.equal(whole.saved.at(-1)!.tournament, null, 'finito, non si riprende')
})

test('si riprende da ogni mano: stack, bui, avversari e statistiche sono quelli di prima', async () => {
  await played
  for (const [i, { record, tournament }] of whole.saved.slice(0, -1).entries()) {
    assert.deepEqual(parseTournament(JSON.parse(JSON.stringify(tournament))), tournament, `mano ${i + 1}`)
    const end = new Map(replay(record).seats.map(({ id, stack }) => [id, stack]))
    for (const { id, stack } of tournament!.players) assert.equal(stack, end.get(id) ?? 0)
    // La mano dopo, ridistribuita con un altro mazzo, ha gli stessi posti, bui e fiches di quella giocata davvero.
    const { players, button, smallBlind, bigBlind, ante, deadSmall, deck } = deal(resumeTournament(tournament!, 'altro')).hand!.config
    const real = whole.saved[i + 1].record
    assert.deepEqual([players.map(({ id, stack }) => ({ id, stack })), button, smallBlind, bigBlind, ante, deadSmall],
      [real.players, real.button, real.smallBlind, real.bigBlind, real.ante, real.deadSmall])
    assert.notDeepEqual(deck, real.deck)
  }
  const middle = whole.saved[Math.floor(whole.saved.length / 2)].tournament!
  const again = sit(middle, 'ripresa')
  await again.table.next()
  const first = again.views()[0]
  assert.equal(first.handNumber, middle.handNumber + 1)
  assert.deepEqual(first.seen, first.view.seats.map(({ id }) => middle.seen[middle.players.findIndex((p) => p.id === id)]))
})

test('a profili visibili si salvano con la mano, solo quelli di chi è in gioco', async () => {
  await played
  const late = { ...whole.saved.at(-3)!.tournament!, showProfiles: true }
  const shown = sit(late, 'visibili')
  await play(shown, 1)
  const all = assignProfiles(SECRET, 9)
  const expected = shown.last().view.seats.map(({ id }) => all[late.players.findIndex((p) => p.id === id)])
  assert.ok(expected.length < 9)
  assert.deepEqual([shown.last().profiles, shown.saved[0].record.profiles], [expected, expected])
})

test('se non si salva, mano e stato si ritentano insieme e in ordine', async () => {
  let broken = true
  const tried: number[] = []
  const seat = sit(fresh('disco'), 'disco', { save: async ({ record }) => { tried.push(record.tournament!.hand); if (broken) throw new Error('disco pieno') } })
  await play(seat, 2)
  assert.deepEqual([seat.saved.length, seat.updates.at(-1)], [0, { type: 'unsaved', count: 2 }])
  broken = false
  assert.equal(await seat.table.close(), 0)
  assert.deepEqual(seat.saved.map(({ record, tournament }) => [record.tournament!.hand, tournament!.handNumber]), [[1, 1], [2, 2]])
})

test('nei tornei non si ricompra', async () => {
  const seat = sit(fresh('no'), 'no')
  await seat.table.rebuy()
  assert.equal(seat.updates.at(-1)!.type, 'error')
})

test('in silenzio, a fine torneo gli errori in premi e quelli in fiches stanno in due elenchi', async () => {
  // Chiamo tutto: gli errori non mancano.
  for (let i = 0; ; i++) {
    const seat = sit(fresh(`zitto${i}`), `zitto${i}`, { coach: 'silenziosa' })
    await play(seat, Infinity, loose)
    seat.table.leave()
    const left = seat.updates.at(-1)!
    assert.ok(left.type === 'left' && left.review)
    const { worst, worstPrize } = left.review
    if (!worst.length || !worstPrize.length) { assert.ok(i < 20); continue }
    for (const { text } of worst) assert.ok(!text.includes('montepremi'), text)
    for (const { text } of worstPrize) assert.match(text, /In media costa .* punti di montepremi su 100/)
    const sizes = worst.flatMap(({ text }) => { const found = /\(([\d.,]+) big blind\)/.exec(text); return found ? [Number(found[1].replace(',', '.'))] : [] })
    assert.ok(sizes.length > 0)
    assert.deepEqual(sizes, sizes.toSorted((a, b) => b - a))
    break
  }
})

test('i bui salgono tra 10 mani alla prima del livello e tra una all’ultima; poi non salgono più', () => {
  assert.deepEqual([1, 2, 10, 11, 150, 151, 400].map(handsToNextLevel), [10, 9, 1, 10, 1, null, null])
})

/** Riapre l'archivio con le prime `hands` mani salvate come fa la pagina: prima la mano, poi lo stato. */
async function archiveWith(list: Saved[]) {
  const disk = memoryDisk()
  const archive = await openArchive(disk, known)
  for (const { record, tournament } of list) {
    assert.ok(await archive.addHand(record))
    await archive.update({ type: 'tournament', saved: tournament })
  }
  return { disk, archive }
}

test('dalle mani salvate si ricava lo stesso piazzamento visto al tavolo, fuori dai conti del cash', async () => {
  await played
  const { archive } = await archiveWith(whole.saved)
  const { places, abandoned } = await archive.tournaments()
  assert.deepEqual([places, abandoned], [[whole.last().standing!.place], 0])
  assert.equal((await archive.stats()).seen.hands, 0)
  assert.equal(archive.suspended(), null)
  assert.ok(!('tournament' in JSON.parse(archive.exportText()).progress))
})

test('il torneo sospeso sopravvive al riavvio, e alla pagina arriva solo il riassunto', async () => {
  await played
  const list = whole.saved.slice(0, 12)
  const { disk, archive } = await archiveWith(list)
  const again = await openArchive(disk, known)
  const state = list.at(-1)!.tournament!
  assert.deepEqual(again.suspended(), state)
  for (const reply of [archive.progress(), again.progress(), await again.update({ type: 'settings', settings: { seats: 3 } })]) {
    assert.ok(!JSON.stringify(reply).includes(SECRET))
    assert.deepEqual(reply.tournament, { id: state.id, hand: 13, stack: state.players[0].stack, left: state.players.filter((p) => p.stack > 0).length })
  }
  assert.deepEqual(again.suspended(), state, 'cambiare un’impostazione non lo tocca')
  assert.deepEqual(await again.tournaments().then(({ places, abandoned }) => [places, abandoned]), [[], 0], 'in sospeso non è abbandonato')
  await again.update({ type: 'tournament', saved: null })
  assert.deepEqual([again.progress().tournament, (await again.tournaments()).abandoned], [null, 1])
})

test('chiudendo tra la mano e lo stato quella mano si rigioca, e vale una volta sola', async () => {
  await played
  const { archive } = await archiveWith(whole.saved.slice(0, 5))
  const lost = whole.saved[5].record
  await archive.addHand(lost) // lo stato è rimasto alla mano 5
  const topics = async () => (await archive.tournaments()).topics.reduce((sum, { decisions }) => sum + decisions, 0)
  const verdicts = (list: Saved[]) => list.reduce((sum, { record }) => sum + (record.verdicts?.length ?? 0), 0)
  assert.equal(await topics(), verdicts(whole.saved.slice(0, 5)), 'si rigiocherà: intanto non conta')
  const seat = sit(archive.suspended()!, 'dopo')
  await play(seat, 1)
  await archive.addHand(seat.saved[0].record)
  await archive.update({ type: 'tournament', saved: seat.saved[0].tournament })
  assert.equal(seat.saved[0].record.tournament!.hand, 6)
  assert.equal(await topics(), verdicts([...whole.saved.slice(0, 5), ...seat.saved]))
  const { total, hands } = archive.hands()
  assert.deepEqual([total, hands[0].id, hands.some(({ id }) => id === lost.id)], [6, seat.saved[0].record.id, false])
})

test('un torneo rovinato non si riprende, si dice, e non fa perdere il resto', async () => {
  const good = fresh('buono')
  const bad: unknown[] = [
    'x', null, {}, { ...good, id: '' }, { ...good, profileSeed: 7 }, { ...good, lastBig: 'Zoe' }, { ...good, handNumber: -1 }, { ...good, seen: [] },
    { ...good, players: good.players.slice(1) }, { ...good, players: good.players.map((p) => ({ ...p, stack: 1 })) },
    { ...good, players: good.players.map((p, i) => ({ ...p, stack: i ? p.stack : 0 })) },
    // Uno è uscito, ma non si sa dove è arrivato.
    { ...good, players: good.players.map((p, i) => ({ ...p, stack: i === 1 ? 0 : i === 2 ? 20_000 : p.stack })) },
  ]
  const lessons = { basi: { step: 3, best: 9, passedAt: '2026-12-24T12:00:00.000Z' } }
  for (const tournament of bad) {
    assert.equal(parseTournament(tournament), null, JSON.stringify(tournament))
    const disk = memoryDisk({ 'progressi.json': JSON.stringify({ lessons, review: {}, settings: { seats: 9, speed: 'veloce' }, tournament }) })
    const archive = await openArchive(disk, known)
    const { progress, tournament: shown, notices } = archive.progress()
    assert.deepEqual([progress.lessons, progress.settings.seats, shown, notices.length], [lessons, 9, null, 1])
    if (tournament !== null) await assert.rejects(archive.update({ type: 'tournament', saved: tournament }), Invalid)
    await archive.update({ type: 'settings', settings: { seats: 2 } })
    assert.equal((await openArchive(disk, known)).progress().notices.length, 0, 'si dice una volta sola')
  }
})

test('di una mano di torneo su disco resta solo quello che serve', async () => {
  await played
  for (const { record } of whole.saved) {
    assert.ok(record.players.every((player) => Object.keys(player).join() === 'id,stack'))
    assert.equal(record.players.length + record.tournament!.out, 9)
  }
  assert.throws(() => recordTournament(deal(resumeTournament(fresh('x'), 'x')), 'a', 'b', undefined, []), /finita/)
})
