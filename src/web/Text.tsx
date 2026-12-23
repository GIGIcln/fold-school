import { createContext, Fragment, useContext } from 'react'

export const OpenGlossary = createContext<(term?: string) => void>(() => {})

/** Testo con **evidenza** e rimandi [[termine]] o [[termine|parola]] al glossario. */
export function Text({ children }: { children: string }) {
  const open = useContext(OpenGlossary)
  return children.split(/(\[\[[^\]]+\]\]|\*\*.+?\*\*)/).map((part, i) => {
    if (part.startsWith('[[')) {
      const [term, shown = term] = part.slice(2, -2).split('|')
      return <button key={i} type="button" className="term" title="Apri nel glossario" onClick={() => open(term)}>{shown}</button>
    }
    if (part.startsWith('**')) return <strong key={i}><Text>{part.slice(2, -2)}</Text></strong>
    return <Fragment key={i}>{part}</Fragment>
  })
}
