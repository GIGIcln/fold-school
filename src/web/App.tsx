import { useCallback, useEffect, useState } from 'react'
import { LESSONS } from '../course/index.ts'
import { NEW_LESSON } from '../server/progress.ts'
import { CoursePage, ProgressPage, ReviewPage, TrainingPage } from './pages.tsx'
import { Glossary } from './Glossary.tsx'
import { LessonPage } from './LessonPage.tsx'
import { PlayPage } from './PlayPage.tsx'
import { OpenGlossary } from './Text.tsx'
import { useProgress } from './useProgress.ts'
import { useTable } from './useTable.ts'

const SECTIONS = [['corso', 'Corso'], ['tavolo', 'Tavolo'], ['allenamento', 'Allenamento'], ['revisione', 'Revisione'], ['progressi', 'Progressi']]

function useHash(): [string, (hash: string) => void] {
  const read = () => location.hash.slice(1) || 'corso'
  const [hash, setHash] = useState(read)
  useEffect(() => {
    const onChange = () => { setHash(read()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return [hash, (next) => { location.hash = next }]
}

export function App() {
  const [hash, go] = useHash()
  const { reply, offline, refused, save, refresh } = useProgress()
  const table = useTable()
  const [glossary, setGlossary] = useState<{ term?: string } | null>(null)
  const openGlossary = useCallback((term?: string) => setGlossary({ term }), [])
  const closeGlossary = useCallback(() => setGlossary(null), [])
  const [section, lessonId] = hash.split('/')
  const lesson = LESSONS.find(({ id }) => id === lessonId)

  // Il ripasso cambia da un giorno all'altro, anche a pagina aperta.
  useEffect(() => { if (section === 'allenamento') refresh() }, [section])

  function page() {
    if (!reply) return offline ? null : <p>Carico i progressi…</p>
    const { progress, due } = reply
    if (section === 'tavolo') return <PlayPage table={table} settings={progress.settings} saveSettings={(settings) => save({ type: 'settings', settings })} />
    if (section === 'allenamento') return <TrainingPage due={due} waiting={Object.keys(progress.review).length - due.length} save={save} />
    if (section === 'revisione') return <ReviewPage go={go} />
    if (section === 'progressi') return <ProgressPage progress={progress} dataDir={reply.dataDir} />
    if (lesson) return <LessonPage key={lesson.id} lesson={lesson} progress={progress.lessons[lesson.id] ?? NEW_LESSON} save={save} go={go} />
    return <CoursePage progress={progress} go={go} />
  }

  return (
    <OpenGlossary value={openGlossary}>
      <div className={`app${glossary ? ' with-glossary' : ''}`}>
        <nav className="sections" aria-label="Sezioni">
          <p className="logo">LearnPoker</p>
          <ul>
            {SECTIONS.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} aria-current={section === id ? 'page' : undefined}>
                  {label}
                  {id === 'allenamento' && reply && reply.due.length > 0 && <span className="badge" title="Da ripassare oggi">{reply.due.length}</span>}
                </a>
              </li>
            ))}
          </ul>
          <button type="button" className="quiet" aria-expanded={glossary !== null} onClick={() => (glossary ? closeGlossary() : openGlossary())}>Glossario</button>
        </nav>
        <main>
          {offline && (
            <p className="notice" role="alert">LearnPoker non risponde, quindi non sto salvando. Riavvialo dal terminale con <code>npm start</code>, poi riprova.{' '}
              <button type="button" onClick={refresh}>Riprova</button></p>
          )}
          {refused && <p className="notice" role="alert">L’ultima risposta non è stata salvata: LearnPoker è stato aggiornato mentre questa pagina era aperta. Ricarica la pagina.</p>}
          {reply?.notices.map((notice) => <p key={notice} className="notice" role="alert">{notice}</p>)}
          {page()}
        </main>
        {glossary && <Glossary term={glossary.term} close={closeGlossary} />}
      </div>
    </OpenGlossary>
  )
}
