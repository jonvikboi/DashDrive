// Bake the supplied multi-vehicle scene once. Run with Node 24 and the original scene.glb.
// Keep positions in the source's Z-up space until the doors and tyres have been fitted.
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import * as T from 'three'
import { fleet } from '../src/fleet.ts'
import { addLights } from './vehicle-lamps.mjs'

if (!process.argv[2]) throw new Error('Usage: node tools/prepare-fleet.mjs path/to/scene.glb')
const file = await readFile(process.argv[2])
const sha256 = createHash('sha256').update(file).digest('hex')
assert.equal(
  sha256,
  'a68bec5f4d941a32b3b320fa71c77bbd2cc047d7b4375ecaca3187d3e92a3495',
  'Expected the six-vehicle scene.glb. Component and window indices are specific to that mesh.',
)
const size = file.readUInt32LE(12)
const source = JSON.parse(file.toString('utf8', 20, 20 + size))
function bytes(id) {
  const view = source.bufferViews[id]
  const start = 28 + size + view.byteOffset
  return file.subarray(start, start + view.byteLength)
}
function attribute(i) {
  const a = source.accessors[i]
  const b = bytes(a.bufferView)
  const Type = a.componentType === 5125 ? Uint32Array : Float32Array
  return new Type(b.buffer, b.byteOffset, b.length / 4)
}

// Mesh indices, chassis centreline, front-to-rear axle stations. The box and cab,
// transit coach and its trim, and tractor and semi-trailer each use two atlases.
const sources = {
  Sedan: [[7], -7.29514, [4.2116, 2.7584]],
  Police: [[3], -9.3737, [4.12946, 2.4031]],
  Ambulance: [[1], -11.35648, [4.29887, 2.26214]],
  BoxTruck: [[4, 2], -5.32512, [0.2762, -2.3856]],
  Bus: [[6, 8], -3.51347, [-0.33191, -3.23802]],
  Semi: [[5, 0], -1.43515, [4.35056, 1.69264, 1.05803, -3.07872, -3.75782]],
}

// Identify connected components, welding only for analysis so UV and normal seams survive.
function islands(positions, indices) {
  const parent = positions.map((_, i) => i)
  function root(i) {
    while (i !== parent[i]) i = parent[i] = parent[parent[i]]
    return i
  }
  const shared = new Map()
  positions.forEach((v, i) => {
    const key = v
      .toArray()
      .map(f => f.toFixed(5))
      .join(',')
    if (shared.has(key)) parent[i] = shared.get(key)
    else shared.set(key, i)
  })
  for (let i = 0; i < indices.length; i += 3) {
    for (let j = 1; j <= 2; j++) parent[root(indices[i + j])] = root(indices[i])
  }
  const groups = new Map()
  for (let i = 0; i < positions.length; i++) {
    const id = root(i)
    if (!groups.has(id)) groups.set(id, [])
    groups.get(id).push(i)
  }
  return [...groups.values()]
}

function closeDoors(groups, positions, normals) {
  // Each leaf includes both handles and the window trim. Rotate around the
  // corresponding vertical hinge, then seat the skin just outside the rebate.
  function shut(parts, angle, targetX, targetY) {
    const cos = Math.cos(angle),
      sin = Math.sin(angle)
    const rotate = v => v.set(cos * v.x - sin * v.y, sin * v.x + cos * v.y, v.z)
    const panel = groups[parts[0]]
    const center = new T.Box3()
      .setFromPoints(panel.map(i => rotate(positions[i].clone())))
      .getCenter(new T.Vector3())
    const offset = new T.Vector3(targetX - center.x, targetY - center.y, 0)
    for (const part of parts)
      for (const i of groups[part]) {
        const p = rotate(positions[i]).add(offset)
        // Leave a narrow centre seam rather than interpenetrating rear leaves.
        // The side skin has a slightly wider return than the inner door frame.
        if (parts[0] === 73) p.y = targetY + (p.y - targetY) * 1.021
        else p.x = targetX + (p.x - targetX) * 0.975
        rotate(normals[i])
      }
  }
  const rear = Math.atan2(0.31362, -0.25691)
  shut([100, 12, 91, 95], rear, -11.561, 1.288)
  shut([125, 34, 102, 113], -rear, -11.152, 1.288)
  shut([73, 25, 104, 107], -Math.PI / 2 - Math.atan2(0.38401, 0.36761), -10.685, 3.0253)
}

function readPart(id) {
  const { attributes, indices, material } = source.meshes[id].primitives[0]
  const coords = attribute(attributes.POSITION)
  const n = attribute(attributes.NORMAL)
  const uv = attribute(attributes.TEXCOORD_0)
  const faces = attribute(indices)
  const positions = [],
    normals = []
  for (let i = 0; i < coords.length; i += 3) {
    positions.push(new T.Vector3().fromArray(coords, i))
    normals.push(new T.Vector3().fromArray(n, i))
  }
  const groups = islands(positions, faces)
  if (id === 1) closeDoors(groups, positions, normals)
  const tex = source.materials[material].pbrMetallicRoughness.baseColorTexture.index
  const image = bytes(source.images[source.textures[tex].source].bufferView)
  return { id, positions, normals, faces, uv, groups, image }
}

// The passenger cars in this export have empty openings. Trace the actual
// frame vertices so the tinted windows follow the curve of each roof.
function fitWindows(name, points, vertex, indices) {
  function pane(rim) {
    const vs = rim.map(i => points[i])
    const middle = vs.reduce((sum, p) => sum.add(p), new T.Vector3()).divideScalar(vs.length)
    const normal = new T.Vector3()
    const direction = vs.map(v => v.clone().sub(middle))
    direction.forEach((v, i) => normal.add(new T.Vector3().crossVectors(v, direction[(i + 1) % vs.length])))
    normal.normalize()
    const c = vertex(middle, normal, 2)
    vs.forEach((p, i) => {
      const n = normal.clone().addScaledVector(direction[i], 0.09).normalize()
      vertex(p, n, 2)
      indices.push(c, c + i + 1, c + ((i + 1) % vs.length) + 1)
    })
  }
  if (name === 'Sedan') {
    pane([
      2249, 2583, 2580, 2579, 2577, 2575, 2573, 2570, 2568, 2566, 2253, 2255, 2257, 2259, 2261, 2263, 2265,
      2266, 2232, 2234, 2237, 2239, 2241, 2243, 2245, 2247,
    ])
    pane([
      1944, 3631, 3629, 3628, 3626, 3624, 3623, 3621, 1887, 1888, 1902, 1904, 1906, 3011, 3012, 3013, 3025,
      3026, 3028, 3029, 1930, 1931, 1946, 1947, 1948, 1942, 1943,
    ])
    pane([3207, 3108, 3105, 3199, 3201, 3203, 3227, 3229, 3231, 3208])
    pane([1032, 3150, 3151, 3153, 3155, 3157, 3110, 1029, 1030])
    pane([945, 928, 929, 941, 943])
    pane([2371, 2542, 2540, 2536, 2176, 2179, 2181, 1985, 1982, 2368])
    pane([2001, 478, 479, 481, 1978, 2008, 2006, 2004, 2000])
    pane([727, 2407, 732, 730, 726])
  }
  if (name === 'Police') {
    pane([
      2078, 2079, 2075, 2076, 2072, 2068, 2069, 2067, 2062, 2059, 2060, 2580, 2578, 2582, 2583, 2584, 2585,
      2586,
    ])
    pane([1127, 376, 2912, 1195, 1196, 1199, 1200, 429, 424, 399, 1132, 1131, 1128])
    pane([258, 251, 2634, 2632, 2630, 731, 2628, 2625, 2078, 374])
    pane([289, 282, 2656, 2654, 2652, 1205, 2650, 2648, 2060, 4510])
  }
}

// Self-contained glTF 2.0. One indexed draw and one WebP atlas per vehicle.
// _RIG stores surface kind, axle (or lens U), trailer flag and lens V.
const extension = 'EXT_texture_webp'
const gltf = {
  asset: {
    version: '2.0',
    generator: 'DashDrive fleet preparation',
    extras: { source: 'scene.glb', sha256 },
  },
  extensionsUsed: [extension, 'KHR_mesh_quantization'],
  extensionsRequired: [extension, 'KHR_mesh_quantization'],
  scene: 0,
  scenes: [{ nodes: [] }],
  nodes: [],
  meshes: [],
  materials: [],
  images: [],
  textures: [],
  samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
  buffers: [{ byteLength: 0 }],
  bufferViews: [],
  accessors: [],
}
const chunks = []
function append(data, meta = {}) {
  const chunk = Buffer.from(data.buffer, data.byteOffset, data.byteLength)
  const byteOffset = gltf.buffers[0].byteLength
  const padding = Buffer.alloc((4 - (chunk.length % 4)) % 4)
  chunks.push(chunk, padding)
  gltf.buffers[0].byteLength += chunk.length + padding.length
  return gltf.bufferViews.push({ buffer: 0, byteOffset, byteLength: chunk.length, ...meta }) - 1
}
function accessor(data, type, count, properties = {}, view = {}) {
  const bufferView = append(data, { target: type === 'SCALAR' ? 34963 : 34962, ...view })
  const componentType =
    data instanceof Float32Array
      ? 5126
      : data instanceof Uint16Array
        ? 5123
        : data instanceof Int8Array
          ? 5120
          : 5121
  return gltf.accessors.push({ bufferView, type, count, componentType, ...properties }) - 1
}

async function prepare({ name, length }) {
  const [ids, xCenter, stations] = sources[name]
  const parts = ids.map(readPart)
  const textures = await Promise.all(parts.map(part => sharp(part.image).metadata()))
  const atlasHeight = textures.reduce((sum, m) => sum + m.height, 0)
  const layers = textures.map((m, i) => ({ input: parts[i].image, top: i ? textures[0].height : 0, left: 0 }))
  const bounds = new T.Box3()
  for (const part of parts) for (const v of part.positions) bounds.expandByPoint(v)
  const mid = (bounds.min.y + bounds.max.y) / 2
  const scale = length / (bounds.max.y - bounds.min.y)
  const height = z => (z - bounds.min.z) * scale
  const longitudinal = y => (y - mid) * scale
  const toLocal = v => new T.Vector3((xCenter - v.x) * scale, height(v.z), longitudinal(v.y))
  const position = [],
    normal = [],
    uv = [],
    rig = [],
    indices = []
  const axles = stations.map(y => [0, longitudinal(y), 0])
  function vertex(p, n, kind = 0, u = 0, v = 0, moving = 0, trailer = 0, cell = 0) {
    const i = position.length / 3
    position.push(...p.toArray())
    normal.push(...n.toArray().map(x => Math.round(127 * x)), 0)
    uv.push(u, v)
    rig.push(kind, moving, trailer, cell)
    return i
  }
  for (const [layer, part] of parts.entries()) {
    const trailer = +(part.id === 0)
    const first = position.length / 3
    const joints = new Uint8Array(part.positions.length)
    const kinds = new Uint8Array(part.positions.length)
    // All wheels are separate islands. Use their centres, including the inner
    // tyres of a dual pair, rather than guessing axes from the body length.
    for (const [id, group] of part.groups.entries()) {
      const box = new T.Box3().setFromPoints(group.map(i => part.positions[i]))
      const c = box.getCenter(new T.Vector3()),
        size = box.getSize(new T.Vector3())
      const axle = stations.findIndex(y => Math.abs(c.y - y) < 0.024)
      const outer = Math.abs(c.x - xCenter)
      const tyre = box.min.z < 1.56 && size.z > 0.28 && size.y > 0.29
      if (axle >= 0 && outer > 0.375 && c.z < 1.88 && size.x < 0.33 && (tyre || size.y < 0.34)) {
        for (const i of group) {
          joints[i] = axle + 1
          // Round off tyres that were flattened for the static scene.
          if (tyre) {
            const p = part.positions[i]
            p.y = stations[axle] + ((p.y - c.y) * size.z) / size.y
            p.z -= box.min.z - bounds.min.z
          }
        }
        if (tyre) {
          axles[axle][0] = Math.max(axles[axle][0], (size.z * scale) / 2)
          axles[axle][2] = Math.max(axles[axle][2], outer * scale)
        }
      }
      if (name === 'Sedan' && [4, 10, 11].includes(id)) for (const i of group) kinds[i] = 1
    }
    const points = part.positions.map(toLocal)
    for (const [i, p] of points.entries()) {
      const n = part.normals[i]
      const texY = part.uv[2 * i + 1] - (trailer ? 1 : 0)
      vertex(
        p,
        new T.Vector3(-n.x, n.z, n.y),
        kinds[i],
        part.uv[2 * i],
        (texY * textures[layer].height + layers[layer].top) / atlasHeight,
        joints[i],
        trailer,
      )
    }
    for (const i of part.faces) indices.push(first + i)
    fitWindows(name, points, vertex, indices)
  }
  for (const axle of axles) assert.ok(axle[0] > 0.24 && axle[2] > 0.6, name + ' missing wheel')
  const hitch = name === 'Semi' ? longitudinal(1.375) : 0
  const extras = {
    axles,
    hitch,
    ...addLights({ name, position, uv, indices, vertex, scale, longitudinal, height }),
  }
  const count = position.length / 3
  const { min, max } = new T.Box3().setFromBufferAttribute(new T.Float32BufferAttribute(position, 3))
  assert.ok(count < 65536 && position.every(Number.isFinite))
  assert.ok(Math.abs(min.y) < 0.002 && Math.abs(max.z - min.z - length) < 0.02)
  const uvAttr =
    name === 'Police'
      ? accessor(new Float32Array(uv), 'VEC2', count)
      : accessor(
          Uint16Array.from(uv, x => Math.round(Math.max(0, Math.min(1, x)) * 65535)),
          'VEC2',
          count,
          { normalized: true },
        )
  const attributes = {
    POSITION: accessor(new Float32Array(position), 'VEC3', count, { min: min.toArray(), max: max.toArray() }),
    NORMAL: accessor(new Int8Array(normal), 'VEC3', count, { normalized: true }, { byteStride: 4 }),
    TEXCOORD_0: uvAttr,
    _RIG: accessor(new Uint8Array(rig), 'VEC4', count),
  }
  const atlas = await sharp({
    create: { width: textures[0].width, height: atlasHeight, channels: 3, background: 'black' },
  })
    .composite(layers)
    .webp({ quality: 88, effort: 5 })
    .toBuffer()
  const image = gltf.images.push({ mimeType: 'image/webp', bufferView: append(atlas) }) - 1
  const index = gltf.textures.push({ sampler: 0, extensions: { [extension]: { source: image } } }) - 1
  const material =
    gltf.materials.push({
      name: name + 'Paint',
      doubleSided: true,
      pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.52, baseColorTexture: { index } },
    }) - 1
  const mesh =
    gltf.meshes.push({
      name,
      primitives: [
        { attributes, material, indices: accessor(new Uint16Array(indices), 'SCALAR', indices.length) },
      ],
    }) - 1
  gltf.scenes[0].nodes.push(gltf.nodes.push({ name, mesh, extras }) - 1)
  console.log(name, count, 'vertices', indices.length / 3, 'triangles', atlas.length, 'texture bytes')
}

for (const spec of fleet) await prepare(spec)
const json = Buffer.from(JSON.stringify(gltf))
const header = Buffer.alloc(20)
const padded = Buffer.alloc((json.length + 3) & ~3, 32)
json.copy(padded)
const binary = Buffer.concat(chunks)
header.write('glTF')
header.writeUInt32LE(2, 4)
header.writeUInt32LE(28 + padded.length + binary.length, 8)
header.writeUInt32LE(padded.length, 12)
header.write('JSON', 16)
const bin = Buffer.alloc(8)
bin.writeUInt32LE(binary.length)
bin.write('BIN', 4)
const output = Buffer.concat([header, padded, bin, binary])
await writeFile('public/forest/fleet.glb', output)
console.log('fleet.glb', output.length, 'bytes')
