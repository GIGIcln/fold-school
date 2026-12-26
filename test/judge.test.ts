import test from 'node:test'
import assert from 'node:assert/strict'
import type { ProfileId } from '../src/bots/profiles.ts'
import { advise, type Advice } from '../src/coach/advise.ts'
import { contrast, isVerdicts, judge, type Verdict } from '../src/coach/judge.ts'
import { byTable, verdictText } from '../src/coach/text.ts'
import { applyAction, type Action } from '../src/engine/hand.ts'
import { viewFor } from '../src/engine/view.ts'
import { play, setup } from './helpers.ts'

const advice = (more: Partial<Advice>, callEv: number | null = null): Advice => ({
  best: ['fold'], okay: [], to: null, reach: 200, basis: 'calcolo', assumptions: [], why: [], calc: [], topic: 'prezzo', ...more,
  numbers: { equity: 0.3, error: 0, required: 0.3, callEv, pot: 10, call: 5, rake: 0, outs: null },
})
const grade = (a: Advice, played: Action) => { const { grade: g, cost } = judge(a, played, 0); return [g, cost] }

test('il voto segue il consiglio, e il costo è l’EV perso', () => {
  assert.deepEqual(grade(advice({ best: ['call'] }, 4.5), { type: 'call' }), ['buona', 0])
  assert.deepEqual(grade(advice({ best: ['call'] }, 4.5), { type: 'fold' }), ['errore', 4.5])
  assert.deepEqual(grade(advice({ best: ['fold'] }, -3), { type: 'call' }), ['errore', 3])
  assert.deepEqual(grade(advice({ best: ['raise'], to: 12 }, 6), { type: 'fold' }), ['errore', 6], 'almeno quanto rendeva il call')
})

test('al limite nessuna delle due mosse è un errore, e una mossa tollerata neanche', () => {
  const near = advice({ best: ['call', 'fold'] }, 0.2)
  for (const type of ['call', 'fold'] as const) assert.deepEqual(grade(near, { type }), ['al limite', 0])
  assert.deepEqual(grade(advice({ best: ['call'], okay: ['raise'] }, 2), { type: 'raise', to: 20 }), ['al limite', 0])
})

test('dove l’EV non c’è, o dice il contrario della regola, il costo non si inventa', () => {
  assert.deepEqual(grade(advice({ best: ['fold'] }, 1), { type: 'call' }), ['errore', null])
  assert.deepEqual(grade(advice({ best: ['fold'] }, -3), { type: 'raise', to: 20 }), ['errore', null])
  assert.deepEqual(grade(advice({ best: ['check'], basis: 'regola' }), { type: 'bet', to: 5 }), ['errore', null])
})

test('la mossa giusta con un importo molto diverso è al limite', () => {
  const raise = advice({ best: ['raise'], to: 6, basis: 'regola' })
  assert.deepEqual([4, 6, 8, 12].map((to) => judge(raise, { type: 'raise', to }, 0).grade), Array(4).fill('buona'))
  assert.deepEqual([2, 13, 24].map((to) => judge(raise, { type: 'raise', to }, 0).grade), Array(3).fill('al limite'))
})

test('le fiches che nessuno può chiamare tornano indietro e non contano nel voto', () => {
  const vote = (script: string, hole: string, other: number, to: number, board = '') => {
    const view = viewFor(play(setup({ stacks: [200, other], blinds: [1, 2], holes: [hole], board }), script), 0)
    const { grade: g, tooBig } = judge(advise(view, [null, null]), { type: view.legal!.raise!.type, to }, 0)
    return [g, tooBig]
  }
  const flop = (to: number) => vote('r6 c k', '8s 8d', 16, to, 'Kh 8h 3c')
  assert.deepEqual(flop(194), flop(10))
  assert.deepEqual(flop(194), ['buona', undefined])
  assert.deepEqual(vote('', 'As Ad', 16, 200), vote('', 'As Ad', 16, 16))
  assert.deepEqual(vote('', 'As Ad', 200, 200), ['errore', true])
  // Anche l'importo normale si conta fin dove arriva l'avversario.
  assert.deepEqual(judge(advice({ best: ['raise'], to: 60, reach: 20 }), { type: 'raise', to: 200 }, 0).grade, 'buona')
})

test('oltre quattro volte l’importo normale è un errore, anche se la mossa era giusta o tollerata', () => {
  const big = judge(advice({ best: ['raise'], to: 6, basis: 'regola' }), { type: 'raise', to: 25 }, 0)
  assert.deepEqual([big.grade, big.cost, big.tooBig], ['errore', null, true])
  assert.match(verdictText(big), /oltre 4 volte quello normale/)
  assert.ok(isVerdicts([big], 1) && !isVerdicts([{ ...big, tooBig: 'sì' }], 1))
  const at = (script: string, hole: string, to: number, board = '', button = 4, stack = 200) => {
    const state = play(setup({ stacks: [stack, 200, 200, 200, 200, 200], button, blinds: [1, 2], holes: [hole], board }), script)
    const a = advise(viewFor(state, 0), Array(6).fill(null))
    return judge(a, { type: viewFor(state, 0).legal!.raise!.type, to }, 0)
  }
  // 7-2 dal big blind dopo due limp: il raise è tollerato, l'all-in no.
  assert.deepEqual([at('c c f f c', '7s 2d', 10).grade, at('c c f f c', '7s 2d', 200).grade], ['al limite', 'errore'])
  assert.match(verdictText(at('c c f f c', '7s 2d', 200)), /avrebbe scelto check/)
  assert.equal(at('', 'As Jd', 200, '', 3).grade, 'errore', 'apertura da cento big blind')
  assert.equal(at('', 'As Jd', 9, '', 3, 9).grade, 'buona', 'con poche fiches l’all-in è l’importo normale')
})

test('un bluff puro contro una calling station visibile è un errore; con un draw, un punto o un altro profilo no', () => {
  const bluff = (hole: string, board: string, script: string, profile: ProfileId | null) => {
    const view = viewFor(play(setup({ stacks: [200, 200], blinds: [1, 2], holes: [hole], board }), script), 0)
    const a = advise(view, [null, profile])
    const v = judge(a, { type: 'bet', to: Math.round(view.pot / 2) }, 0)
    return { grade: v.grade, cost: v.cost, text: verdictText(v), why: a.why[0] }
  }
  const streets = [['Kh 9d 3c', 'r6 c k'], ['Kh 9d 3c 4s', 'r6 c k k k'], ['Kh 9d 3c 4s 2h', 'r6 c k k k k k']]
  for (const [board, script] of streets) {
    const station = bluff('Qs 7h', board, script, 'station')
    assert.deepEqual([station.grade, station.cost], ['errore', null], board)
    assert.match(station.text, /meglio check.*non si può calcolare/)
    assert.match(station.why, /calling station folda poco/)
    // A profili nascosti il voto e le parole sono quelli di uno sconosciuto.
    const hidden = bluff('Qs 7h', board, script, null)
    assert.equal(hidden.grade, 'al limite')
    assert.doesNotMatch(hidden.why, /station/)
    for (const profile of ['roccia', 'solido', 'maniaco'] as const) assert.equal(bluff('Qs 7h', board, script, profile).grade, 'al limite', profile)
  }
  assert.equal(bluff('Qs Jh', 'Kh 9d 3c', 'r6 c k', 'station').grade, 'al limite', 'gutshot')
  assert.equal(bluff('7h 6h', 'Kh 8h 3c', 'r6 c k', 'station').grade, 'al limite', 'flush draw')
  assert.equal(bluff('5s 3h', 'Kh 9d 3c', 'r6 c k', 'station').grade, 'al limite', 'coppia bassa')
})

/** In due al river: io chiamo una puntata, poi si vede come va. */
function showdown(mine: string, theirs: string, action: Action, bet = 60) {
  const state = play(setup({ stacks: [200, 200], blinds: [1, 2], holes: [mine, theirs], board: 'Kh 8d 3c 5s 2h' }), `r20 c k k k k b${bet}`)
  const verdict = judge(advise(viewFor(state, 0), [null, null]), action, 6)
  return { verdict, view: viewFor(applyAction(state, action), 0) }
}

test('una mano vinta con un call sbagliato resta un errore, e lo dice', () => {
  const lucky = showdown('Qs 5d', 'Jh Th', { type: 'call' })
  const unlucky = showdown('Qs 5d', 'Ks Ad', { type: 'call' })
  assert.deepEqual(lucky.verdict, unlucky.verdict, 'il voto non sa come è finita')
  assert.equal(lucky.verdict.grade, 'errore')
  assert.ok(lucky.verdict.cost! > 0)
  assert.match(contrast([lucky.verdict], lucky.view)!, /Hai vinto.*errore/)
  assert.equal(contrast([unlucky.verdict], unlucky.view), null)
})

test('una mano persa giocata bene è sfortuna, e lo dice', () => {
  const beaten = showdown('Ks 9d', '8s 8c', { type: 'call' }, 20)
  assert.equal(beaten.verdict.grade, 'buona')
  assert.equal(contrast([beaten.verdict], beaten.view), 'Decisione buona, risultato sfortunato.')
  const won = showdown('Ks 9d', 'Jc Jd', { type: 'call' }, 20)
  assert.equal(contrast([won.verdict], won.view), null)
  assert.equal(contrast([], beaten.view), null)
  const folded = showdown('Ks 9d', '8s 8c', { type: 'fold' }, 20)
  assert.equal(contrast([beaten.verdict], folded.view), null, 'chi folda non sa come sarebbe andata')
})

test('riconosce i giudizi validi di una mano di dieci mosse', () => {
  const ok: Verdict = { action: 3, topic: 'prezzo', grade: 'errore', cost: 2.5, best: ['fold'] }
  assert.ok(isVerdicts([], 10) && isVerdicts([ok, { ...ok, action: 9, cost: null }], 10))
  for (const bad of [{ action: 10 }, { action: -1 }, { action: 1.5 }, { topic: 'boh' }, { topic: 'toString' }, { grade: 'ottima' }, { cost: -1 }, { cost: '2' }, { cost: undefined }, { best: [] }, { best: ['rubare'] }, { best: 'fold' }]) {
    assert.ok(!isVerdicts([{ ...ok, ...bad }], 10), JSON.stringify(bad))
  }
  for (const value of [null, {}, 'x', [null], [3]]) assert.ok(!isVerdicts(value, 10))
})

test('l’equity non si mostra solo quando sceglie la tabella di apertura', () => {
  const table = (script: string, button: number, hole = '2s Jd') =>
    byTable(advise(viewFor(play(setup({ stacks: [200, 200, 200, 200], button, blinds: [1, 2], holes: [hole] }), script), 0), [null, null, null, null]).numbers)
  assert.deepEqual([table('', 1), table('c', 0, 'Ks Qs')], [true, true], 'nessuno ha rilanciato')
  assert.equal(table('r6', 0), false, 'contro un raise')
  assert.equal(table('c f f', 2), false, 'dal big blind, dopo un limp')
})
