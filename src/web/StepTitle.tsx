import { useEffect, useRef } from 'react'

/** Titolo di un passo o di una domanda. Prende il fuoco quando compare: il pulsante appena premuto non c'è più. */
export function StepTitle({ children }: { children: React.ReactNode }) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus({ preventScroll: true }), [])
  return <h2 ref={title} tabIndex={-1} className="step-title">{children}</h2>
}
