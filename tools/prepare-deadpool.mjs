// Convert the supplied static Sketchfab GLB to a small self-contained rig.
// Run with node tools/prepare-deadpool.mjs path/to/deadpool_pinball_bobblehead.glb
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import { bobblePreview } from './nod.js'

const src = await readFile(process.argv[2])
assert.equal(src.toString('ascii', 0, 4), 'glTF')
const source = JSON.parse(src.toString('utf8', 20, 20 + src.readUInt32LE(12)))
assert.equal(source.asset.extras.title, 'Deadpool Pinball Bobblehead')
const offset = 28 + src.readUInt32LE(12)
const buffer = id => {
  const v = source.bufferViews[id]
  const at = offset + (v.byteOffset || 0)
  return src.subarray(at, at + v.byteLength)
}
function attribute(index, dims) {
  const a = source.accessors[index]
  const bytes = buffer(a.bufferView)
  const Type = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType]
  return new Type(bytes.buffer, bytes.byteOffset + (a.byteOffset || 0), a.count * dims)
}

const parts = ['Deadpool_Base', 'Deadpool_Head'].map(name => ({
  name,
  position: [],
  normal: [],
  uv: [],
  spring: [],
  bone: [],
  indices: [],
}))
const pivot = [0.0245, -0.036, 0.365]
const size = 0.135
const scale = size / 0.703897
const joint = (pivot[2] + 0.000709) * scale
// Centres of the turns where the arm springs leave the sleeves. They are
// not symmetric on the source model. Use the observed offset on each side.
const sleeves = [
  [0.165, 0.011, 0.289],
  [-0.125, -0.009, 0.291],
]
const pivots = [
  [0, 0, 0],
  [0, joint, 0],
  ...sleeves.map(([x, y, z]) => [(pivot[0] - x) * scale, (z + 0.000709) * scale, (y - pivot[1]) * scale]),
]
function bend(amount) {
  const t = Math.min(1, Math.max(0, amount))
  return t * t * (3 - 2 * t)
}
for (const { primitives } of source.meshes) {
  const p = primitives[0]
  const position = attribute(p.attributes.POSITION, 3)
  const normal = attribute(p.attributes.NORMAL, 3)
  const uv = attribute(p.attributes.TEXCOORD_0, 2)
  const faces = attribute(p.indices, 1)
  const count = position.length / 3
  const parent = Array.from({ length: count }, (_, i) => i)
  function root(i) {
    while (i !== parent[i]) i = parent[i] = parent[parent[i]]
    return i
  }
  // Weld positions for connectivity only. Keep seams and original normals
  // separate in the exported mesh so the hand-painted eyes remain intact.
  const byPoint = new Map()
  for (let i = 0; i < count; i++) {
    const key = Array.from(position.subarray(i * 3, i * 3 + 3), x => Math.round(x * 1e5)).join(',')
    if (byPoint.has(key)) parent[i] = root(byPoint.get(key))
    else byPoint.set(key, i)
  }
  for (let i = 0; i < faces.length; i += 3) {
    for (let k = 1; k <= 2; k++) parent[root(faces[i + k])] = root(faces[i])
  }
  const islands = new Map()
  for (let i = 0; i < count; i++) {
    const id = root(i)
    if (!islands.has(id)) islands.set(id, { min: Infinity, max: -Infinity, count: 0 })
    const group = islands.get(id),
      z = position[i * 3 + 2]
    group.min = Math.min(group.min, z)
    group.max = Math.max(group.max, z)
    group.count++
  }
  const remap = []
  for (let i = 0; i < count; i++) {
    const { min, max, count: vertices } = islands.get(root(i))
    const head = min > 0.36
    const coil = min > 0.32 && min < 0.33 && max > 0.39 && max < 0.4
    const part = parts[+head]
    const [x, y, z] = position.subarray(i * 3, i * 3 + 3)
    remap.push([part, part.position.length / 3])
    // The input is Z-up with the face pointing along +Y. Rotate into
    // the cabin's Y-up, +Z-facing coordinates. The neck is the local origin.
    part.position.push(
      (pivot[0] - x) * scale,
      (z + 0.000709) * scale - (head ? joint : 0),
      (y - pivot[1]) * scale,
    )
    part.normal.push(-normal[i * 3], normal[i * 3 + 2], normal[i * 3 + 1])
    const u = uv[2 * i],
      v = uv[2 * i + 1]
    if (p.material === 1) part.uv.push(u, (v * 2) / 3)
    else if (p.material === 2) part.uv.push((0.5 + 511 * u) / 1024, (1024.5 + 511 * v) / 1536)
    else part.uv.push(0.75, 5 / 6)
    const armWire = vertices === 588
    const armEnd = vertices === 4368 || vertices === 153
    const index = x > 0 ? 0 : 1
    const [a, b] = sleeves[index]
    // Project the vertex onto the angled centreline, so each turn has
    // similar influence around its circumference. The glove moves rigidly.
    const along = ((x - a) * (index ? -1 : 1) + 0.65 * (y - b)) / 0.065
    part.bone.push(armWire || armEnd ? 2 + index : coil ? 1 : 0)
    part.spring.push(coil ? bend((z - 0.326) / 0.041) : armWire ? bend(along) : armEnd ? 1 : 0)
  }
  for (const index of faces) {
    const [part, i] = remap[index]
    part.indices.push(i)
  }
}

const textures = await Promise.all(
  source.images.map(async (image, index) => {
    const size = index === 0 ? 1024 : 512
    return {
      input: await sharp(buffer(image.bufferView)).resize(size, size).png().toBuffer(),
      left: 0,
      top: index ? 1024 : 0,
    }
  }),
)
const atlas = await sharp({ create: { width: 1024, height: 1536, channels: 3, background: '#969783' } })
  .composite(textures)
  .jpeg({ quality: 94, chromaSubsampling: '4:4:4' })
  .toBuffer()

const gltf = {
  asset: {
    version: '2.0',
    generator: 'chilldrive',
    extras: {
      ...source.asset.extras,
      changes:
        'Grouped by connected parts, rigged the neck and both arm springs, animated the figure, rescaled and packed textures.',
      sourceSHA256: createHash('sha256').update(src).digest('hex'),
    },
  },
  scene: 0,
  scenes: [{ nodes: [0, 2] }],
  nodes: [
    { name: 'Deadpool_Base', mesh: 0, skin: 0 },
    { name: 'Deadpool_Head', translation: [0, joint, 0], children: [3] },
    { name: 'Pin', children: [1, 4, 5] },
    { name: 'Deadpool_Mask', mesh: 1 },
    { name: 'Spring_L', translation: pivots[2] },
    { name: 'Spring_R', translation: pivots[3] },
  ],
  meshes: [],
  accessors: [],
  bufferViews: [],
  buffers: [],
  images: [],
  textures: [{ source: 0 }],
  materials: [
    {
      name: 'Painted vinyl',
      doubleSided: true,
      pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.49 },
    },
  ],
}
let stride = 0
const chunks = []
function view(bytes) {
  const index = gltf.bufferViews.push({ buffer: 0, byteOffset: stride, byteLength: bytes.byteLength }) - 1
  const padding = (4 - (bytes.byteLength % 4)) % 4
  chunks.push(bytes, Buffer.alloc(padding))
  stride += bytes.byteLength + padding
  return index
}
function access(list, dims, componentType = 5126, normalized = false) {
  const Type = componentType === 5123 ? Uint16Array : componentType === 5121 ? Uint8Array : Float32Array
  const data = new Type(list)
  const info = {
    componentType,
    type: dims === 16 ? 'MAT4' : ['', 'SCALAR', 'VEC2', 'VEC3', 'VEC4'][dims],
    count: list.length / dims,
    bufferView: view(Buffer.from(data.buffer)),
  }
  if (normalized) info.normalized = true
  if (dims === 3) {
    info.min = [Infinity, Infinity, Infinity]
    info.max = [-Infinity, -Infinity, -Infinity]
    data.forEach((x, i) => {
      info.min[i % 3] = Math.min(info.min[i % 3], x)
      info.max[i % 3] = Math.max(info.max[i % 3], x)
    })
  }
  return gltf.accessors.push(info) - 1
}
assert.equal(parts[1].position.length / 3, 1181)
for (const [bone, count] of [
  [1, 368],
  [2, 5109],
  [3, 5109],
])
  assert.equal(parts[0].bone.filter(id => id === bone).length, count)
for (const part of parts) {
  const attributes = {
    POSITION: access(part.position, 3),
    NORMAL: access(part.normal, 3),
    TEXCOORD_0: access(
      part.uv.map(x => Math.round(x * 65535)),
      2,
      5123,
      true,
    ),
  }
  if (part === parts[0]) {
    // At most two joints influence a vertex. Eight-bit normalised weights
    // sum to exactly one. The root is used for the fixed torso and feet.
    attributes.JOINTS_0 = access(
      part.spring.flatMap((w, i) => [0, Math.round(w * 255) > 0 ? part.bone[i] : 0, 0, 0]),
      4,
      5121,
    )
    attributes.WEIGHTS_0 = access(
      part.spring.flatMap(w => {
        const amount = Math.round(w * 255)
        return [255 - amount, amount, 0, 0]
      }),
      4,
      5121,
      true,
    )
  }
  const indices = access(part.indices, 1, 5123)
  for (const id of Object.values(attributes)) gltf.bufferViews[gltf.accessors[id].bufferView].target = 34962
  gltf.bufferViews[gltf.accessors[indices].bufferView].target = 34963
  gltf.meshes.push({ name: part.name, primitives: [{ attributes, indices, material: 0 }] })
  console.log(part.name, part.position.length / 3, 'vertices', part.indices.length / 3, 'triangles')
}
const inverse = access(
  pivots.flatMap(([x, y, z]) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1]),
  16,
)
const joints = [2, 1, 4, 5]
gltf.skins = [{ name: 'Coils', inverseBindMatrices: inverse, skeleton: 2, joints }]
const { times } = bobblePreview()
const input = access(times, 1)
gltf.accessors[input].min = [0]
gltf.accessors[input].max = [times.at(-1)]
gltf.animations = [
  {
    name: 'Bobble',
    samplers: [0, -1, 1].map(side => ({
      input,
      output: access(bobblePreview(side).rotations, 4),
      interpolation: 'LINEAR',
    })),
    channels: joints.slice(1).map((node, sampler) => ({ sampler, target: { node, path: 'rotation' } })),
  },
]
gltf.images = [{ bufferView: view(atlas), mimeType: 'image/jpeg' }]
gltf.buffers.push({ byteLength: stride })
const json = Buffer.from(JSON.stringify(gltf))
const meta = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)])
const length = 28 + meta.length + stride
const out = Buffer.concat([
  Buffer.from(new Uint32Array([0x46546c67, 2, length, meta.length, 0x4e4f534a]).buffer),
  meta,
  Buffer.from(new Uint32Array([stride, 0x004e4942]).buffer),
  ...chunks,
])
assert.equal(out.length, length)
await writeFile('public/forest/deadpool.glb', out)
console.log('Converted', src.length, 'to', out.length, 'bytes. Neck height in m', joint)
