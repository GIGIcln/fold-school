import test from 'node:test'
import assert from 'node:assert/strict'
import { Invalid, openArchive } from '../src/data/archive.ts'
import { shuffledDeck } from '../src/engine/rng.ts'
import { act, createSession, nextHand, record, type HandRecord } from '../src/table/session.ts'
import { memoryDisk } from './disk.ts'

const known = { exercises: new Set(['basi-kicker']), steps: { basi: 7 } }
const wrong = { type: 'answer', exercise: 'basi-kicker', correct: false }

function finishedHand(id: string): HandRecord {
  let session = nextHand(createSession(id, 2))
  while (session.hand!.toAct !== null) session = act(session, { type: 'fold' })
  return record(session, id, '2026-12-23T10:00:00.000Z')
}

test('salva i progressi e li ritrova dopo il riavvio', async () => {
  const disk = memoryDisk()
  const saved = await (await openArchive(disk, known)).update(wrong)
  assert.deepEqual([saved.due, saved.dataDir, saved.notices], [['basi-kicker'], '/prova', []])
  assert.deepEqual((await openArchive(disk, known)).progress(), saved)
})

test('il ripasso di oggi segue l’orologio, non il momento dell’apertura', async () => {
  let day = new Date('2026-12-23T12:00:00')
  const archive = await openArchive(memoryDisk(), known, () => day)
  await archive.update(wrong)
  await archive.update({ ...wrong, correct: true })
  assert.deepEqual(archive.progress().due, [])
  day = new Date('2026-12-24T12:00:00')
  assert.deepEqual(archive.progress().due, ['basi-kicker'])
})

test('rifiuta un aggiornamento non valido senza toccare i dati', async () => {
  const disk = memoryDisk()
  const archive = await openArchive(disk, known)
  for (const bad of [{ type: 'boh' }, null, { ...wrong, exercise: 'mai-visto' }]) await assert.rejects(archive.update(bad), Invalid)
  assert.deepEqual(disk.files, {})
})

test('se la scrittura fallisce si può riprovare e niente va perso', async () => {
  const disk = memoryDisk()
  const archive = await openArchive(disk, known)
  disk.broken = true
  await assert.rejects(archive.update(wrong), (error) => !(error instanceof Invalid))
  await assert.rejects(archive.addHand(finishedHand('mano-1')))
  assert.deepEqual([archive.progress().due, archive.hands().total], [[], 0])
  disk.broken = false
  assert.deepEqual((await archive.update(wrong)).due, ['basi-kicker'])
  assert.equal(await archive.addHand(finishedHand('mano-1')), true)
  assert.equal(archive.hands().total, 1)
})

test('due scelte al tavolo con il disco guasto arrivano entrambe quando torna a scrivere', async () => {
  const disk = memoryDisk()
  const archive = await openArchive(disk, known)
  const queue = [{ type: 'settings', settings: { seats: 9 } }, { type: 'settings', settings: { speed: 'veloce' } }]
  disk.broken = true
  await assert.rejects(archive.update(queue[0]))
  disk.broken = false
  for (const update of queue) await archive.update(update)
  assert.deepEqual((await openArchive(disk, known)).progress().progress.settings, { seats: 9, speed: 'veloce', showProfiles: true, coach: 'guidata' })
})

test('salva una mano una volta sola e la restituisce come la vedo io', async () => {
  const archive = await openArchive(memoryDisk(), known)
  assert.equal(await archive.addHand(finishedHand('mano-1')), true)
  assert.equal(await archive.addHand(finishedHand('mano-1')), true)
  await archive.addHand(finishedHand('mano-2'))
  const { total, hands } = archive.hands()
  assert.equal(total, 2)
  assert.deepEqual(hands.map(({ id }) => id), ['mano-2', 'mano-1'], 'prima le più recenti')
  const { view, net } = hands[0]
  assert.deepEqual([view.seats[0].hole!.length, view.seats[1].hole], [2, null])
  assert.ok(!JSON.stringify(hands).includes('deck'))
  assert.equal(net, view.seats[0].stack - 200)
})

test('la regola del rake si salva con la mano, e una regola senza senso la fa rifiutare', async () => {
  const disk = memoryDisk()
  const archive = await openArchive(disk, known)
  const hand = finishedHand('mano-1')
  await archive.addHand({ ...hand, rake: { percent: 5, cap: 10, extra: 1 } })
  assert.deepEqual(JSON.parse(disk.files['mani.json'])[0].rake, { percent: 5, cap: 10 })
  await archive.addHand({ ...hand, id: 'senza', rake: undefined })
  assert.ok(!('rake' in JSON.parse(disk.files['mani.json'])[1]))
  for (const rake of [{ percent: 500, cap: 10 }, {}, null, 'x']) assert.equal(await archive.addHand({ ...hand, id: 'no', rake }), false)
})

test('i profili si salvano con la mano solo se ci sono, e una lista senza senso la fa rifiutare', async () => {
  const disk = memoryDisk()
  const archive = await openArchive(disk, known)
  const hand = finishedHand('mano-1')
  assert.ok(!('profiles' in hand))
  await archive.addHand(hand)
  await archive.addHand({ ...hand, id: 'mano-2', profiles: [null, 'roccia'] })
  const stored = JSON.parse(disk.files['mani.json'])
  assert.ok(!('profiles' in stored[0]))
  assert.deepEqual(stored[1].profiles, [null, 'roccia'])
  assert.deepEqual(archive.hands().hands[0].view, archive.hands().hands[1].view, 'la mano si rigioca uguale')
  for (const profiles of [[null], [null, 'mago'], [null, 'toString'], 'roccia', null, {}]) assert.equal(await archive.addHand({ ...hand, id: 'no', profiles }), false)
})

test('i giudizi si salvano con la mano, tornano in Revisione, e quelli senza senso la fanno rifiutare', async () => {
  const disk = memoryDisk()
  const archive = await openArchive(disk, known)
  const hand = finishedHand('mano-1')
  const verdicts = [{ action: 0, topic: 'preflop-apertura', grade: 'errore', cost: null, best: ['raise'] }]
  assert.equal(await archive.addHand({ ...hand, verdicts }), true)
  assert.equal(await archive.addHand({ ...hand, id: 'vecchia' }), true)
  assert.deepEqual(archive.hands().hands.map((h) => h.verdicts), [[], verdicts])
  assert.ok(!('verdicts' in JSON.parse(disk.files['mani.json'])[1]))
  for (const bad of [[{ ...verdicts[0], action: 99 }], [{ ...verdicts[0], topic: 'boh' }], 'x', null]) assert.equal(await archive.addHand({ ...hand, id: 'no', verdicts: bad }), false)
  // Nel file di un'altra versione può esserci un voto nuovo: la mano si vede, senza giudizi.
  disk.files['mani.json'] = JSON.stringify([{ ...hand, verdicts: [{ ...verdicts[0], grade: 'geniale' }] }])
  assert.deepEqual((await openArchive(disk, known)).hands().hands.map((h) => h.verdicts), [[]])
})

test('mani arrivate insieme non si perdono e non si doppiano', async () => {
  const disk = memoryDisk()
  const archive = await openArchive(disk, known)
  await Promise.all(Array.from({ length: 50 }, (_, i) => archive.addHand(finishedHand(`mano-${i}`))))
  await Promise.all(Array.from({ length: 5 }, () => archive.addHand(finishedHand('mano-0'))))
  assert.equal((await openArchive(disk, known)).hands().total, 50)
})

test('rifiuta una mano che il motore non riesce a rigiocare', async () => {
  const disk = memoryDisk()
  const archive = await openArchive(disk, known)
  const hand = finishedHand('mano-3')
  for (const bad of [{ ...hand, actions: [] }, { ...hand, deck: [1, 2] }, { ...hand, id: 7 }, { ...hand, at: 'ieri' }, { ...hand, players: null }, null]) {
    assert.equal(await archive.addHand(bad), false)
  }
  assert.deepEqual(disk.files, {})
})

test('una mano salvata che il motore non accetta più resta nel file, ma non si mostra', async () => {
  const disk = memoryDisk({ 'mani.json': JSON.stringify([{ ...finishedHand('vecchia'), actions: [] }, finishedHand('buona')]) })
  const archive = await openArchive(disk, known)
  const { total, hands } = archive.hands()
  assert.deepEqual([total, hands.map(({ id }) => id)], [2, ['buona']])
  assert.equal(JSON.parse(archive.exportText()).hands.length, 2)
})

test('esporta progressi e mani in un testo solo', async () => {
  const disk = memoryDisk()
  const archive = await openArchive(disk, known)
  await archive.update(wrong)
  await archive.addHand(finishedHand('mano-1'))
  assert.deepEqual(JSON.parse(archive.exportText()), {
    progress: JSON.parse(disk.files['progressi.json']), hands: JSON.parse(disk.files['mani.json']),
  })
})

test('un esercizio che non esiste più non torna nel ripasso, ma resta nel file e nell’esportazione', async () => {
  const disk = memoryDisk()
  await (await openArchive(disk, known)).update(wrong)
  const stored = JSON.parse(disk.files['progressi.json'])
  disk.files['progressi.json'] = JSON.stringify({ ...stored, review: { sparito: [], 'basi-kicker': [] } })
  const archive = await openArchive(disk, known)
  const { due, progress } = await archive.update({ type: 'settings', settings: { seats: 2, speed: 'veloce' } })
  assert.deepEqual([due, Object.keys(progress.review)], [['basi-kicker'], ['basi-kicker']])
  assert.ok('sparito' in JSON.parse(disk.files['progressi.json']).review)
  assert.ok('sparito' in JSON.parse(archive.exportText()).progress.review)
})

test('con un’impostazione non valida le lezioni restano, senza avvisi, e quella scelta riparte dal predefinito', async () => {
  const lessons = { basi: { step: 3, best: 9, passedAt: '2026-12-24T12:00:00.000Z' } }
  const disk = memoryDisk({ 'progressi.json': JSON.stringify({ lessons, review: {}, settings: { seats: 9, speed: 'veloce', showProfiles: 'boh' } }) })
  const { progress, notices } = (await openArchive(disk, known)).progress()
  assert.deepEqual([progress.lessons, notices], [lessons, []])
  assert.deepEqual([progress.settings.seats, progress.settings.showProfiles], [9, true])
})

test('avvisa se un file era illeggibile', async () => {
  const { notices } = (await openArchive(memoryDisk({ 'progressi.json': 'rotto' }), known)).progress()
  assert.equal(notices.length, 1)
  assert.match(notices[0], /progressi\.json\.illeggibile-\d+/)
})

test('se un file non si legge, quello rovinato si mette da parte solo al tentativo riuscito, con l’avviso', async () => {
  const disk = memoryDisk({ 'progressi.json': 'rotto' })
  const read = disk.read
  disk.read = async (file) => { if (file === 'mani.json') throw new Error('disco'); return read(file) }
  await assert.rejects(openArchive(disk, known), /disco/)
  disk.read = read
  assert.equal((await openArchive(disk, known)).progress().notices.length, 1)
})

test('una mano di torneo si salva e si rilegge con ante, small blind assente e torneo', async () => {
  const config = {
    players: [{ id: 'Tu', stack: 800 }, { id: 'Ada', stack: 900 }, { id: 'Bruno', stack: 700 }],
    button: 0, smallBlind: 50, bigBlind: 100, ante: 100, deadSmall: true as const, deck: shuffledDeck('torneo'),
  }
  const hand: HandRecord = {
    id: 't1-4', at: '2027-01-02T10:00:00.000Z', ...config, tournament: { id: 't1', hand: 4, level: 1, out: 6 },
    actions: [{ type: 'fold' }, { type: 'raise', to: 250 }, { type: 'fold' }],
  }
  const disk = memoryDisk()
  const archive = await openArchive(disk, known)
  assert.equal(await archive.addHand(hand), true)
  assert.deepEqual(JSON.parse(disk.files['mani.json']), [hand])
  // Parla Bruno, poi io rilancio e Ada, che è il big blind, lascia buio e ante.
  assert.deepEqual(archive.hands().hands.map(({ net, view }) => [net, view.seats[1].ante]), [[200, 100]])

  for (const bad of [{ ante: -1 }, { ante: '100' }, { deadSmall: false }, { tournament: {} }, { tournament: null }, { tournament: { ...hand.tournament, hand: 0 } }, { tournament: { ...hand.tournament, out: 9 } }]) {
    assert.equal(await archive.addHand({ ...hand, id: 'altra', ...bad }), false, JSON.stringify(bad))
  }
  // Se manca lo small blind qualcuno è uscito: al tavolo non si può essere ancora in nove.
  const nine = { ...hand, id: 'nove', tournament: undefined, players: Array.from({ length: 9 }, (_, p) => ({ id: `P${p}`, stack: 800 })), actions: new Array(8).fill({ type: 'fold' }) }
  assert.equal(await archive.addHand({ ...nine, deadSmall: undefined }), true)
  assert.equal(await archive.addHand({ ...nine, id: 'nove senza small' }), false)
})
