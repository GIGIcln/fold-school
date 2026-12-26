/** Dove finiscono i file: Rust nell'app, la memoria nei test. */
export interface Disk {
  /** Cartella dei dati, da mostrare all'utente. */
  readonly dir: string
  /** Null se il file non c'è. */
  read(file: string): Promise<string | null>
  /** Tutto o niente: se fallisce resta il file di prima. */
  write(file: string, text: string): Promise<void>
  /** Rinomina un file illeggibile e restituisce il nome nuovo. */
  setAside(file: string): Promise<string>
}

export interface Store<T> {
  readonly value: T
  /** Nome del file messo da parte perché illeggibile, se è successo all'avvio. */
  readonly setAside: string | null
  update(change: (value: T) => T): Promise<T>
}

/** Un valore JSON su disco. Le scritture vanno una alla volta. */
export async function openStore<T>(disk: Disk, file: string, isValid: (value: unknown) => value is T, empty: T): Promise<Store<T>> {
  let value = empty
  let setAside: string | null = null

  const text = await disk.read(file)
  if (text !== null) {
    try {
      // Rust mette U+FFFD al posto dei byte rovinati. Nei nostri dati quel segno non c'è mai.
      if (text.includes('\uFFFD')) throw new Error('byte non leggibili')
      const parsed: unknown = JSON.parse(text)
      if (!isValid(parsed)) throw new Error('contenuto non riconosciuto')
      value = parsed
    } catch {
      setAside = await disk.setAside(file)
    }
  }

  let queue: Promise<unknown> = Promise.resolve()
  return {
    get value() { return value },
    setAside,
    update(change) {
      const next = queue.then(async () => {
        const changed = change(value)
        await disk.write(file, JSON.stringify(changed))
        return (value = changed)
      })
      queue = next.catch(() => {})
      return next
    },
  }
}
