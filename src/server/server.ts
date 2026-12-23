import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'
import { Invalid, openArchive } from '../data/archive.ts'
import type { parseUpdate } from '../data/progress.ts'
import type { Disk } from '../data/store.ts'

export const APP_NAME = 'learnpoker'
const MAX_BODY = 64 * 1024
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
}

export interface AppOptions {
  dataDir: string
  staticDir: string
  known: Parameters<typeof parseUpdate>[1]
}

class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Disco su Node, finché il server resta in piedi. */
async function nodeDisk(dir: string): Promise<Disk> {
  await mkdir(dir, { recursive: true })
  return {
    dir,
    read: (file) => readFile(join(dir, file), 'utf8').catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return null
      throw error
    }),
    async write(file, text) {
      await writeFile(join(dir, `${file}.tmp`), text, { mode: 0o600 })
      await rename(join(dir, `${file}.tmp`), join(dir, file))
    },
    async setAside(file) {
      const name = `${file}.illeggibile-${Date.now()}`
      await rename(join(dir, file), join(dir, name))
      return name
    },
  }
}

export async function createApp({ dataDir, staticDir, known }: AppOptions): Promise<Server> {
  const archive = await openArchive(await nodeDisk(dataDir), known)
  const routes: Record<string, (req: IncomingMessage) => unknown> = {
    'GET /api/ping': () => ({ app: APP_NAME }),
    'GET /api/progress': archive.progress,
    'POST /api/progress': async (req) => archive.update(await readJson(req)),
    'GET /api/hands': archive.hands,
    'POST /api/hands': async (req) => {
      if (!await archive.addHand(await readJson(req))) throw new HttpError(400, 'Mano non valida')
      return { ok: true }
    },
    'GET /api/export': () => JSON.parse(archive.exportText()),
  }

  return createServer(async (req, res) => {
    try {
      checkCaller(req)
      const path = valid(req.url!, (url) => new URL(url, 'http://localhost').pathname)
      const route = routes[`${req.method} ${path}`]
      if (route) return sendJson(res, 200, await route(req))
      if (req.method !== 'GET' || path.startsWith('/api/')) throw new HttpError(404, 'Non trovato')
      await sendFile(res, staticDir, path)
    } catch (error) {
      const status = error instanceof HttpError ? error.status : error instanceof Invalid ? 400 : 500
      if (status === 500) console.error(error)
      sendJson(res, status, { error: (error as Error).message })
    }
  })
}

/** Accetta solo la propria pagina: un altro sito aperto nel browser non deve leggere né scrivere i progressi. */
function checkCaller(req: IncomingMessage) {
  const own = ['127.0.0.1', 'localhost'].map((name) => `${name}:${req.socket.localPort}`)
  const { host, origin } = req.headers
  if (!host || !own.includes(host)) throw new HttpError(403, 'Host non ammesso')
  // I browser non mandano Origin nelle GET della stessa pagina, ma nelle POST c'è sempre.
  const needsOrigin = req.method !== 'GET' || origin !== undefined
  if (needsOrigin && origin !== `http://${host}`) throw new HttpError(403, 'Origin non ammessa')
  if (req.method === 'POST' && !req.headers['content-type']?.startsWith('application/json')) {
    throw new HttpError(415, 'Serve application/json')
  }
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size <= MAX_BODY) chunks.push(chunk)
  }
  if (size > MAX_BODY) throw new HttpError(413, 'Richiesta troppo grande')
  return valid(Buffer.concat(chunks).toString('utf8'), JSON.parse)
}

function valid<In, Out>(value: In, parse: (value: In) => Out): Out {
  try {
    return parse(value)
  } catch (error) {
    throw new HttpError(400, (error as Error).message)
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
  res.end(JSON.stringify(body))
}

async function sendFile(res: ServerResponse, staticDir: string, path: string) {
  const base = resolve(staticDir)
  const file = resolve(join(base, valid(path === '/' ? 'index.html' : path, decodeURIComponent)))
  if (!file.startsWith(base + sep) || file.includes('\0')) throw new HttpError(404, 'Non trovato')
  const content = await readFile(file).catch(() => { throw new HttpError(404, 'Non trovato') })
  res.writeHead(200, {
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    'cache-control': 'no-cache',
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'self'; frame-ancestors 'none'",
  })
  res.end(content)
}
