import test from 'node:test'
import assert from 'node:assert/strict'
import { splitText } from '../src/web/markup.ts'

test('la punteggiatura resta attaccata al termine del glossario', () => {
  assert.deepEqual(splitText('Metti il [[big blind]], poi l’[[ante]].'), [
    { text: 'Metti il ' }, { before: '', term: 'big blind', shown: 'big blind', after: ',' },
    { text: ' poi ' }, { before: 'l’', term: 'ante', shown: 'ante', after: '.' },
  ])
})

test('un termine può mostrare un’altra parola, anche dentro un’evidenza', () => {
  assert.deepEqual(splitText('([[dealer button|bottone]]) e **molto [[tilt]]** fine'), [
    { before: '(', term: 'dealer button', shown: 'bottone', after: ')' }, { text: ' e ' }, { strong: 'molto [[tilt]]' }, { text: ' fine' },
  ])
  assert.deepEqual(splitText('**[[UTG]]**: primo'), [{ strong: '[[UTG]]' }, { text: ': primo' }])
  assert.deepEqual(splitText('[[SB]]/[[BB]]'), [
    { before: '', term: 'SB', shown: 'SB', after: '/' }, { before: '', term: 'BB', shown: 'BB', after: '' },
  ])
})

test('un testo senza segni resta com’è', () => assert.deepEqual(splitText('Solo testo.'), [{ text: 'Solo testo.' }]))
