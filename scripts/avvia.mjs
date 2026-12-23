// Avvio di LearnPoker: installa ciò che manca, compila se serve, apre il browser.
// È JavaScript puro perché deve partire anche prima di `npm install`.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const PORT = 4747
const url = `http://127.0.0.1:${PORT}`
const root = resolve(import.meta.dirname, '..')
const at = (...parts) => join(root, ...parts)
const stop = (message) => {
  console.error(message)
  process.exit(1)
}
const openBrowser = () => {
  if (!process.argv.includes('--no-open')) spawn('open', [url], { stdio: 'ignore', detached: true }).unref()
}

if (Number(process.versions.node.split('.')[0]) < 24) stop(`Serve Node 24 o successivo. Questa è la versione ${process.versions.node}.`)
process.chdir(root)

const alive = await fetch(`${url}/api/ping`, { signal: AbortSignal.timeout(3000) }).then((r) => r.json()).catch(() => null)
if (alive?.app === 'learnpoker') {
  console.log(`LearnPoker è già avviato: ${url}`)
  openBrowser()
  process.exit(0)
}

const lock = readFileSync(at('package-lock.json'), 'utf8')
const installed = at('node_modules', '.learnpoker-lock')
if (!existsSync(installed) || readFileSync(installed, 'utf8') !== lock) {
  console.log('Installo i componenti (serve Internet solo questa volta)…')
  try {
    execFileSync('npm', ['ci', '--include=dev', '--no-audit', '--no-fund'], { stdio: 'inherit' })
  } catch {
    stop('Installazione non riuscita. Controlla la connessione e riprova con: npm start')
  }
  writeFileSync(installed, lock)
}

const newest = (path) => (statSync(path).isDirectory()
  ? Math.max(0, ...readdirSync(path).map((name) => newest(join(path, name))))
  : statSync(path).mtimeMs)
const page = at('dist', 'index.html')
if (!existsSync(page) || Math.max(...['src', 'vite.config.ts', 'package-lock.json'].map((p) => newest(at(p)))) > statSync(page).mtimeMs) {
  console.log('Compilo l’interfaccia…')
  const { build } = await import('vite')
  await build({ logLevel: 'warn' })
}

const { createApp } = await import('../src/server/server.ts')
const { KNOWN } = await import('../src/course/index.ts')
const dataDir = process.env.LEARNPOKER_DATI ?? join(homedir(), 'Library', 'Application Support', 'LearnPoker')
const app = await createApp({ dataDir, staticDir: at('dist'), known: KNOWN })
app.on('error', (error) => stop(error.code === 'EADDRINUSE'
  ? `La porta ${PORT} è occupata da un altro programma. Chiudilo e riprova.`
  : `Il server non parte: ${error.message}`))
app.listen(PORT, '127.0.0.1', () => {
  console.log(`LearnPoker è pronto: ${url}\nProgressi salvati in: ${dataDir}\nPer chiudere premi Ctrl+C.`)
  openBrowser()
})
