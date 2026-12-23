import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export interface Store<T> {
  readonly value: T
  /** Nome del file messo da parte perché illeggibile, se è successo all'avvio. */
  readonly setAside: string | null
  update(change: (value: T) => T): Promise<T>
}

/** Un valore JSON su disco. Le scritture vanno una alla volta e non lasciano mai un file a metà. */
export async function openStore<T>(dir: string, file: string, isValid: (value: unknown) => value is T, empty: T): Promise<Store<T>> {
  const path = join(dir, file)
  await mkdir(dir, { recursive: true })
  let value = empty
  let setAside: string | null = null

  const text = await readFile(path, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return null
    throw error
  })
  if (text !== null) {
    try {
      const parsed: unknown = JSON.parse(text)
      if (!isValid(parsed)) throw new Error('contenuto non riconosciuto')
      value = parsed
    } catch {
      setAside = `${file}.illeggibile-${Date.now()}`
      await rename(path, join(dir, setAside))
    }
  }

  let queue: Promise<unknown> = Promise.resolve()
  return {
    get value() { return value },
    setAside,
    update(change) {
      const next = queue.then(async () => {
        const changed = change(value)
        await writeFile(`${path}.tmp`, JSON.stringify(changed), { mode: 0o600 })
        await rename(`${path}.tmp`, path)
        return (value = changed)
      })
      queue = next.catch(() => {})
      return next
    },
  }
}
