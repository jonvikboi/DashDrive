import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  island,
  distance,
  landmarks,
  place,
  wrapAngle,
  propSpread,
  roadHalfWidth,
  roadInset,
  GROUND_INSET,
  STEP,
  COLS,
  WIDTH,
  HEIGHT,
} from '../src/island'
import { idle, Simulation } from '../src/sim'
import { LANE, road, point } from '../src/route'

const world = island()
function freeRoam() {
  const sim = new Simulation()
  sim.selectRoute('island')
  sim.traffic.density = 0
  sim.outbound.density = 0
  sim.traffic.cars.length = sim.outbound.cars.length = 0
  return sim
}
test('every paved street and dirt trail is reachable and clear of trees, houses and water', () => {
  const visited = new Set([0])
  for (const node of visited) for (const edge of world.nodes[node].links) visited.add(edge.to)
  assert.equal(visited.size, world.nodes.length)
  for (const t of world.tracks)
    for (const p of t.samples) {
      for (const d of [-2.7, 0, 2.7]) {
        assert.equal(world.blocked({ x: p.x + Math.cos(p.yaw) * d, z: p.z + Math.sin(p.yaw) * d }), false)
      }
    }
})
test('the whole model clears the verge, including crowns and rotated boulders', () => {
  for (const bin of world.tiles.values())
    for (const prop of bin) {
      const reach = propSpread(prop.kind, prop.seed, world.region(prop).canyon) * prop.size
      // Only use the spatial index near roads. The empty interior can be
      // several bins away and would require a full nearest-segment scan.
      const x = Math.round((prop.x + WIDTH / 2) / STEP),
        z = Math.round((prop.z + HEIGHT / 2) / STEP)
      if (world.clearance[z * COLS + x] > reach + 8) continue
      const hit = world.nearest(prop)
      assert.ok(hit.distance - reach > roadHalfWidth(hit.track) + 0.3, prop.kind + ' at ' + hit.s)
    }
})

test('terrain triangles stay below every road and trail, including the edges and junctions', () => {
  // Grid.row splits each terrain cell on the u=v diagonal. On the overlap
  // of two triangles the height difference is linear. Its extrema can only
  // occur at vertices and edge intersections, so check all three families
  // of grid lines along every road edge and grid points inside each face.
  type Vertex = { x: number; z: number; y: number }
  let gap = Infinity
  const terrain = world.terrain
  function check(x: number, z: number, y: number) {
    const i = Math.floor(x),
      j = Math.floor(z),
      k = i + j * COLS,
      u = x - i,
      v = z - j
    const ground =
      terrain[k] * (1 - Math.max(u, v)) +
      terrain[k + COLS + 1] * Math.min(u, v) +
      terrain[k + 1] * Math.max(0, u - v) +
      terrain[k + COLS] * Math.max(0, v - u)
    gap = Math.min(gap, y - ground + GROUND_INSET)
  }
  function edge(a: Vertex, b: Vertex) {
    check(a.x, a.z, a.y)
    const line = (start: number, end: number) => {
      for (let k = Math.ceil(Math.min(start, end)); k < Math.max(start, end); k++) {
        const t = (k - start) / (end - start)
        check(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, a.y + (b.y - a.y) * t)
      }
    }
    line(a.x, b.x)
    line(a.z, b.z)
    line(a.x - a.z, b.x - b.z)
  }
  function face(a: Vertex, b: Vertex, c: Vertex) {
    edge(a, b)
    edge(b, c)
    edge(c, a)
    const bx = b.x - a.x,
      bz = b.z - a.z,
      cx = c.x - a.x,
      cz = c.z - a.z
    const det = bx * cz - bz * cx
    for (let x = Math.ceil(Math.min(a.x, b.x, c.x)); x <= Math.max(a.x, b.x, c.x); x++)
      for (let z = Math.ceil(Math.min(a.z, b.z, c.z)); z <= Math.max(a.z, b.z, c.z); z++) {
        const u = ((x - a.x) * cz - (z - a.z) * cx) / det,
          v = (bx * (z - a.z) - bz * (x - a.x)) / det
        if (u >= 0 && v >= 0 && u + v <= 1) check(x, z, a.y + u * (b.y - a.y) + v * (c.y - a.y))
      }
  }
  for (const t of world.tracks) {
    let previous: Vertex[] | undefined
    const half = roadHalfWidth(t)
    for (const sample of t.samples) {
      const r = world.frame(sample.s, t)
      const row = [-half, -half * 0.5, 0, half * 0.5, half].map(d => {
        const p = point(r, d)
        return {
          x: (p.x + WIDTH / 2) / STEP,
          z: (p.z + HEIGHT / 2) / STEP,
          y: world.height(p) - roadInset(t),
        }
      })
      if (previous)
        for (let i = 0; i < 4; i++) {
          face(previous[i], previous[i + 1], row[i])
          face(previous[i + 1], row[i + 1], row[i])
        }
      previous = row
    }
  }
  assert.ok(gap > 0.005, 'minimum separation in metres: ' + gap)
})

test('route follows connected streets through junctions with an exact off-road endpoint', () => {
  const a = landmarks[0],
    b = place(1345, 901)
  const route = world.route(a, b)
  assert.ok(route.length > 300)
  assert.deepEqual(route[0], a)
  assert.deepEqual(route.at(-1), b)
  assert.ok(route.slice(1).every((p, i) => distance(p, route[i]) < 4))
  assert.ok(world.nearest(b).track.dirt)
  const off = world.destination(place(1330, 919))!
  assert.deepEqual(world.route(a, off).at(-1), off)
})
test('driving across the dirt verge preserves heading without the endless-road reset', () => {
  const sim = freeRoam()
  assert.ok(sim.teleport(place(1345, 901)))
  assert.equal(sim.surface, 'Dirt trail')
  const origin = sim.pos
  sim.heading += Math.PI / 2
  const yaw = sim.bearing
  for (let i = 0; i < 480; i++) {
    sim.step(1 / 120, { ...idle(), gas: 1 })
    assert.equal(sim.signalLost, false)
  }
  assert.ok(distance(origin, sim.pos) > 28)
  assert.ok(world.nearest(sim.pos).distance > 20)
  assert.ok(Math.abs(wrapAngle(sim.bearing - yaw)) < 1e-6)
  assert.ok(sim.roughness > 0.5)
  sim.recover()
  assert.ok(world.nearest(sim.pos).distance < 2.1)
  assert.equal(sim.kmh, 0)
})
test('teleport cancels cruise and momentum, rejects water and finds clear ground near a building', () => {
  const sim = freeRoam()
  sim.speed = 31
  sim.holdSpeed()
  const before = sim.pos
  assert.equal(sim.teleport(place(90, 90)), false)
  assert.deepEqual(sim.pos, before)
  const house = world.lots[0].center
  assert.ok(world.blocked(house))
  assert.ok(sim.teleport(house))
  assert.equal(sim.cruise, false)
  assert.equal(sim.speed, 0)
  assert.ok(distance(house, sim.pos) < 25)
  assert.equal(world.blocked(sim.pos), false)
  assert.equal(sim.pos.y, world.height(sim.pos))
  sim.selectRoute('trip')
  assert.equal(sim.teleport(landmarks[1]), false)
})
test('ring geometry is periodic and cruise steers through the lap boundary', () => {
  const len = world.tracks[0].length
  assert.ok(distance(road(-8, 'island'), road(len - 8, 'island')) < 1e-6)
  const sim = freeRoam()
  sim.holdSpeed()
  for (let i = 0; i < 38000; i++) sim.step(1 / 120, idle())
  assert.ok(sim.distance > len)
  assert.ok(Math.abs(sim.lateral - LANE) < 0.25)
  assert.ok(sim.cruise)
})
