import test from 'node:test'
import assert from 'node:assert/strict'
import { BLOCK, garden, guardrail, lotsInSection, plotAt } from '../src/plots'
import { LOT_LIGHTS, residence } from '../src/houses'
import { Finish } from '../src/details'
import { currentBiome, ground, point, road, ROUTES, SEG } from '../src/route'
import { dimensions, shipping, swell, INSHORE, SHIPPING, OUTER } from '../src/navigation'
import { skerries, stacks } from '../src/shore'

test('inland lots face both lanes, coastal lots only occupy the right bank and each address has one owner', () => {
  for (const route of ROUTES) {
    const sides = new Set<number>()
    const coastal = new Set<boolean>()
    let homes = 0
    for (let block = -20; block < 180; block++)
      for (const side of [-1, 1]) {
        const lot = plotAt(block * BLOCK, side, route)
        if (!lot) continue
        homes++
        const r = lot.frame
        const base = Math.floor(r.s / SEG) * SEG
        const owners = [base - SEG, base, base + SEG].flatMap(s => lotsInSection(s, route))
        assert.equal(
          owners.filter(candidate => candidate.seed === lot.seed && candidate.frame.s === r.s).length,
          1,
        )
        assert.equal(lot.coastal, currentBiome(r.region) === 'coast')
        if (lot.coastal) {
          assert.equal(side, 1)
          coastal.add(lot.pool)
        } else {
          sides.add(side)
          assert.equal(lot.pool, false)
        }
        for (let d = -4; d <= 4; d += 0.5) assert.ok(!guardrail(lot.driveS + d, side, route))
      }
    assert.ok(homes > 85 && homes < 300)
    if (route !== 'coast') assert.deepEqual(sides, new Set([-1, 1]))
    if (route === 'trip' || route === 'coast') assert.deepEqual(coastal, new Set([false, true]))
  }
})

test('a level building pad and a paved apron meet the actual banked road', () => {
  for (const route of ROUTES)
    for (let i = -4; i <= 35; i++)
      for (const side of [-1, 1]) {
        const lot = plotAt(i * BLOCK, side, route)
        if (!lot) continue
        const f = lot.frame
        for (let s = f.s - 26; s <= f.s + 26; s += 2) {
          const r = road(s, route)
          for (const depth of [4.04, 5, 5.7, 6.8, 8, 10, 14, 21, 30]) {
            const d = depth * side
            const h = ground(s, d, route)
            const { p, clear } = garden(r, d, h)
            const x = (p.x - f.x) * f.sin - (p.z + f.s) * f.cos
            const z = side * ((p.x - f.x) * f.cos + (p.z + f.s) * f.sin)
            if (depth === 4.04) assert.deepEqual(p, point(r, d, h))
            if (z >= 10 && z <= 25 && Math.abs(x) < lot.width) {
              assert.ok(clear)
              assert.ok(Math.abs(p.y - lot.y + 0.022) < 0.001)
            }
            if (depth >= 5 && z <= 8.88 && Math.abs(x - lot.drive) < lot.driveWidth * 0.44) {
              const curb = point(r, side * 4.25, 0.014)
              const v = side * ((curb.x - f.x) * f.cos + (curb.z + f.s) * f.sin)
              const apron = (curb.y * (8.9 - z) + (lot.y + 0.052) * (z - v)) / (8.9 - v)
              assert.ok(p.y < apron, 'grass must stay below the driveway')
            }
          }
        }
      }
})

test('facades vary between addresses and regenerate identically after eviction and reverse travel', () => {
  const silhouettes = new Set<number>()
  for (const route of ['forest', 'canyon', 'coast'] as const) {
    for (let i = 0; i < 10; i++)
      for (const side of [-1, 1]) {
        const lot = plotAt(i * BLOCK, side, route)
        if (!lot) continue
        const base = Math.floor(lot.frame.s / SEG) * SEG
        const shape = residence(lot, base)
        silhouettes.add(shape.index.length)
        assert.ok(shape.position.every(Number.isFinite) && shape.normal.every(Number.isFinite))
        assert.ok(shape.index.length < 18000)
        const kinds = new Set<number>()
        for (let k = 0; k < shape.color.length; k += 3) kinds.add(Math.floor(shape.color[k]))
        assert.ok(kinds.has(Finish.paving) && kinds.has(Finish.garage))
        assert.equal(kinds.has(Finish.picket), !lot.coastal)
        assert.equal(kinds.has(Finish.pool), lot.pool)
        assert.equal(shape.lamps.length, 4 * LOT_LIGHTS)
        assert.ok(shape.lamps.every(Number.isFinite))
        const power = shape.lamps.filter((_, i) => i % 4 === 3)
        assert.equal(
          power.some(value => value < 0),
          lot.pool,
        )
        assert.ok(power.filter(value => value > 0).length >= 4)
        assert.ok(kinds.has(Finish.light) && kinds.has(Finish.room))
        for (let j = 300; j > 198; j--) plotAt(j * BLOCK, side, route)
        const revisit = plotAt(lot.frame.s, side, route)!
        assert.deepEqual(revisit, lot)
        assert.deepEqual(residence(revisit, base), shape)
      }
  }
  assert.ok(silhouettes.size >= 11)
})

test('boat traffic is bounded, stays in water, and is continuous across floating origin changes', () => {
  for (const route of ['forest', 'canyon'] as const) assert.equal(shipping(0, route, 0, 0, 1200).length, 0)
  const seen = new Set<string>()
  for (const route of ['trip', 'coast'] as const)
    for (let s = -200; s < 12100; s += 41) {
      const t = s / 22.1
      const fleet = shipping(s, route, t, 0.7, 1045)
      assert.ok(fleet.length <= 6)
      for (const v of fleet) {
        seen.add(v.kind)
        assert.equal(currentBiome(road(v.s, route).region), 'coast')
        assert.ok(v.x < road(v.s, route).x - 43)
        assert.ok(Math.abs(Math.hypot(v.dx, v.dz) - 1) < 1e-6)
        assert.ok(Math.abs(v.roll) < 0.45 && Math.abs(v.pitch) < 0.45 && Math.abs(v.y) < 2.2)
        assert.ok(v.fade > 0 && v.fade <= 1)
      }
    }
  assert.deepEqual(seen, new Set(Object.keys(dimensions)))
  const left = shipping(256 - 1e-6, 'coast', 7, 0, 1045)
  const right = shipping(256 + 1e-6, 'coast', 7, 0, 1045)
  assert.ok(left.length && left.length === right.length)
  for (const [i, hull] of left.entries()) {
    assert.ok(Math.abs(hull.y - right[i].y) < 1e-6)
    assert.equal(hull.s, right[i].s)
    assert.equal(hull.x, right[i].x)
  }
  const at = shipping(0, 'coast', 0, 0, 1045)
  const later = shipping(0, 'coast', 1, 0, 1045)
  const boat = at.find(b => b.kind === 'runabout')!
  assert.ok(boat && at.some(b => b.kind === 'freighter'))
  assert.ok(Math.abs(boat.y - swell(boat.x, boat.s, 0, 0, Math.hypot(boat.x, boat.s))) < 0.16)
  const next = later.find(b => b.kind === boat.kind)!
  assert.ok(next.s > boat.s + 14 && Math.abs(next.y - boat.y) > 0.03)
  assert.notEqual(boat.pitch, next.pitch)
})

test('nearshore rocks, sea stacks and shipping traffic have separate lanes', () => {
  for (let block = -8; block <= 50; block++) {
    for (const rock of stacks(block * 512, 'coast')) {
      assert.ok(rock.x - rock.size * 1.6 > -SHIPPING + 16)
      for (let s = rock.s - rock.size; s <= rock.s + rock.size; s += 2)
        assert.ok(rock.x + rock.size * 1.35 < road(s, 'coast').x - OUTER - 4)
    }
    for (let j = 0; j < 8; j++)
      for (const rock of skerries(block * 512 + j * 64, 'coast')) {
        assert.ok(rock.x - rock.size > road(rock.s, 'coast').x - INSHORE + 8)
      }
  }
})
