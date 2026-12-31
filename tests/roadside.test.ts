import test from 'node:test'
import assert from 'node:assert/strict'
import { island, roadHalfWidth, wrapAngle } from '../src/island'
import { StreetModels } from '../src/street-models'
import { overlaps, roadsideAt } from '../src/roadside'
import { point, road, SEG } from '../src/route'
import { idle, Simulation } from '../src/sim'

const w = island()
test('roadside models and collision footprints leave every lane and trail open', () => {
  const types = new Set(w.fixtures.map(f => f.kind))
  for (const k of [
    'lamp',
    'shelter',
    'limit',
    'pole',
    'lookout',
    'board',
    'rail',
    'works',
    'trail',
    'guide',
    'chevron',
  ] as const)
    assert.ok(types.has(k))
  for (const f of w.fixtures) {
    assert.ok(w.blocked(f, 0.1))
    assert.ok(!overlaps(f, f, 1, f.y + f.height + 0.1))
    const clear = w.destination(f)
    assert.ok(clear && !w.blocked(clear, 1.6))
    const model = new StreetModels()
    model.add(f)
    assert.ok(model.vertices.length > 0)
    for (let i = 0; i < model.vertices.length; i += 3) {
      const p = { x: model.vertices[i], z: model.vertices[i + 2] }
      // The streetlamp arms and utility wires may extend over lanes, with
      // enough clearance for the tallest truck plus additional headroom.
      if (model.vertices[i + 1] - w.height(p) > 4.6) continue
      const hit = w.nearest(p)
      assert.ok(hit.distance > roadHalfWidth(hit.track) + 0.35, f.kind + ' at ' + f.track + '/' + f.s)
    }
    for (const u of [-f.length, 0, f.length]) {
      const t = w.tracks[f.track],
        shoulder = point(w.frame(f.s + u, t), f.side * roadHalfWidth(t))
      assert.ok(!overlaps(f, shoulder, 0.35))
    }
  }
})

test('a roadside post gives real impact feedback and cuts boost', () => {
  const s = new Simulation()
  s.selectRoute('island')
  const f = w.fixtures.find(f => f.kind === 'lamp' && f.track === 0)!
  const p = point(w.frame(f.s), f.side * 2)
  assert.ok(s.teleport(p))
  s.heading += wrapAngle(Math.atan2(f.x - p.x, p.z - f.z) - s.bearing)
  s.speed = 17
  s.traffic.density = s.outbound.density = 0
  s.traffic.cars.length = s.outbound.cars.length = 0
  const command = { ...idle(), nitro: true }
  for (let i = 0; i < 50 && !s.impact; i++) s.step(1 / 120, command)
  assert.ok(s.impact > 0 && s.shake > 0)
  assert.ok(!overlaps(f, s.pos, 0.95) && !s.boosting && !s.cruise)
})

test('clipping a cone gives a single knock, leaves it on its side and keeps the barrier solid', () => {
  const s = new Simulation()
  s.selectRoute('island')
  const cone = s.cones.items.find(c => c.site.track === 0 && c.site.side < 0)!
  for (const c of s.cones.items) {
    const hit = w.nearest(c)
    assert.ok(hit.distance > roadHalfWidth(hit.track) + 0.5)
  }
  const site = cone.site
  const launch = (u: number, target: { x: number; z: number }) => {
    const p = point(w.frame(site.s + u), 0)
    assert.ok(s.teleport(p))
    s.traffic.density = s.outbound.density = 0
    s.traffic.cars.length = s.outbound.cars.length = 0
    s.speed = 22
    s.heading += wrapAngle(Math.atan2(target.x - p.x, p.z - target.z) - s.bearing)
    for (let i = 0; i < 40; i++) s.step(1 / 120, idle())
  }
  const before = { x: cone.x, z: cone.z }
  launch(-4.5, cone)
  assert.ok(cone.moving && cone.tilt > 0)
  assert.ok(s.speed > 20 && !s.impact)
  assert.equal(s.suspension.hits.filter(h => h.kind === 'cone').length, 1)
  launch(0, site)
  assert.ok(s.speed < 10 && s.impact > 0)
  for (let i = 0; i < 500; i++) s.step(1 / 120, idle())
  assert.ok(!cone.moving && cone.tilt > Math.PI / 2)
  assert.ok(Math.hypot(cone.x - before.x, cone.z - before.z) > 2)
})

test('endless roads recreate the same furniture after streaming across sections', () => {
  for (const route of ['forest', 'canyon', 'coast', 'trip'] as const) {
    const first = roadsideAt(0, route)
    let count = 0
    for (let start = 0; start < SEG * 150; start += SEG) {
      const f = roadsideAt(start, route)
      if (!f) continue
      count++
      assert.ok(overlaps(f, f, 0))
      const lane = point(road(f.s, route), 3 * f.side)
      assert.ok(!overlaps(f, lane, 1))
    }
    assert.ok(count > 10)
    assert.deepEqual(roadsideAt(0, route), first)
  }
})
