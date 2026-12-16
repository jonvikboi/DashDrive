import assert from 'node:assert/strict'
import test from 'node:test'
import {
  biome,
  road,
  ROUTES,
  SEG,
  LANE,
  LEG,
  BAY_END,
  BAY_APRON,
  bayOffset,
  smooth,
  type Route,
} from '../src/route'
import { landscape, SPAN, verge } from '../src/landscape'
import { bathymetry, skerries, shoreline } from '../src/shore'
import { Simulation, idle } from '../src/sim'

test('the trip blends all three landscapes continuously and repeats on new terrain', () => {
  for (let leg = -3; leg <= 9; leg++) {
    const s = leg * LEG
    const b = biome(s, 'trip')
    assert.equal(b[(['forest', 'canyon', 'coast'] as const)[(leg + 3) % 3]], 1)
    for (const join of [s - 640, s - 128]) {
      const a = road(join - 0.001),
        b = road(join + 0.001)
      assert.ok(Math.abs(a.grade - b.grade) < 0.0001)
      assert.ok(Math.abs(a.curve - b.curve) < 0.0001)
      assert.ok(Math.abs(a.yaw - b.yaw) < 0.0001)
    }
  }
  for (let s = -300; s < 20000; s += 3) {
    const b = biome(s)
    assert.ok(Math.abs(b.forest + b.canyon + b.coast - 1) < 1e-7)
    if (b.coast === 1) assert.ok(road(s).y > 2.65)
    for (const r of ['forest', 'coast', 'canyon'] as const) assert.equal(biome(s, r)[r], 1)
  }
  assert.notEqual(road(0).x, road(3 * LEG).x)
})
test('manual selection changes the current road without changing weather, time, or trip distance', () => {
  const s = new Simulation()
  s.hour = 12
  s.cycle = false
  s.events.start(0, 'Rain shower')
  s.holdSpeed()
  for (const r of ['canyon', 'coast', 'forest', 'trip'] as const) {
    const dist = s.distance
    s.selectRoute(r)
    assert.equal(s.s, 0)
    assert.equal(s.lateral, LANE)
    assert.equal(s.distance, dist)
    assert.equal(s.frame.route, r)
    assert.equal(s.events.kind, 'Rain shower')
    const input = idle()
    for (let i = 0; i < 1800; i++) s.step(1 / 120, input)
    assert.equal(s.hour, 12)
    assert.ok(s.distance > dist + 180 && s.cruise)
    assert.ok(Math.abs(s.lateral - LANE) < 0.25 && s.impact === 0)
  }
})
test('cruise keeps the set speed but can safely join a tighter road at speed', () => {
  for (const route of ['forest', 'trip', 'coast'] as const) {
    const s = new Simulation()
    s.selectRoute('canyon')
    s.speed = 200 / 3.6
    s.gear = 6
    s.events.wet = 1
    s.holdSpeed()
    s.selectRoute(route)
    assert.equal(s.cruiseKmh, 200)
    const input = idle()
    for (let i = 0; i < 2400; i++) {
      s.step(1 / 120, input)
      assert.ok(s.cruise && Math.abs(s.lateral - LANE) < 1, route)
    }
    s.holdSpeed()
    s.speed = 50
    s.selectRoute('canyon')
    assert.equal(s.speed, 50)
  }
})
test('road and shoulder seam vertices coincide on both sides of the floating origin', () => {
  for (const route of ROUTES) {
    const base = route === 'trip' ? 3584 : 0
    const a = landscape(base, route),
      b = landscape(base + SPAN, route)
    for (const [i, width] of [
      [0, 3],
      [1, verge.length],
    ]) {
      const s = a.surfaces[i].position
      const t = b.surfaces[i].position
      for (let j = 0; j < width * 3; j++) {
        const correction = j % 3 === 2 ? SPAN : 0
        assert.ok(Math.abs(s[s.length - width * 3 + j] + correction - t[j]) < 0.00009)
      }
    }
  }
})
test('the distant cliff meshes never cross or overhang the drivable corridor', () => {
  function check(base: number, route: Route) {
    const tile = landscape(base, route)
    const ridge = tile.surfaces[3]
    if (!ridge) return
    const cache = new Map<number, number>()
    const p = ridge.position
    const side = new Int8Array(p.length / 3)
    for (let i = 0; i < p.length; i += 3) {
      const s = Math.round(base - p[i + 2])
      let center = cache.get(s)
      if (center === undefined) {
        center = road(s, route).x
        cache.set(s, center)
      }
      const d = p[i] - center
      assert.ok(Number.isFinite(p[i + 1]) && Math.abs(d) > 10, 'Ridge over road at ' + s + ' in ' + route)
      side[i / 3] = Math.sign(d)
    }
    const a = ridge.index
    for (let i = 0; i < a.length; i += 3) {
      if (side[a[i]] !== side[a[i + 1]] || side[a[i]] !== side[a[i + 2]])
        assert.fail('Formation spans road in block ' + base)
    }
  }
  for (const r of ['trip', 'canyon', 'coast'] as const) {
    for (let block = -1; block <= 14; block++) check(block * SPAN, r)
  }
})
test('coastal waves see the same skerries and depth on both sides of a rebase', () => {
  const a = new Uint8Array(512 * 1024)
  const b = new Uint8Array(a.length)
  bathymetry(a, 0, 'coast')
  bathymetry(b, 256, 'coast')
  assert.deepEqual(a.subarray(256 * 512), b.subarray(0, 768 * 512))
  for (let s = 0; s <= 512; s += SEG) {
    const edge = shoreline(s, 'coast')
    assert.ok(edge < road(s, 'coast').x - 6)
    const stones = skerries(s * 2, 'coast')
    assert.ok(stones.length >= 10)
    for (const stone of stones) assert.ok(Number.isFinite(stone.height) && stone.height > 0)
  }
})
test('a fixed sea level under the islands stays below the road on later laps', () => {
  for (let lap = -4; lap <= 16; lap++) {
    const at = lap * 3 * LEG
    for (let s = at + 3400; s < at + 6100; s += 2) {
      const d = Math.abs(bayOffset(s))
      const sea = -38 * smooth(BAY_END, BAY_END + BAY_APRON, d)
      const r = road(s)
      if (r.region.coast >= 0.5) assert.equal(Math.abs(sea), 0)
      assert.ok(r.y - sea > 2.6, 'water reaches pavement at ' + s)
      const origin = Math.floor(s / 256) * 256
      assert.equal(bayOffset(origin) - (origin - s), bayOffset(s))
    }
  }
})
