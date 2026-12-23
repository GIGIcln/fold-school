import { useEffect, useRef, useState } from 'react'
import { findTerm, GLOSSARY } from '../course/glossary.ts'
import { Ranking } from './Ranking.tsx'
import { Text } from './Text.tsx'

/** Pannello laterale, apribile da ogni pagina. `term` è la voce da cui è stato aperto. */
export function Glossary({ term, close }: { term?: string; close: () => void }) {
  const [search, setSearch] = useState('')
  const panel = useRef<HTMLElement>(null)
  const wanted = term && findTerm(term)?.term
  const found = GLOSSARY.filter(({ term: name, also = [] }) => [name, ...also].some((n) => n.toLowerCase().includes(search.trim().toLowerCase())))

  useEffect(() => {
    setSearch('')
    if (wanted) requestAnimationFrame(() => {
      // scrollIntoView sposterebbe anche la pagina.
      const box = panel.current
      const entry = box?.querySelector('.wanted')
      if (box && entry) box.scrollTop += entry.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 2
    })
  }, [term])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close])

  return (
    <aside className="glossary" ref={panel} aria-label="Glossario">
      <header>
        <h2>Glossario</h2>
        <button type="button" className="quiet" onClick={close}>Chiudi</button>
        <input type="search" placeholder="Cerca un termine" aria-label="Cerca un termine" value={search} onChange={(event) => setSearch(event.target.value)} />
      </header>
      {!search && <details><summary>Classifica dei punti</summary><Ranking /></details>}
      <dl>
        {found.map(({ term: name, also, meaning }) => (
          <div key={name} className={name === wanted ? 'wanted' : undefined}>
            <dt>{name}{also && <small>anche {also.join(', ')}</small>}</dt>
            <dd><Text>{meaning}</Text></dd>
          </div>
        ))}
      </dl>
      {found.length === 0 && <p>Nessuna voce per “{search}”. Prova con una parola più corta.</p>}
    </aside>
  )
}
