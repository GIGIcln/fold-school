export type Piece =
  | { text: string }
  | { strong: string }
  /** `before` e `after` sono i caratteri attaccati al termine: non devono andare a capo da soli. */
  | { before: string; term: string; shown: string; after: string }

/** Divide un testo con **evidenza** e rimandi [[termine]] o [[termine|parola]]. */
export function splitText(text: string): Piece[] {
  return text.split(/([^\s[*]*\[\[[^\]]+\]\][^\s[*]*|\*\*.+?\*\*)/).filter(Boolean).map((part) => {
    if (part.startsWith('**')) return { strong: part.slice(2, -2) }
    const [, before, term, shown = term, after] = /^(.*?)\[\[([^\]|]+)(?:\|([^\]]+))?\]\](.*)$/s.exec(part) ?? []
    return term ? { before, term, shown, after } : { text: part }
  })
}
