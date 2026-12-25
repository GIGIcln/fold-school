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

const bodies = Object.fromEntries(MATEMATICA.steps.map((s) => [s.id, s.body.map((b) =>
  'p' in b ? b.p : 'list' in b ? b.list.join('\n') : 'steps' in b ? b.steps.join('\n') : 'caption' in b ? b.caption ?? '' : '').join('\n')]))
const texts = [...Object.values(bodies), ...exercises.map((e) => `${e.prompt} ${e.why}`)]

/** I numeri scritti nelle spiegazioni, anche questi calcolati a mano. */
const IN_THE_TEXT: Record<string, string[]> = {
  'mate-combinazioni': ['1.326 modi', 'A-A:** 6 combinazioni', 'AKs: 4,', 'AKo: 12.', '16 combinazioni contro le 6', '5,9%', 'una volta su 221', 'A-A si può formare in 3 modi'],
  'mate-outs': ['13 − 4 = 9 outs', 'stesso seme: 9 outs', '8 outs, i quattro 5 e i quattro 10', '4 outs, i quattro 7', 'fare coppia: 6 outs', 'solo 4 outs'],
  'mate-sporchi': ['open-ended: 8 outs'],
  'mate-probabilita': [
    'ne restano 47', '9 / 47 = 19,1%', '38/47 × 37/46 = 65,0%', '100% − 65,0% = 35,0%',
    '4 outs:** con una carta 8,5% vero e 8% stimato; con due carte 16,5% vero e 16% stimato',
    '8 outs:** con una carta 17,0% vero e 16% stimato; con due carte 31,5% vero e 32% stimato',
    '9 outs:** con una carta 19,1% vero e 18% stimato; con due carte 35,0% vero e 36% stimato',
    '15 outs:** con una carta 31,9% vero e 30% stimato; con due carte 54,1% vero e 60% stimato',
  ],
  'mate-pot-odds': [
    '60 + 30 = 90', '90 + 30 = 120', '30 / 120 = 25%', '3 a 1: rischi 30 per vincerne 90',
    'un terzo del piatto, ti serve il 20%', 'metà piatto, ti serve il 25%', 'due terzi, ti serve il 29%', 'tutto il piatto, ti serve il 33%', 'il doppio del piatto, ti serve il 40%',
    '35,0% delle volte e te ne basta il 25%', 'il 19,1%', '5% di 120, cioè 6 fiches', '30 / 114 = 26%',
  ],
  'mate-equity': ['sono 45', 'il 36,4% delle volte', 'è del 38,0%', 'A-Q ti batte: 8 combinazioni', 'A-10 perde: 8 combinazioni', '8-7 perde: 16 combinazioni', '24 su 32: equity 75%'],
  'mate-ev': ['0,35 × 120 = 42,0', '42,0 − 30 = +12', 'circa 12 fiches', 'ne vinci 90 o ne perdi 30'],
  'mate-implied': ['serve il 25%', 'il 19,6%', '37 × 30 = 1.110', '9 × 90 = 810', '1.110 − 810 = 300', '33,3', 'almeno 34 fiches'],
  'mate-varianza': [
    '27% contro il 25%', 'rende 2,4 fiches', 'attesa è +24.', 'attesa è +240.', 'attesa è +2.400.', 'a 0,8 fiches',
    // Uno su venti sta sotto e uno su venti sopra: 1 e 5 vittorie su 10, 20 e 34 su 100, 248 e 294 su 1.000.
    // Il conto esatto dà gli stessi valori, tranne 247 e 293 nell'ultimo.
    'tra −180 e +300', 'tra −600 e +1.080', 'tra −240 e +5.280',
  ],
  'mate-es-outs': ['quattro Q e quattro 7', 'Q♥ e 7♥', '9 + 8 − 2 = 15'],
  'mate-es-regola': ['31,5%'],
  'mate-es-pot-odds': ['40 / 120 = 33,3%'],
  'mate-es-equity': ['16 combinazioni su 27', '59,3%'],
  'mate-es-implied': ['42 volte perdi 20 fiches e 4 volte ne vinci 60', 'altre 150', 'Ada ne ha 40'],
  'mate-q-regola-turn': ['19,6%'],
  'mate-q-conviene': ['20 / 140 = 14,3%'],
  'mate-q-fortuna': ['l’8,7%'],
}

test('i numeri nelle spiegazioni tornano con i conti fatti a mano', () => {
  for (const [id, wanted] of Object.entries(IN_THE_TEXT)) {
    const exercise = exercises.find((e) => e.id === id)
    const text = bodies[id] ?? `${exercise!.prompt} ${exercise!.why}`
    for (const piece of wanted) assert.ok(text.includes(piece), `${id}: manca "${piece}"`)
  }
  // Mai un punto decimale all'inglese né un numero senza arrotondamento.
  assert.ok(!texts.some((text) => /undefined|NaN|\d\.\d{1,2}(?!\d)|\d\.\d{4}/.test(text)))
})

test('la regola del 2 e del 4 è sempre presentata come una stima', () => {
  const about = texts.filter((text) => /\bregola\b/i.test(text))
  assert.ok(about.length >= 4)
  for (const text of about) assert.match(text, /\bstima/, text)
  assert.ok(!texts.some((text) => /regola[^.\n]*esatt/i.test(text)))
})

test('dove il rake cambierebbe la risposta, la domanda dice di ignorarlo', () => {
  for (const id of ['mate-es-pot-odds', 'mate-es-ev', 'mate-q-meta', 'mate-q-terzo', 'mate-q-ev']) {
    assert.match(exercises.find((e) => e.id === id)!.prompt, /Ignora il rake/, id)
  }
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
