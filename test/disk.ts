import type { Disk } from '../src/data/store.ts'

/** Disco in memoria: gli stessi file riaperti fanno da riavvio, `broken` simula una scrittura che fallisce. */
export function memoryDisk(files: Record<string, string> = {}) {
  const disk = {
    dir: '/prova',
    files,
    broken: false,
    async read(file: string) { return files[file] ?? null },
    async write(file: string, text: string) {
      await new Promise((done) => setTimeout(done, 1))
      if (disk.broken) throw new Error('disco pieno')
      files[file] = text
    },
    async setAside(file: string) {
      const name = `${file}.illeggibile-${Object.keys(files).length}`
      files[name] = files[file]
      delete files[file]
      return name
    },
  }
  return disk satisfies Disk
}
