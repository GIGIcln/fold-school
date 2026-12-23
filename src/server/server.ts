import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'
import { viewFor, type PlayerView } from '../engine/view.ts'
import { HERO, replay, type HandRecord } from '../table/session.ts'
import { applyUpdate, dueToday, emptyProgress, isProgress, parseUpdate, type Progress } from './progress.ts'
import { openStore } from './store.ts'

export const APP_NAME = 'learnpoker'
const MAX_BODY = 64 * 1024
const HANDS_SHOWN = 100
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
}

export interface ProgressReply {
  progress: Progress
  /** Esercizi da ripassare oggi. */
  due: string[]
  notices: string[]
}

export interface PlayedHand {
  id: string
  at: string
  /** Fiches vinte o perse nella mano. */
  net: number
  view: PlayerView
}

export interface HandsReply {
  total: number
  /** Le più recenti, dalla più nuova. */
  hands: PlayedHand[]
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

const isHands = (value: unknown): value is HandRecord[] =>
  Array.isArray(value) && value.every((hand) => typeof hand?.id === 'string')

function played(hand: HandRecord): PlayedHand {
  const view = viewFor(replay(hand), HERO)
  return { id: hand.id, at: hand.at, net: view.seats[HERO].stack - hand.players[HERO].stack, view }
}

export async function createApp({ dataDir, staticDir, known }: AppOptions): Promise<Server> {
  const progress = await openStore(dataDir, 'progressi.json', isProgress, emptyProgress())
  const hands = await openStore<HandRecord[]>(dataDir, 'mani.json', isHands, [])
  const notices = [progress, hands].flatMap(({ setAside }) => (setAside
    ? [`Un file dei progressi era illeggibile. L’ho messo da parte come ${setAside} e sono ripartito da zero per quei dati.`]
    : []))

  const progressReply = (): ProgressReply => ({ progress: progress.value, due: dueToday(progress.value, new Date()), notices })

  const routes: Record<string, (req: IncomingMessage) => unknown> = {
    'GET /api/ping': () => ({ app: APP_NAME }),
    'GET /api/progress': progressReply,
    'POST /api/progress': async (req) => {
      const update = valid(await readJson(req), (value) => parseUpdate(value, known))
      await progress.update((value) => applyUpdate(value, update, new Date()))
      return progressReply()
    },
    'GET /api/hands': (): HandsReply => ({
      total: hands.value.length,
      hands: hands.value.slice(-HANDS_SHOWN).reverse().flatMap((hand) => {
        try {
          return [played(hand)]
        } catch {
          return [] // registrata con regole che il motore non accetta più: resta nel file e nell'esportazione
        }
      }),
    }),
    'POST /api/hands': async (req) => {
      const hand = valid(await readJson(req), parseHand)
      await hands.update((list) => (list.some(({ id }) => id === hand.id) ? list : [...list, hand]))
      return { ok: true }
    },
    'GET /api/export': () => ({ progress: progress.value, hands: hands.value }),
  }

  return createServer(async (req, res) => {
    try {
      checkCaller(req)
      const path = new URL(req.url!, 'http://localhost').pathname
      const route = routes[`${req.method} ${path}`]
      if (route) return sendJson(res, 200, await route(req))
      if (req.method !== 'GET' || path.startsWith('/api/')) throw new HttpError(404, 'Non trovato')
      await sendFile(res, staticDir, path)
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500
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

/** Una mano è valida se il motore la rigioca fino in fondo. */
function parseHand(value: unknown): HandRecord {
  const { id, at, players, button, smallBlind, bigBlind, deck, actions } = value as HandRecord
  if (typeof id !== 'string' || typeof at !== 'string' || Number.isNaN(Date.parse(at))) throw new Error('Mano non valida')
  const hand = { id, at, players: players.map(({ id: name, stack }) => ({ id: String(name), stack })), button, smallBlind, bigBlind, deck, actions }
  played(hand)
  return hand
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
