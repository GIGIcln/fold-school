import { invoke } from '@tauri-apps/api/core'
import { KNOWN } from '../course/index.ts'
import { openArchive, type Archive } from '../data/archive.ts'

let opened: Promise<Archive> | null = null

/** L'archivio dell'utente, aperto una volta sola. Se l'apertura fallisce, la chiamata dopo riprova. */
export function archive(): Promise<Archive> {
  opened ??= open().catch((error) => {
    opened = null
    throw error
  })
  return opened
}

async function open(): Promise<Archive> {
  const dir = await invoke<string>('open_data')
  return openArchive({
    dir,
    read: (file) => invoke('read_file', { file }),
    write: (file, text) => invoke('write_file', { file, text }),
    setAside: (file) => invoke('set_aside', { file }),
  }, KNOWN)
}

/** Chiede dove salvare progressi e mani in un file solo. Falso se l'utente annulla. */
export const exportData = async (): Promise<boolean> => invoke('export_data', { text: (await archive()).exportText() })

/** I comandi di Rust falliscono con una frase già pronta da mostrare. */
export const reason = (error: unknown) => (error instanceof Error ? error.message : String(error))
