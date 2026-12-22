import test from 'node:test'
import assert from 'node:assert/strict'
import { decoration } from '../src/decor'
import { Finish as F } from '../src/details'
import { residence, LOT_LIGHTS } from '../src/houses'
import { BLOCK, plotAt } from '../src/plots'
import { SEG } from '../src/route'

function finishes(mesh: ReturnType<typeof residence>) {
  const kinds = new Set<number>()
  for (let i = 0; i < mesh.color.length; i += 3) kinds.add(Math.floor(mesh.color[i]))
  return kinds
}

test('the saved choice and road link use the same three decor modes', () => {
  assert.equal(decoration(1), decoration('christmas'))
  assert.equal(decoration(2), decoration('halloween'))
  assert.equal(decoration('christmas'), 1)
  assert.equal(decoration('halloween'), 2)
  for (const bad of [0, 'off', -1, 3, 1.5, 'both', null, undefined, false]) assert.equal(decoration(bad), 0)
})

test('switching displays preserves the address, day-to-day fixtures and pool on every route', () => {
  const winter = [F.fir, F.star, F.bauble, F.candy, F.gift, F.ribbon, F.frost, F.needles]
  const fall = [F.pumpkin, F.cobweb, F.shroud, F.headstone]
  const styles = new Set<string>()
  for (const route of ['forest', 'canyon', 'coast'] as const)
    for (let i = 0; i < 8; i++)
      for (const side of [-1, 1]) {
        const lot = plotAt(i * BLOCK, side, route)
        if (!lot) continue
        styles.add(route + (lot.pool ? ' pool' : ''))
        const base = Math.floor(lot.frame.s / SEG) * SEG
        const plain = residence(lot, base)
        assert.ok(!('bulbs' in plain))
        const baseKinds = finishes(plain)
        assert.ok(![...winter, ...fall].some(k => baseKinds.has(k)))
        for (const mode of [1, 2] as const) {
          const m = residence(lot, base, mode)
          const kinds = finishes(m)
          assert.ok((mode === 1 ? winter : fall).every(k => kinds.has(k)))
          assert.ok(!(mode === 1 ? fall : winter).some(k => kinds.has(k)))
          for (const k of [F.paving, F.room, F.garage, F.pool, F.siding, F.picket, F.shingle])
            assert.equal(kinds.has(k), baseKinds.has(k))
          assert.ok(m.index.length < 65000 && m.index.every(i => i < m.position.length / 3))
          assert.ok(m.normal.every(Number.isFinite) && m.position.every(Number.isFinite))
          assert.ok(m.uv.every(Number.isFinite) && m.color.every(Number.isFinite))
          assert.equal(m.lamps.length, 4 * LOT_LIGHTS)
          assert.equal(m.lampColors.length, 3 * LOT_LIGHTS)
          assert.ok(m.lamps.every(Number.isFinite) && m.lampColors.every(Number.isFinite))
          assert.ok('bulbs' in m && m.bulbs instanceof Float32Array)
          const b = m.bulbs
          assert.ok(b.length > 250 * 8 && b.length < 1800 * 8 && b.length % 8 === 0)
          assert.ok(b.every(Number.isFinite))
          assert.ok(b.some((v, i) => i % 8 === 7 && v > 0))
          for (let j = 0; j < b.length; j += 8) {
            assert.ok(b[j + 6] > 0 && b[j + 6] < 0.3)
            assert.ok(b[j + 7] >= -1 && b[j + 7] <= 2 * Math.PI)
          }
        }
        assert.deepEqual(residence(lot, base, 0), plain)
      }
  assert.deepEqual(styles, new Set(['forest', 'canyon', 'coast', 'coast pool']))
})

test('ornaments regenerate and bulbs move with their own house on a world rebase', () => {
  const lot = plotAt(0, -1, 'forest')!
  for (const decor of [1, 2] as const) {
    const a = residence(lot, 0, decor)
    const b = residence(lot, 256, decor)
    assert.deepEqual(residence(lot, 0, decor), a)
    assert.ok('bulbs' in a && 'bulbs' in b)
    for (let i = 0; i < a.bulbs.length; i++)
      assert.ok(Math.abs(b.bulbs[i] - a.bulbs[i] - (i % 8 === 2 ? 256 : 0)) < 0.0001)
    for (let i = 0; i < a.lamps.length; i += 4)
      if (a.lamps[i + 3]) assert.ok(Math.abs(b.lamps[i + 2] - a.lamps[i + 2] - 256) < 0.0001)
  }
})
