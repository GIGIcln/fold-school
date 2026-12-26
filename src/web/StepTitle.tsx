import { useEffect, useRef } from 'react'

/** Titolo di un passo, di una domanda o di una mano. Prende il fuoco quando compare: il pulsante appena premuto non c'è più. */
export function StepTitle({ children, as: Heading = 'h2' }: { children: React.ReactNode; as?: 'h1' | 'h2' }) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus({ preventScroll: true }), [])
  return <Heading ref={title} tabIndex={-1} className="step-title">{children}</Heading>
}
