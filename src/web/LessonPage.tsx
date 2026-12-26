import { useState } from 'react'
import { pickQuiz, type Block, type Exercise, type Lesson } from '../course/exercises.ts'
import { LESSONS } from '../course/index.ts'
import { createRng } from '../engine/rng.ts'
import { QUIZ_PASS, QUIZ_SIZE, type LessonProgress, type Update } from '../data/progress.ts'
import { Rows } from './Cards.tsx'
import { ExerciseView } from './ExerciseView.tsx'
import { Felt } from './Felt.tsx'
import { RangeGrid } from './RangeGrid.tsx'
import { Ranking } from './Ranking.tsx'
import { StepTitle } from './StepTitle.tsx'
import { Text } from './Text.tsx'

function BlockView({ block }: { block: Block }) {
  if ('p' in block) return <p><Text>{block.p}</Text></p>
  if ('list' in block) return <ul>{block.list.map((item) => <li key={item}><Text>{item}</Text></li>)}</ul>
  if ('ranking' in block) return <Ranking />
  if ('steps' in block) return <ol className="calc">{block.steps.map((line) => <li key={line}><Text>{line}</Text></li>)}</ol>
  if ('grids' in block) return <RangeGrid grids={block.grids} />
  if ('rows' in block) return <Rows rows={block.rows} caption={block.caption} />
  return (
    <figure className="scene">
      <Felt view={block.view} positions={block.positions} />
      {block.caption && <figcaption>{block.caption}</figcaption>}
    </figure>
  )
}

interface LessonProps {
  lesson: Lesson
  progress: LessonProgress
  save: (update: Update) => void
  go: (hash: string) => void
}

export function LessonPage({ lesson, progress, save, go }: LessonProps) {
  // L'ultimo passo, dopo tutti gli altri, è la verifica.
  const [step, setStep] = useState(Math.min(progress.step, lesson.steps.length))
  const [answered, setAnswered] = useState<Set<string>>(new Set())
  const quiz = step === lesson.steps.length
  const current = lesson.steps[step]

  const open = (index: number) => {
    setStep(index)
    save({ type: 'step', lesson: lesson.id, step: index })
    window.scrollTo(0, 0)
  }
  const answer = (exercise: Exercise, correct: boolean) => {
    setAnswered((before) => new Set(before).add(exercise.id))
    save({ type: 'answer', exercise: exercise.id, correct })
  }
  const isLast = step === lesson.steps.length - 1

  return (
    <article className="lesson">
      <header className="placard">
        <h1>{lesson.title}</h1>
        <p>{lesson.summary}</p>
      </header>
      <nav className="steps" aria-label="Passi della lezione">
        <ol>
          {[...lesson.steps.map((s) => s.title), 'Verifica'].map((title, i) => (
            <li key={title}><button type="button" aria-current={i === step ? 'step' : undefined} onClick={() => open(i)}>{title}</button></li>
          ))}
        </ol>
      </nav>
      {quiz ? <Quiz lesson={lesson} passed={progress.passedAt !== null} save={save} go={go} /> : (
        <section key={current.id} className="step">
          <StepTitle>{current.title}</StepTitle>
          {current.body.map((block, i) => <BlockView key={i} block={block} />)}
          <h3>Prova tu</h3>
          <ExerciseView exercise={current.exercise} onAnswer={(correct) => answer(current.exercise, correct)}
            next={{ label: isLast ? 'Vai alla verifica' : 'Avanti', go: () => open(step + 1) }} />
          <div className="around">
            {step > 0 && <button type="button" className="quiet" onClick={() => open(step - 1)}>Torna indietro</button>}
            {!answered.has(current.exercise.id) && <button type="button" className="quiet" onClick={() => open(step + 1)}>Salta l’esercizio</button>}
          </div>
        </section>
      )}
    </article>
  )
}

function Quiz({ lesson, passed, save, go }: { lesson: Lesson; passed: boolean; save: LessonProps['save']; go: LessonProps['go'] }) {
  const [questions, setQuestions] = useState<Exercise[] | null>(null)
  const [index, setIndex] = useState(0)
  const [results, setResults] = useState<boolean[]>([])
  const score = results.filter(Boolean).length
  const nextLesson = LESSONS[LESSONS.indexOf(lesson) + 1]

  const start = () => {
    setQuestions(pickQuiz(lesson.quiz, createRng(crypto.randomUUID())))
    setIndex(0)
    setResults([])
  }

  if (!questions) {
    return (
      <section className="step">
        <StepTitle>Verifica</StepTitle>
        <p>{QUIZ_SIZE} domande. La superi con {QUIZ_PASS} risposte giuste e puoi ripeterla quando vuoi. Gli errori tornano in Allenamento.</p>
        {passed && <p>L’hai già superata.</p>}
        <button type="button" className="primary" onClick={start}>{passed ? 'Ripeti la verifica' : 'Inizia la verifica'}</button>
        {nextLesson && !passed && <button type="button" className="quiet" onClick={() => go(`corso/${nextLesson.id}`)}>Salta e vai a “{nextLesson.title}”</button>}
      </section>
    )
  }

  if (index === questions.length) {
    const good = score >= QUIZ_PASS
    return (
      <section className="step">
        <StepTitle key="esito">{good ? 'Verifica superata' : 'Verifica non superata'}</StepTitle>
        <p>{score === 1 ? '1 risposta giusta' : `${score} risposte giuste`} su {questions.length}.{!good && ` Ne servono ${QUIZ_PASS}.`}</p>
        {score < questions.length && <p>Le domande sbagliate ora sono in Allenamento.</p>}
        {good
          ? <button type="button" className="primary" onClick={() => go(nextLesson ? `corso/${nextLesson.id}` : 'tavolo')}>{nextLesson ? `Vai a “${nextLesson.title}”` : 'Vai al tavolo'}</button>
          : <button type="button" className="primary" onClick={start}>Ripeti la verifica</button>}
        <button type="button" className="quiet" onClick={() => go('corso')}>Torna al corso</button>
      </section>
    )
  }

  const exercise = questions[index]
  return (
    <section className="step">
      <StepTitle key={index}>Domanda {index + 1} di {questions.length}</StepTitle>
      <ExerciseView key={exercise.id} exercise={exercise}
        onAnswer={(correct) => {
          const all = [...results, correct]
          setResults(all)
          save({ type: 'answer', exercise: exercise.id, correct })
          // Il risultato si salva con l'ultima risposta: chiudere la pagina prima di "Vedi il risultato" non lo perde.
          if (all.length === questions.length) save({ type: 'quiz', lesson: lesson.id, score: all.filter(Boolean).length })
        }}
        next={{ label: index === questions.length - 1 ? 'Vedi il risultato' : 'Domanda successiva', go: () => { setIndex(index + 1); window.scrollTo(0, 0) } }} />
    </section>
  )
}
