import { useEffect, useRef, useState } from 'react'
import { grade, shuffled, solution, type Answer, type Exercise } from '../course/exercises.ts'
import { createRng } from '../engine/rng.ts'
import { CardFace, Rows } from './Cards.tsx'
import { Felt } from './Felt.tsx'
import { RangeGrid } from './RangeGrid.tsx'
import { Text } from './Text.tsx'

interface ExerciseProps {
  exercise: Exercise
  /** Chiamata una volta sola, alla prima risposta. */
  onAnswer: (correct: boolean) => void
  /** Pulsante dopo la risposta. */
  next: { label: string; go: () => void }
}

const toggle = (list: number[], item: number) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item])

/** Un esercizio con la sua risposta. Chi lo usa gli dà `key={exercise.id}`, così ogni esercizio riparte pulito. */
export function ExerciseView({ exercise, onAnswer, next }: ExerciseProps) {
  const [picked, setPicked] = useState<number | null>(null)
  const [list, setList] = useState<number[]>([])
  const [text, setText] = useState('')
  const [correct, setCorrect] = useState<boolean | null>(null)
  const [display] = useState(() => (exercise.kind === 'order' ? shuffled(exercise.items.length, createRng(crypto.randomUUID())) : []))
  const nextButton = useRef<HTMLButtonElement>(null)
  const done = correct !== null

  const answer: Answer | null =
    exercise.kind === 'number' ? (/^\d+$/.test(text.trim()) ? Number(text) : null)
    : exercise.kind === 'order' ? (list.length === exercise.items.length ? list : null)
    : exercise.kind === 'best-five' ? (list.length === 5 ? list : null)
    : picked

  const check = () => {
    if (answer === null || done) return
    const result = grade(exercise, answer)
    setCorrect(result)
    onAnswer(result)
  }

  useEffect(() => { if (done) nextButton.current?.focus() }, [done])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Enter' && event.repeat) return event.preventDefault() // tenuto premuto, salterebbe la spiegazione
      if (done || event.target instanceof HTMLInputElement || !(event.target instanceof HTMLElement)) return
      const index = Number(event.key) - 1
      if (exercise.kind === 'choice' && index >= 0 && index < exercise.options.length) {
        setPicked(index)
        // Se il fuoco restasse su un'altra opzione cliccata prima, Invio la risceglierebbe.
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      } else if (event.key === 'Enter') {
        // Conferma dalla pagina, dal titolo che ha il fuoco o da una voce già scelta. Su link e altri pulsanti Invio fa il suo.
        const chosen = event.target.closest('.exercise') && event.target.getAttribute('aria-pressed') === 'true'
        if (!event.target.matches('body, .step-title') && !chosen) return
        event.preventDefault() // altrimenti lo stesso Invio preme anche "Avanti", che prende il fuoco
        check()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const state = (isRight: boolean, isPicked: boolean) => (!done ? (isPicked ? ' picked' : '') : isRight ? ' right' : isPicked ? ' wrong' : '')

  return (
    <form className="exercise" onSubmit={(event) => { event.preventDefault(); check() }}>
      <p className="prompt"><Text>{exercise.prompt}</Text></p>
      {exercise.scene && ('rows' in exercise.scene ? <Rows rows={exercise.scene.rows} /> : 'grids' in exercise.scene ? <RangeGrid grids={exercise.scene.grids} /> : <Felt view={exercise.scene.view} live />)}

      {exercise.kind === 'choice' && (
        <div className="options">
          {exercise.options.map((option, i) => (
            <button key={option} type="button" disabled={done} aria-pressed={picked === i} className={`option${state(i === exercise.answer, picked === i)}`} onClick={() => setPicked(i)}>
              <kbd>{i + 1}</kbd>{option}
            </button>
          ))}
        </div>
      )}

      {exercise.kind === 'number' && (
        <label className="number">
          <input inputMode="numeric" autoComplete="off" value={text} disabled={done} aria-label="La tua risposta" onChange={(event) => setText(event.target.value)} />
          {exercise.unit}
        </label>
      )}

      {exercise.kind === 'best-five' && (
        <div className="felt rows pick">
          <span className="hand">
            {exercise.cards.map((card, i) => (
              <button key={card} type="button" disabled={done || (list.length === 5 && !list.includes(card))} aria-pressed={list.includes(card)}
                className={`pick-card${list.includes(card) ? ' picked' : ''}${i === 1 ? ' gap' : ''}`} onClick={() => setList((now) => (now.length === 5 && !now.includes(card) ? now : toggle(now, card)))}>
                <CardFace card={card} />
              </button>
            ))}
          </span>
          <span className="count">{list.length} di 5</span>
        </div>
      )}

      {exercise.kind === 'order' && (
        <>
          <p className="hint">Clicca le voci una dopo l’altra. Clicca di nuovo per toglierne una.</p>
          <div className="options">
            {display.map((item) => {
              const place = list.indexOf(item)
              return (
                <button key={item} type="button" disabled={done} aria-pressed={place >= 0} className={`option${state(done && place === item, place >= 0)}`} onClick={() => setList((now) => toggle(now, item))}>
                  <kbd>{place >= 0 ? place + 1 : ''}</kbd>{exercise.items[item]}
                </button>
              )
            })}
          </div>
        </>
      )}

      {exercise.kind === 'seat' && (
        <Felt view={exercise.view} hideBets={exercise.hideBets} onSeat={setPicked} chosen={picked} right={done ? exercise.answer : null} disabled={done} />
      )}

      <div role="status">
        {done && (
          <div className={`verdict ${correct ? 'right' : 'wrong'}`}>
            <p><strong>{correct ? 'Giusto.' : 'Sbagliato.'}</strong>{!correct && ` Risposta: ${solution(exercise)}.`}</p>
            <p><Text>{exercise.why}</Text></p>
          </div>
        )}
      </div>
      {done
        ? <button ref={nextButton} type="button" className="primary" onClick={next.go}>{next.label}</button>
        : <button type="submit" className="primary" disabled={answer === null}>Controlla</button>}
    </form>
  )
}
