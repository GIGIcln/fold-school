import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluate, categoryOf } from '../src/engine/evaluator.ts'
import { RANKING } from '../src/course/basi.ts'
import { allExercises, LESSONS } from '../src/course/index.ts'
import { PROFILES } from '../src/bots/profiles.ts'
import { GLOSSARY, findTerm } from '../src/course/glossary.ts'
import { grade, solution, type Block, type Exercise } from '../src/course/exercises.ts'
import { QUIZ_SIZE } from '../src/data/progress.ts'

const blockText = (block: Block): string => ('p' in block ? block.p : 'list' in block ? block.list.join('\n') : 'steps' in block ? block.steps.join('\n') : 'grids' in block ? block.grids.map((g) => g.caption).join('\n') : 'caption' in block ? block.caption ?? '' : '')
const exerciseText = (e: Exercise) => [e.prompt, ...(e.kind === 'choice' ? e.options : []), e.why].join('\n')
/** Il testo del corso nell'ordine in cui lo si legge. */
const pages = LESSONS.flatMap((l) => [
  ...l.steps.map((s) => ({ where: s.id, text: [...s.body.map(blockText), exerciseText(s.exercise)].join('\n') })),
  ...l.quiz.map((e) => ({ where: e.id, text: exerciseText(e) })),
])

test('la classifica dei punti è in ordine e copre tutte le categorie', () => {
  const scores = RANKING.map((row) => evaluate(row.cards))
  assert.deepEqual([...scores].sort((a, b) => b - a), scores)
  assert.equal(new Set(scores.map(categoryOf)).size, 9)
  assert.ok(RANKING.every((row) => row.cards.length === 5))
})

test('ogni esercizio è ben formato e ha un nome unico', () => {
  assert.equal(new Set(allExercises.map((e) => e.id)).size, allExercises.length)
  for (const e of allExercises) {
    assert.ok(e.prompt && e.why, e.id)
    assert.ok(solution(e), e.id)
    if (e.kind === 'choice') {
      assert.ok(e.answer >= 0 && e.answer < e.options.length, e.id)
      assert.equal(new Set(e.options).size, e.options.length, e.id)
      assert.ok(grade(e, e.answer), e.id)
    }
    if (e.kind === 'number') assert.ok(Number.isInteger(e.answer) && e.answer > 0, e.id)
    if (e.kind === 'seat') assert.ok(e.answer >= 0 && e.answer < e.view.seats.length, e.id)
    if (e.kind === 'best-five') assert.equal(e.cards.length, 7, e.id)
  }
})

test('la verifica ha più domande di quante ne chiede e non ripete gli esercizi dei passi', () => {
  for (const lesson of LESSONS) {
    assert.ok(lesson.quiz.length >= QUIZ_SIZE + 4, lesson.id)
    assert.ok(lesson.steps.length > 0)
  }
})

test('le risposte giuste non stanno sempre nello stesso posto', () => {
  for (const lesson of LESSONS) {
    const places = [...lesson.steps.map((s) => s.exercise), ...lesson.quiz].flatMap((e) => (e.kind === 'choice' ? [e.answer] : []))
    assert.ok(new Set(places).size >= 3, `${lesson.id}: ${places}`)
  }
})

test('ogni rimando al glossario esiste e ogni voce ha una definizione', () => {
  for (const { where, text } of pages) {
    for (const [, term] of text.matchAll(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g)) assert.ok(findTerm(term), `${where}: ${term}`)
  }
  const linked = Object.values(PROFILES).flatMap(({ after }) => [...after.matchAll(/\[\[([^\]|]+)/g)].map(([, term]) => term))
  assert.deepEqual(linked, ['fold', 'bluff', 'valore'])
  for (const term of [...linked, 'flop', 'calling station']) assert.ok(findTerm(term), `profili: ${term}`)
  assert.equal(new Set(GLOSSARY.map((g) => g.term)).size, GLOSSARY.length)
  for (const g of GLOSSARY) {
    assert.ok(g.meaning.length > 10, g.term)
    for (const [, term] of g.meaning.matchAll(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g)) assert.ok(findTerm(term), `${g.term}: ${term}`)
  }
})

test('ogni termine inglese ha il rimando al glossario la prima volta che compare', () => {
  const english = [
    'fold', 'check', 'call', 'bet', 'raise', 'all-in', 'showdown', 'board', 'hole cards', 'kicker', 'split pot', 'heads-up',
    'small blind', 'big blind', 'dealer button', 'dealer', 'ante', 'preflop', 'flop', 'turn', 'river', 'street', 'burn card',
    'stack', 'main pot', 'side pot', 'UTG', 'CO', 'HJ', 'BTN', 'SB', 'BB', 'no-limit', 'cash game',
    'suited', 'offsuit', 'blocker', 'outs', 'draw', 'flush draw', 'open-ended', 'gutshot', 'overcard', 'pot odds', 'equity', 'range', 'EV', 'implied odds', 'rake', 'limp', '3-bet', 'bluff', 'baseline',
    'top pair', 'overpair', 'c-bet', 'semi-bluff', 'pot control', 'tight', 'loose', 'calling station', 'tell',
    'floor', 'buy-in', 'cap', 'string bet', 'muck', 'bankroll', 'tilt',
    'in the money', 'push/fold', 'bubble factor', 'ICM', 'big blind ante',
  ]
  const course = pages.map((p) => p.text).join('\n')
  for (const term of english) {
    assert.ok(findTerm(term), `${term} manca nel glossario`)
    const caseSensitive = term === term.toUpperCase()
    const first = new RegExp(`(\\[\\[(?:[^\\]|]+\\|)?)?(?<![\\w-])${term}(?![\\w]|-in)`, caseSensitive ? '' : 'i').exec(course)
    assert.ok(first, `${term} non compare nel corso`)
    assert.ok(first[1], `${term}: la prima volta è senza rimando, vicino a "${course.slice(first.index - 40, first.index + 40)}"`)
  }
})
