// Scrive LICENZE-TERZI.txt: le licenze di tutto ciò che finisce dentro l'app. Va rilanciato quando cambiano le dipendenze.
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const TARGET = 'aarch64-apple-darwin'
const cargo = (...args) => execFileSync('cargo', [...args, '--manifest-path', 'src-tauri/Cargo.toml', '--locked'], { encoding: 'utf8', maxBuffer: 1e9 })
const mit = (who) => `MIT License

Copyright (c) ${who}

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`

/** I testi di licenza nella cartella di un pacchetto. Se si può scegliere la MIT basta quella. */
function texts(dir, license) {
  const files = readdirSync(dir).filter((name) => /^(licen[cs]e|copying|notice|unlicense)/i.test(name) && !/\.(html|rs|spdx)$/i.test(name)).sort()
  const free = /MIT/.test(license) && !/AND/.test(license) ? files.filter((name) => /MIT/i.test(name)) : []
  return (free.length ? free : files).flatMap((name) => {
    try {
      return [readFileSync(join(dir, name), 'utf8').replaceAll('\r\n', '\n').trim()]
    } catch {
      return [] // una cartella di licenze
    }
  })
}

const packages = [{ name: 'Libreria standard di Rust', version: '', license: 'MIT OR Apache-2.0', url: 'https://github.com/rust-lang/rust', found: [mit('The Rust Project Contributors')] }]

const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')).packages
for (const [dir, { dev, version, license }] of Object.entries(lock)) {
  if (dir && !dev) packages.push({ name: dir.replace('node_modules/', ''), version, license, url: `https://www.npmjs.com/package/${dir.replace('node_modules/', '')}`, found: texts(dir, license) })
}

const shipped = new Set(cargo('tree', '--target', TARGET, '-e', 'normal', '--prefix', 'none', '-f', '{p}').split('\n').map((line) => line.split(' ').slice(0, 2).join(' ')))
const crates = JSON.parse(cargo('metadata', '--format-version', '1', '--filter-platform', TARGET)).packages
  .filter(({ name, version, source }) => source && shipped.has(`${name} v${version}`))
for (const { name, version, license, manifest_path: manifest, authors, repository } of crates) {
  const url = /MPL/.test(license) ? `https://crates.io/crates/${name}/${version}` : repository ?? `https://crates.io/crates/${name}`
  packages.push({ name, version, license, url, authors, found: texts(dirname(manifest), license) })
}

// Alcuni pacchetti non portano il testo con sé: vale quello della stessa licenza, con i loro autori.
const twin = { 'alloc-stdlib': 'alloc-no-stdlib', selectors: 'cssparser' }
for (const item of packages) {
  if (item.found.length) continue
  if (twin[item.name]) item.found = packages.find(({ name }) => name === twin[item.name]).found
  else if (/MIT/.test(item.license)) item.found = [mit(item.authors?.map((who) => who.replace(/ <.*/, '')).join(', ') || `gli autori di ${item.name}`)]
  if (!item.found?.length) throw new Error(`${item.name}: manca il testo della licenza ${item.license}`)
}

const groups = new Map()
for (const item of packages) for (const text of item.found) groups.set(text, [...(groups.get(text) ?? []), item])
const line = '='.repeat(80)
const body = [...groups].map(([text, items]) => `${line}\n${items.map(({ name, version, license, url }) => `${name} ${version} (${license})\n  ${url}`).join('\n')}\n\n${text}\n`)
writeFileSync('LICENZE-TERZI.txt', `Fold School contiene i componenti elencati qui sotto, ognuno con la sua licenza.
Quelli con licenza MPL-2.0 non sono stati modificati: il sorgente è all'indirizzo indicato.

${body.join('\n')}`)
console.log(`${packages.length} componenti, ${groups.size} testi`)
