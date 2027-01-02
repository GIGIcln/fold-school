import { getCurrentWindow } from '@tauri-apps/api/window'
import { useCallback, useEffect, useState } from 'react'
import { LESSONS } from '../course/index.ts'
import { allSaved } from '../data/leave.ts'
import { NEW_LESSON } from '../data/progress.ts'
import { CoursePage, ReviewPage, TrainingPage } from './pages.tsx'
import { Glossary } from './Glossary.tsx'
import { LessonPage } from './LessonPage.tsx'
import { PlayPage } from './PlayPage.tsx'
import { ProgressPage } from './ProgressPage.tsx'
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
  const { reply, problem, refused, save, refresh, settle } = useProgress()
  const table = useTable(refresh)
  const [glossary, setGlossary] = useState<{ term?: string } | null>(null)
  const openGlossary = useCallback((term?: string) => setGlossary({ term }), [])
  const closeGlossary = useCallback(() => setGlossary(null), [])
  const [section, lessonId] = hash.split('/')
  const lesson = LESSONS.find(({ id }) => id === lessonId)

  useEffect(() => { if (section === 'allenamento') refresh() }, [section])

  /** Ho chiesto di chiudere, ma qualcosa non è salvato. */
  const [stuck, setStuck] = useState(false)
  useEffect(() => {
    const listening = getCurrentWindow().onCloseRequested(async (event) => {
      if (await allSaved([table.settle, settle], new Promise((done) => setTimeout(done, 5000)))) return
      event.preventDefault()
      setStuck(true)
    })
    return () => { void listening.then((stop) => stop()) }
  }, [])
  // Salvato tutto dopo un nuovo tentativo: l'avviso non è più vero.
  useEffect(() => { if (!problem && !table.unsaved) setStuck(false) }, [problem, table.unsaved])

  function page() {
    if (!reply) return problem ? null : <p>Carico i progressi…</p>
    const { progress, due } = reply
    if (section === 'tavolo') return <PlayPage table={table} settings={progress.settings} suspended={reply.tournament}
      saveSettings={(settings) => save({ type: 'settings', settings })} abandon={() => save({ type: 'tournament', saved: null })} />
    if (section === 'allenamento') return <TrainingPage due={due} waiting={Object.keys(progress.review).length - due.length} save={save} />
    if (section === 'revisione') return <ReviewPage go={go} />
    if (section === 'progressi') return <ProgressPage progress={progress} suspended={reply.tournament !== null} dataDir={reply.dataDir} />
    if (lesson) return <LessonPage key={lesson.id} lesson={lesson} progress={progress.lessons[lesson.id] ?? NEW_LESSON} save={save} go={go} />
    return <CoursePage progress={progress} go={go} />
  }

  return (
    <OpenGlossary value={openGlossary}>
      <div className={`app${glossary ? ' with-glossary' : ''}`}>
        <nav className="sections" aria-label="Sezioni">
          <p className="logo">Fold School</p>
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
          <div className="notices">
            {problem && (
              <p className="notice" role="alert">Non sto salvando. {problem}{' '}
                <button type="button" onClick={refresh}>Riprova</button></p>
            )}
            {stuck && (
              <p className="notice" role="alert">Qualcosa non è ancora salvato: se esci ora lo perdi.{' '}
                <button type="button" onClick={() => { setStuck(false); void getCurrentWindow().close() }}>Riprova a uscire</button>{' '}
                <button type="button" className="quiet" onClick={() => void getCurrentWindow().destroy()}>Esci lo stesso</button></p>
            )}
            {refused && <p className="notice" role="alert">Una risposta non è stata salvata per un errore di Fold School. Quelle dopo si salvano normalmente.</p>}
          </div>
          {reply?.notices.map((notice) => <p key={notice} className="notice" role="alert">{notice}</p>)}
          {page()}
        </main>
        {glossary && <Glossary term={glossary.term} close={closeGlossary} />}
      </div>
    </OpenGlossary>
  )
}
