import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { fleet, SEDAN, POLICE, AMBULANCE, BUS, SEMI, TrafficMix } from '../src/fleet'
import { placeVehicle } from '../src/vehicle'
import { responsePattern } from '../src/emergency'
import { LANE, random, road } from '../src/route'

// Inspect the shipped asset without requiring the original modelling file.
const file = readFileSync(new URL('../public/forest/fleet.glb', import.meta.url))
const size = file.readUInt32LE(12)
const gltf = JSON.parse(file.toString('utf8', 20, 20 + size))
function data(id: number) {
  const accessor = gltf.accessors[id]
  const view = gltf.bufferViews[accessor.bufferView]
  const offset = file.byteOffset + 28 + size + view.byteOffset
  const Type =
    accessor.componentType === 5126
      ? Float32Array
      : accessor.componentType === 5123
        ? Uint16Array
        : Uint8Array
  return new Type(file.buffer, offset, view.byteLength / Type.BYTES_PER_ELEMENT)
}

test('each traffic model has a single textured mesh, grounded wheels and working front and rear lights', () => {
  assert.equal(gltf.nodes.length, fleet.length)
  for (const [i, spec] of fleet.entries()) {
    const node = gltf.nodes[i],
      rig = node.extras
    assert.equal(node.name, spec.name)
    const primitives = gltf.meshes[node.mesh].primitives
    assert.equal(primitives.length, 1)
    const { attributes, material } = primitives[0]
    const p = gltf.accessors[attributes.POSITION]
    const texture = gltf.materials[material].pbrMetallicRoughness.baseColorTexture.index
    const image = gltf.textures[texture].extensions.EXT_texture_webp.source
    assert.equal(gltf.images[image].mimeType, 'image/webp')
    assert.equal(p.count, gltf.accessors[attributes._RIG].count)
    assert.ok(Math.abs(p.min[1]) < 0.003)
    assert.ok(Math.abs(p.max[2] - p.min[2] - spec.length) < 0.02)
    assert.equal(rig.axles.length, i === SEMI ? 5 : 2)
    const parts = data(attributes._RIG),
      pos = data(attributes.POSITION)
    let bumperWidth = 0
    const kinds = new Set<number>(),
      wheels = new Set<number>()
    for (let j = 0; j < p.count; j++) {
      const type = parts[j * 4]
      kinds.add(type)
      if (pos[j * 3 + 1] < 1.25) bumperWidth = Math.max(bumperWidth, 2 * Math.abs(pos[j * 3]))
      if (type === 0 && parts[j * 4 + 1] > 0 && pos[j * 3 + 1] < 0.02) wheels.add(parts[j * 4 + 1])
    }
    if (spec.heavy) assert.ok(Math.abs(bumperWidth - spec.width) < 0.04, spec.name)
    assert.equal(wheels.size, rig.axles.length, spec.name)
    assert.ok(kinds.has(14), spec.name + ' registration plate')
    assert.equal(kinds.has(15), i === BUS)
    assert.ok(
      [3, 4, 5, 6].every(k => kinds.has(k)),
      spec.name,
    )
    assert.equal(kinds.has(10) && kinds.has(11) && kinds.has(12), i === POLICE || i === AMBULANCE)
    assert.ok(rig.head[2] > 0 && rig.tail[2] < 0 && rig.frontSignal[2] > 0 && rig.rearSignal[2] < 0)
  }
})

test('both ambulance rear leaves and the passenger-side access door fill their frames', () => {
  const { attributes, indices } = gltf.meshes[gltf.nodes[AMBULANCE].mesh].primitives[0]
  const mesh = new T.BufferGeometry()
  mesh.setAttribute('position', new T.BufferAttribute(data(attributes.POSITION), 3))
  mesh.setIndex(new T.BufferAttribute(data(indices), 1))
  const body = new T.Mesh(mesh, new T.MeshBasicMaterial({ side: T.DoubleSide }))
  const ray = new T.Raycaster()
  const v = new T.Vector3()
  for (const y of [0.94, 1.37, 1.96, 2.14]) {
    for (const x of [-0.6, -0.27, 0.27, 0.6]) {
      ray.set(v.set(x, y, -5), new T.Vector3(0, 0, 1))
      const hit = ray.intersectObject(body)[0]
      assert.ok(hit && Math.abs(hit.point.z + 3.03) < 0.044, 'rear panel at ' + x + ',' + y)
    }
    for (const z of [-0.19, 0.18, 0.55]) {
      ray.set(v.set(-3, y, z), new T.Vector3(1, 0, 0))
      const hit = ray.intersectObject(body)[0]
      assert.ok(hit && Math.abs(hit.point.x + 1.26) < 0.05, 'side panel at ' + z + ',' + y)
    }
  }
  // Neither an open side door nor a rear door remains outside the box.
  const bounds = gltf.accessors[attributes.POSITION]
  assert.ok(bounds.max[0] - bounds.min[0] < 2.74)
})

test('semi turns at the coupling in both directions on a bend', () => {
  const car = new T.Group(),
    tow = new T.Matrix3()
  const rig = gltf.nodes[SEMI].extras
  const station = Array.from({ length: 300 }, (_, i) => i * 10).find(
    s => Math.abs(road(s, 'canyon').curve) > 0.006,
  )!
  assert.ok(Number.isFinite(station))
  for (const outgoing of [true, false]) {
    placeVehicle(car, rig, tow, station, outgoing ? LANE : -LANE, outgoing, 0, 'canyon')
    const local = new T.Vector3(0, 0, 1).applyMatrix3(tow)
    assert.ok(Math.abs(local.x) > 0.015 && Math.abs(local.x) < 0.28)
    assert.ok(Math.abs(tow.determinant() - 1) < 1e-6)
  }
})

test('each shuffled traffic mix includes the full fleet with mostly civilian cars', () => {
  const rng = random(15),
    mix = new TrafficMix()
  for (let i = 0; i < 10; i++) {
    const ids = Array.from({ length: 18 }, () => mix.pick(rng()))
    assert.equal(new Set(ids).size, fleet.length)
    assert.equal(ids.filter(id => id === SEDAN).length, 10)
    assert.equal(ids.filter(id => id === POLICE || id === AMBULANCE).length, 2)
  }
})

test('emergency flash patterns are phase-stable, distinct and have dark intervals', () => {
  for (const ambulance of [true, false]) {
    const period = ambulance ? 1.56 : 1.68
    const samples = Array.from({ length: 300 }, (_, i) => responsePattern(ambulance, (i * period) / 300))
    assert.ok(samples.every(frame => frame.every(value => value >= 0 && value <= 1)))
    assert.ok(samples.some(([r, b]) => r > 0.9 && b < 0.001))
    assert.ok(samples.some(([r, b]) => b > 0.9 && r < 0.001))
    assert.ok(samples.some(([, , white]) => white > 0.9))
    assert.equal(
      samples.some(([, , , amber]) => amber > 0.9),
      ambulance,
    )
    assert.ok(samples.some(frame => frame.every(v => v === 0)))
    const a = responsePattern(ambulance, 0.09),
      b = responsePattern(ambulance, period + 0.09)
    assert.ok(a.every((v, k) => Math.abs(v - b[k]) < 1e-6))
  }
})
