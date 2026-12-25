import test from 'node:test'
import assert from 'node:assert/strict'
import { resize } from '../src/bots/profiles.ts'
import { allCombos } from '../src/math/equity.ts'
import { handName, openRange } from '../src/strategy/ranges.ts'

test('allargare o stringere un range non divide mai una mano secondo i semi, e gli assi restano', () => {
  const total = Map.groupBy(allCombos([]), handName)
  for (const range of [openRange(3, 0, 6)!.range, openRange(0, 0, 6)!.range]) {
    for (let percent = 0; percent <= 60; percent += 0.1) {
      const names = Map.groupBy(resize(range, percent), handName)
      assert.equal(names.get('AA')?.length, 6)
      for (const [name, combos] of names) assert.equal(combos.length, total.get(name)!.length, `${name} al ${percent.toFixed(1)}%`)
    }
  }
})
