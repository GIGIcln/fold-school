import { createContext, Fragment, useContext } from 'react'
import { splitText } from './markup.ts'

export const OpenGlossary = createContext<(term?: string) => void>(() => {})

/** Testo con **evidenza** e rimandi [[termine]] o [[termine|parola]] al glossario. */
export function Text({ children }: { children: string }) {
  const open = useContext(OpenGlossary)
  return splitText(children).map((piece, i) => {
    if ('text' in piece) return <Fragment key={i}>{piece.text}</Fragment>
    if ('strong' in piece) return <strong key={i}><Text>{piece.strong}</Text></strong>
    const { before, term, shown, after } = piece
    return (
      <span key={i} className="together">{before}<button type="button" className="term" title="Apri nel glossario" onClick={() => open(term)}>{shown}</button>{after}</span>
    )
  })
}
