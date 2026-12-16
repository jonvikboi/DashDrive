// Offline only. The browser loads just the packed glTF meshes and compressed WebPs.
import * as T from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { MeshoptSimplifier as opt } from 'meshoptimizer'
import fs from 'node:fs'
import sharp from 'sharp'
const dir = 'public/forest/'
fs.mkdirSync(dir, { recursive: true })
const library = 'node_modules/@dgreenheck/ez-tree/'
fs.copyFileSync(library + 'LICENSE', dir + 'EZ-Tree-LICENSE.txt')
fs.copyFileSync('node_modules/three/LICENSE', dir + 'Three-LICENSE.txt')
const input = 'work/'
const out = (file, name, size = 1024, quality = 84) =>
  sharp(file)
    .resize(size)
    .webp({ quality })
    .toFile(dir + name + '.webp')
for (const [key, source] of Object.entries({
  asphalt: 'asphalt_02_Diffuse',
  surface: 'asphalt_04_Diffuse',
  normal: 'asphalt_02_nor_gl',
  litter: 'forest_ground_04_Diffuse',
  gravel: 'gravel_ground_01_Diffuse',
  rock: 'dark_rock_02_Diffuse',
  sandstone: 'cliff_side_Diffuse',
  sediment: 'cliff_side_nor_gl',
  granite: 'rock_3_Diffuse',
  cracks: 'rock_3_nor_gl',
  sand: 'dry_ground_rocks_Diffuse',
  bark: 'pine_bark_Diffuse',
  night: 'qwantani_night_puresky',
  twilight: 'qwantani_dusk_2_puresky',
  sky: 'kloofendal_48d_partly_cloudy_puresky',
})) {
  const isSky = ['night', 'twilight', 'sky'].includes(key)
  await out(
    input + source + '.jpg',
    key,
    isSky ? 3072 : ['normal', 'gravel', 'sand', 'sediment', 'cracks'].includes(key) ? 512 : 1024,
    isSky ? 88 : 84,
  )
}
for (const species of ['aspen', 'pine', 'oak']) {
  await out(library + 'src/lib/assets/leaves/' + species + '_color.png', species, 512)
}
await out(library + 'src/lib/assets/bark/birch_color_1k.jpg', 'birch', 512)
const plants = {
  fern: 'fern_02',
  grass: 'grass_medium_01',
  boulder: 'rock_moss_set_01',
  shrub: 'shrub_02',
  outcrop: 'namaqualand_cliff_01',
  cliff: 'mountainside',
  brush: 'wild_rooibos_bush',
}
for (const [name, id] of Object.entries(plants)) {
  let base = sharp(input + id + '/textures/' + id + '_diff_1k.jpg')
  if (!['boulder', 'cliff', 'outcrop'].includes(name)) {
    const mask = await sharp(input + id + '/alpha.jpg')
      .greyscale()
      .raw()
      .toBuffer()
    // Finish the alpha join at the source resolution. Otherwise sharp
    // resizes the RGB input first and the mask lands on the wrong blades.
    const rgba = await base
      .joinChannel(mask, { raw: { width: 1024, height: 1024, channels: 1 } })
      .raw()
      .toBuffer({ resolveWithObject: true })
    base = sharp(rgba.data, { raw: rgba.info })
  }
  await base
    .resize(name === 'grass' || name === 'brush' ? 512 : 1024)
    .webp({ quality: 82, alphaQuality: 82 })
    .toFile(dir + name + '.webp')
}
// EZ Tree expects a DOM for material loading. Materials are assigned in-game.
T.TextureLoader.prototype.load = () => new T.Texture()
const { Tree } = await import('@dgreenheck/ez-tree')
const group = new T.Group()
const mat = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide })
function save(name, geo) {
  geo.computeBoundingBox()
  const mesh = new T.Mesh(geo, mat)
  mesh.name = name
  group.add(mesh)
  console.log(
    name,
    geo.index.count / 3,
    geo.boundingBox
      .getSize(new T.Vector3())
      .toArray()
      .map(v => v.toFixed(2)),
  )
}
function shade(g, type) {
  const pos = g.attributes.position,
    c = []
  g.computeBoundingBox()
  const h = g.boundingBox.max.y
  const radius = g.boundingBox.getSize(new T.Vector3()).x * 0.45
  const leaf = type === 'leaf'
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    const crown = Math.min(1, Math.hypot(x, z) / radius)
    const ao = leaf
      ? 0.47 + 0.41 * crown + (0.12 * y) / h
      : type === 'wood'
        ? 0.72 + (0.25 * y) / h
        : type === 'stone'
          ? 0.75 + (0.2 * y) / h
          : 0.45 + 0.55 * Math.min(1, (y / h) * 1.55)
    c.push(ao, leaf ? 1 : 0, Math.max(0, y / h))
    if (leaf) {
      const v = new T.Vector3(x, 0.45 * radius + (y - h * 0.65) * 0.24, z).normalize()
      g.attributes.normal.setXYZ(i, v.x, v.y, v.z)
    }
  }
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3))
  return g
}
for (let i = 0; i < 5; i++) {
  const preset = ['pine_large', 'pine_large', 'pine_medium', 'aspen_large', 'oak_large'][i]
  const json = JSON.parse(fs.readFileSync(library + 'src/lib/presets/' + preset + '.json'))
  json.seed = [3465, 98767, 1672, 48223, 7261][i]
  const b = json.branch,
    l = json.leaves
  b.sections = { 0: 12, 1: 3, 2: 2, 3: 2 }
  b.segments = { 0: 8, 1: 3, 2: 3, 3: 3 }
  if (i < 3) {
    b.levels = 1
    b.gnarliness[0] = [0.04, 0.025, 0.015][i]
    b.gnarliness[1] = 0.071
    b.start[1] = [0.38, 0.24, 0.09][i]
    b.children[0] = [46, 58, 68][i]
    b.angle[1] = [97, 115, 110][i]
    b.length[1] = [26, 20, 17][i]
    b.radius[0] = [0.93, 0.8, 0.75][i]
    b.radius[1] = 0.19
    b.force.strength = 0.0065
    l.angle = 32
    l.size = [4.6, 4.1, 3.5][i]
    l.sizeVariance = 0.36
    l.start = 0.16
    l.count = [10, 9, 8][i]
  } else {
    b.levels = 2
    b.children = { 0: 9, 1: 5, 2: 0 }
    b.start[1] = i === 3 ? 0.44 : 0.22
    b.radius[0] = i === 3 ? 0.9 : 1.15
    b.radius[1] = 0.41
    b.radius[2] = 0.46
    l.count = 9
    l.size = 5.3
    l.sizeVariance = 0.38
    l.billboard = 'double'
  }
  const t = new Tree()
  t.loadFromJson(json)
  const g = t.branchesMesh.geometry,
    a = t.leavesMesh.geometry
  for (const x of [g, a]) {
    for (const k of Object.keys(x.attributes))
      if (!['normal', 'uv', 'position'].includes(k)) x.deleteAttribute(k)
  }
  const full = mergeGeometries([shade(g, 'wood'), shade(a, 'leaf')])
  full.computeBoundingBox()
  const scale = [23, 21, 14, 18, 11][i] / full.boundingBox.max.y
  full.scale(scale, scale, scale)
  save('tree' + i, full)
}
await opt.ready
function gltfMesh(id, index, limit) {
  const base = input + id + '/'
  const { meshes, accessors, bufferViews } = JSON.parse(fs.readFileSync(base + 'model.gltf'))
  const source = fs.readFileSync(base + id + '.bin')
  const p = meshes[index].primitives[0]
  function values(i) {
    const a = accessors[i],
      view = bufferViews[a.bufferView]
    const C = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array }[a.componentType]
    return new C(
      source.buffer,
      source.byteOffset + (view.byteOffset || 0) + (a.byteOffset || 0),
      a.count * { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type],
    )
  }
  const pos = values(p.attributes.POSITION)
  const normal = values(p.attributes.NORMAL)
  const uv = values(p.attributes.TEXCOORD_0)
  let indices = new Uint32Array(values(p.indices))
  if (indices.length > limit * 3) {
    indices = opt.simplifyWithAttributes(indices, pos, 3, uv, 2, [0.09, 0.09], null, limit * 3, 0.08, [
      'Prune',
      'Permissive',
    ])[0]
  }
  const [map, count] = opt.compactMesh(indices)
  const g = new T.BufferGeometry()
  for (const [name, v, n] of [
    ['position', pos, 3],
    ['normal', normal, 3],
    ['uv', uv, 2],
  ]) {
    const arr = new Float32Array(count * n)
    for (let i = 0; i < map.length; i++)
      if (map[i] < count) {
        for (let j = 0; j < n; j++) arr[map[i] * n + j] = v[i * n + j]
      }
    if (name === 'uv') for (let i = 1; i < arr.length; i += 2) arr[i] = 1 - arr[i]
    g.setAttribute(name, new T.BufferAttribute(arr, n))
  }
  g.setIndex(new T.Uint16BufferAttribute(indices, 1))
  return g
}
for (const [key, idx, target] of [
  ['fern', 2, 240],
  ['grass', 4, 72],
  ['boulder', 0, 420],
  ['shrub', 1, 620],
  ['brush', 0, 420],
  ['outcrop', 0, 1260],
  ['cliff', 0, 2480],
]) {
  save(
    key,
    shade(
      gltfMesh(plants[key], idx, target),
      ['boulder', 'cliff', 'outcrop'].includes(key) ? 'stone' : 'plant',
    ),
  )
}
// GLTFExporter uses FileReader even in binary mode.
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
const glb = await new GLTFExporter().parseAsync(group, { binary: true })
fs.writeFileSync(dir + 'flora.glb', Buffer.from(glb))
