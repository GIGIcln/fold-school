import test from 'node:test'
import assert from 'node:assert/strict'
import { assignProfiles, playBotTurn } from '../src/bots/profiles.ts'
import { createRng } from '../src/engine/rng.ts'
import { act, BUY_IN, createSession, HERO, nextHand, RAKE, rebuy, record, replay, type Session } from '../src/table/session.ts'

const total = (session: Session) => session.players.reduce((sum, p) => sum + p.stack, 0)

/** Gioca la mano con i bot a tutti i posti; al mio siede un solido. */
function playOut(session: Session, seed: string): Session {
  const rng = createRng(seed)
  while (session.hand!.toAct !== null) {
    const before = session.hand!
    const after = playBotTurn(before, session.profiles[before.toAct!] ?? 'solido', rng)
    const event = after.log.slice(before.log.length).find((e) => e.type === 'action')!
    const action = event.action === 'bet' || event.action === 'raise' ? { type: event.action, to: event.to } : { type: event.action }
    session = act(session, action as Parameters<typeof act>[1])
  }
  return session
}

test('la sessione parte con 200 fiches a testa, nomi diversi e bui 1/2', () => {
  for (const seats of [2, 6, 9]) {
    const session = nextHand(createSession('a', seats))
    assert.equal(session.players.length, seats)
    assert.equal(session.players[HERO].id, 'Tu')
    assert.equal(new Set(session.players.map((p) => p.id)).size, seats)
    assert.ok(session.players.every((p) => p.stack === BUY_IN))
    assert.deepEqual([session.hand!.config.smallBlind, session.hand!.config.bigBlind], [1, 2])
  }
  for (const seats of [1, 10, 2.5]) assert.throws(() => createSession('a', seats))
})

test('ogni bot tiene lo stesso profilo per tutta la sessione, e in un’altra può cambiare', () => {
  const session = createSession('profili', 6)
  assert.deepEqual(session.profiles, assignProfiles('profili', 6))
  assert.deepEqual(playOut(nextHand(session), 'p').profiles, session.profiles)
  const ada = new Set(Array.from({ length: 20 }, (_, i) => createSession(`p${i}`, 6).profiles[1]))
  assert.equal(ada.size, 4, 'lo stesso nome non vuol dire lo stesso profilo')
})

test('il bottone avanza di un posto a ogni mano', () => {
  let session = createSession('bottone', 6)
  const buttons: number[] = []
  for (let i = 0; i < 8; i++) {
    session = playOut(nextHand(session), `b${i}`)
    buttons.push(session.hand!.config.button)
    if (session.players[HERO].stack === 0) session = rebuy(session)
  }
  buttons.slice(1).forEach((button, i) => assert.equal(button, (buttons[i] + 1) % 6))
})

test('le fiches cambiano solo con le ricompre e con il rake', () => {
  let raked = 0
  for (const seats of [2, 6, 9]) {
    let session = createSession(`fiches${seats}`, seats)
    let expected = seats * BUY_IN
    for (let i = 0; i < 70; i++) {
      const broke = session.players.filter((p, seat) => seat !== HERO && p.stack === 0).length
      session = nextHand(session)
      expected += broke * BUY_IN
      session = playOut(session, `f${i}`)
      const taken = session.hand!.result!.rake.reduce((sum, amount) => sum + amount, 0)
      assert.ok(taken <= RAKE.cap && (taken === 0 || session.hand!.board.length > 0))
      if (taken > 0) raked++
      expected -= taken
      assert.equal(total(session), expected)
      if (session.players[HERO].stack === 0) {
        session = rebuy(session)
        expected += BUY_IN
      }
    }
  }
  assert.ok(raked > 10, `rake preso solo ${raked} volte`)
})

test('conta il rake dei soli piatti che vinco', () => {
  let session = createSession('miei', 6)
  let mine = 0
  let others = 0
  for (let i = 0; i < 120; i++) {
    session = playOut(nextHand(session), `m${i}`)
    const { pots, rake } = session.hand!.result!
    pots.forEach((pot, p) => { if (pot.winners[0].seat === HERO) mine += rake[p]; else others += rake[p] })
    assert.equal(session.rakePaid, mine)
    if (session.players[HERO].stack === 0) session = rebuy(session)
  }
  assert.ok(mine > 0 && others > 0)
})

test('se finisco le fiches la mano dopo parte solo se ricompro', () => {
  let session = nextHand(createSession('rotto', 2))
  assert.throws(() => rebuy(session), /ricomprare/)
  session = { ...session, players: [{ id: 'Tu', stack: 0 }, { id: 'Ada', stack: 400 }], hand: null }
  assert.throws(() => nextHand(session), /ricompra/i)
  const again = rebuy(session)
  assert.equal(again.players[HERO].stack, BUY_IN)
  assert.equal(again.buyIns, 2)
  assert.equal(nextHand(again).hand!.seats.length, 2)
})

test('non si passa alla mano dopo se questa non è finita', () => {
  const session = nextHand(createSession('corso', 3))
  assert.throws(() => nextHand(session), /finita/)
  assert.throws(() => record(session, 'x', '2026-12-23T10:00:00.000Z'), /finita/)
})

test('una mano registrata si rigioca identica, anche dopo il passaggio in JSON', () => {
  for (const seats of [2, 6, 9]) {
    let session = createSession(`replay${seats}`, seats)
    for (let i = 0; i < 20; i++) {
      session = playOut(nextHand(session), `r${i}`)
      const saved = JSON.parse(JSON.stringify(record(session, `m${i}`, '2026-12-23T10:00:00.000Z')))
      assert.deepEqual(replay(saved), session.hand)
      if (session.players[HERO].stack === 0) session = rebuy(session)
    }
  }
})

test('rifiuta una registrazione alterata o incompleta', () => {
  const session = playOut(nextHand(createSession('falso', 3)), 'x')
  const good = record(session, 'm', '2026-12-23T10:00:00.000Z')
  assert.throws(() => replay({ ...good, actions: good.actions.slice(0, -1) }))
  assert.throws(() => replay({ ...good, actions: [...good.actions, { type: 'check' }] }))
  assert.throws(() => replay({ ...good, deck: good.deck.slice(1) }))
})
