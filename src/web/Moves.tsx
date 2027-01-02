import { useEffect, useRef, useState } from 'react'
import type { Action } from '../engine/hand.ts'
import type { PlayerView } from '../engine/view.ts'
import { num } from '../course/numbers.ts'
import { betSizes } from '../table/facts.ts'

/** I tasti dei comandi, spenti mentre si scrive un importo o si sceglie da un menu. `press` dice se il tasto serviva. */
export function useKeys(press: (key: string) => boolean) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat || event.target instanceof HTMLSelectElement) return
      if (event.target instanceof HTMLInputElement) return
      if (press(event.key.toLowerCase())) event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
}

/** Le mosse possibili quando tocca a me. `chip`: la fiche più piccola, per gli importi rapidi. Chi la usa le dà una `key` che cambia a ogni mossa, così l'importo riparte dal minimo. */
export function Moves({ view, disabled, chip, act }: { view: PlayerView; disabled: boolean; chip?: number; act: (action: Action) => void }) {
  const legal = view.legal!
  const { raise } = legal
  const [amount, setAmount] = useState(String(raise?.min ?? ''))
  const field = useRef<HTMLInputElement>(null)
  const to = Number(amount)
  const validAmount = raise && /^\d+$/.test(amount) && to >= raise.min && to <= raise.max

  const fold = () => act({ type: 'fold' })
  const stay = () => act({ type: legal.canCheck ? 'check' : 'call' })
  const increase = () => { if (raise && validAmount) act({ type: raise.type, to }) }

  useKeys((key) => {
    if (key === 'f' && !legal.canCheck) fold()
    else if (key === 'c') stay()
    else if (key === 'r' && raise) field.current?.select()
    else return false
    return true
  })

  return (
    <>
      <div className="moves">
        {!legal.canCheck && <button type="button" disabled={disabled} onClick={fold}>Fold <kbd>F</kbd></button>}
        <button type="button" disabled={disabled} onClick={stay}>{legal.canCheck ? 'Check' : `Call ${num(legal.callAmount)}`} <kbd>C</kbd></button>
        {raise && (
          <form onSubmit={(event) => { event.preventDefault(); increase() }}>
            <button type="submit" disabled={disabled || !validAmount}>{raise.type === 'bet' ? 'Bet' : 'Raise a'} {validAmount ? num(to) : ''}{to === raise.max ? ' (all-in)' : ''}</button>
            <input ref={field} inputMode="numeric" autoComplete="off" value={amount} onChange={(event) => setAmount(event.target.value.trim())}
              aria-label={`Importo, da ${raise.min} a ${raise.max}`} aria-invalid={!validAmount} />
            <kbd>R</kbd>
          </form>
        )}
      </div>
      {raise && (
        <div className="choices">
          {betSizes(view, chip).map(({ label, to: size }) => (
            <button key={label} type="button" aria-pressed={to === size} onClick={() => setAmount(String(size))}>{label} <b>{num(size)}</b></button>
          ))}
        </div>
      )}
      {raise && !validAmount && <p role="alert">Scrivi un numero intero da {raise.min} a {raise.max}.</p>}
    </>
  )
}
