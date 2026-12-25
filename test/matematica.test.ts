import test from 'node:test'
import assert from 'node:assert/strict'
import { MATEMATICA } from '../src/course/matematica.ts'
import { grade, solution, type Exercise } from '../src/course/exercises.ts'

const exercises: Exercise[] = [...MATEMATICA.steps.map((s) => s.exercise), ...MATEMATICA.quiz]

/** Risposte calcolate a mano, senza le funzioni che usa la lezione. */
const BY_HAND: Record<string, string> = {
  'mate-es-combinazioni': '3 combinazioni', // 4 assi meno il mio: 3 coppie possibili
  'mate-es-outs': '15 outs', // 9 cuori + 8 per la scala − Q♥ e 7♥ contate due volte
  'mate-es-sporchi': '8 carte', // 9 cuori meno il 3♥
  'mate-es-regola': '32%', // 8 × 4
  'mate-es-pot-odds': '33%', // 40 / 120
  'mate-es-equity': '59%', // 16 / 27
  'mate-es-ev': '30 fiches', // 0,4 × 200 − 50
  'mate-es-implied': 'No: anche vincendo tutte le sue fiches non basta', // servono 20 × 42 / 4 − 60 = 150, ne ha 40
  'mate-es-varianza': 'La decisione era buona, il risultato no',
  'mate-q-coppia': '6 combinazioni',
  'mate-q-ak': '16 combinazioni',
  'mate-q-set-board': '3 combinazioni',
  'mate-q-gutshot': '4 outs',
  'mate-q-colore': '9 outs',
  'mate-q-colore-gutshot': '12 outs', // 9 + 4 − 1
  'mate-q-tris': '2 outs',
  'mate-q-ordine-outs': 'Flush draw, Open-ended, Due overcard, Gutshot', // 9, 8, 6, 4
  'mate-q-regola-turn': '18%', // 9 × 2
  'mate-q-per-quattro': 'Solo se vedrai turn e river senza dover pagare ancora',
  'mate-q-regola-alta': 'È troppo alta: la probabilità vera è circa il 54%', // 1 − (32/47)(31/46) = 54,1%
  'mate-q-meta': '25%', // 40 / 160
  'mate-q-terzo': '20%', // 30 / 150
  'mate-q-caro': 'No: serve il 33% e chiudi circa il 20% delle volte',
  'mate-q-conviene': 'Sì: serve il 14% e chiudi circa il 20% delle volte', // 20 / 140; 9 / 46
  'mate-q-ev': '20 fiches', // 0,5 × 80 − 20
  'mate-q-ev-fold': '0: quelle fiches non sono più tue',
  'mate-q-implied': 'Una gutshot, e Ada ha ancora molte fiches',
  'mate-q-fortuna': 'Una decisione sbagliata, andata bene',
}

test('ogni risposta torna con il conto fatto a mano', () => {
  assert.deepEqual(Object.fromEntries(exercises.map((e) => [e.id, solution(e)])), BY_HAND)
})

test('chi arrotonda diversamente non sbaglia, chi sbaglia conto sì', () => {
  const byId = (id: string) => exercises.find((e) => e.id === id)!
  assert.deepEqual([32, 33, 34, 35, 40].map((n) => grade(byId('mate-es-pot-odds'), n)), [true, true, true, false, false])
  assert.deepEqual([15, 17].map((n) => grade(byId('mate-es-outs'), n)), [true, false])
  for (const e of exercises) {
    if (e.kind === 'number' && e.tolerance) assert.match(e.prompt, /Arrotonda/, e.id)
  }
})

test('la regola del 2 e del 4 è sempre presentata come una stima', () => {
  const texts = [
    ...MATEMATICA.steps.map((s) => s.body.map((b) => ('p' in b ? b.p : 'list' in b ? b.list.join(' ') : 'steps' in b ? b.steps.join(' ') : '')).join(' ')),
    ...exercises.map((e) => `${e.prompt} ${e.why}`),
  ]
  const about = texts.filter((text) => /\bregola\b/i.test(text))
  assert.ok(about.length >= 4)
  for (const text of about) assert.match(text, /stima|circa|esatt/, text)
  assert.ok(!texts.some((text) => /undefined|NaN|\d\.\d{1,2}(?!\d)|\d\.\d{4}/.test(text)))
})

test('la simulazione mostrata nella lezione è tipica: le perdite tornano con il conto esatto', () => {
  const lines = MATEMATICA.steps.at(-1)!.body.flatMap((b) => ('list' in b ? b.list : [])).filter((line) => line.startsWith('**Dopo'))
  assert.equal(lines.length, 3)
  for (const line of lines) {
    const [, times, losing] = /Dopo ([\d.]+) volte.*In perdita: (\d+)%/.exec(line)!
    const n = Number(times.replace('.', ''))
    let share = 0
    let chance = 0.73 ** n // probabilità di zero vittorie, poi una in più ogni giro
    for (let wins = 0; wins * 90 < (n - wins) * 30; wins++) {
      share += chance
      chance *= ((n - wins) / (wins + 1)) * (0.27 / 0.73)
    }
    // Con 1.000 giocatori lo scarto normale della simulazione arriva a 1,6 punti.
    assert.ok(Math.abs(share * 100 - Number(losing)) <= 1.6, `${line} esatto ${share}`)
  }
})
