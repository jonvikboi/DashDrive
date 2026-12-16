// Export the same two pieces as standard glTF, with PBR materials instead
// of the game's small custom shader. Nothing depends on an external URL.
import * as T from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { ghostHead, ghostBody, neckHeight } from '../src/ghost.ts'
import { maskFabric } from '../src/ghost-mask.ts'
import { bobblePreview } from './nod.js'

function material(name, roughness, metalness, map = null) {
  const paint = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness,
    metalness,
    map,
  })
  paint.name = name
  return paint
}

function piece(name, geo, materials) {
  const ink = geo.getAttribute('ink')
  const position = geo.getAttribute('position')
  const count = position.count
  const color = new Float32Array(count * 3)
  const uv = new Float32Array(count * 2)
  const tags = []
  for (let i = 0; i < count; i++) {
    const finish = ink.getW(i)
    let r = ink.getX(i),
      g = ink.getY(i),
      b = ink.getZ(i)
    if (finish > 1.5) {
      uv[2 * i] = r
      uv[2 * i + 1] = g
      r = g = b = 1
    } else if (finish > 0.98) {
      const mirror = T.MathUtils.smoothstep(Math.abs(position.getX(i)), 0.24, 0.7)
      r += 0.333 * mirror
      g += 0.291 * mirror
      b += 0.255 * mirror
    }
    new T.Color().setRGB(r, g, b, T.SRGBColorSpace).toArray(color, i * 3)
    tags.push(finish > 1.5 ? 4 : finish > 0.98 ? 3 : finish > 0.68 ? 2 : finish > 0.29 ? 1 : 0)
  }
  geo.deleteAttribute('ink')
  geo.setAttribute('color', new T.BufferAttribute(color, 3))
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2))
  const indices = geo.index.array
  const sorted = materials.map(() => [])
  const point = new T.Vector3(),
    ab = new T.Vector3(),
    ac = new T.Vector3()
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2]
    // Skip zero-area faces where bevels and the poles of the hood meet.
    point.fromBufferAttribute(position, a)
    ab.fromBufferAttribute(position, b).sub(point)
    ac.fromBufferAttribute(position, c).sub(point)
    if (ab.cross(ac).lengthSq() < 1e-20) continue
    sorted[tags[a]].push(a, b, c)
  }
  geo.clearGroups()
  let start = 0
  sorted.forEach((list, index) => {
    if (list.length) geo.addGroup(start, list.length, index)
    start += list.length
  })
  geo.setIndex(sorted.flat())
  geo.scale(0.035, 0.035, 0.035)
  const mesh = new T.Mesh(geo, materials)
  mesh.name = name
  return mesh
}

export async function makeModel() {
  const cloth = maskFabric()
  cloth.colorSpace = T.SRGBColorSpace
  cloth.name = 'Knitted mask and skull print'
  const materials = [
    material('Canvas and fabric', 0.81, 0.024),
    material('Moulded vinyl', 0.508, 0.085),
    material('Brushed details', 0.298, 0.63),
    material('Smoke visor', 0.22, 0.39),
    material('Face paint', 0.678, 0.033, cloth),
  ]
  const body = piece('Ghost_Base', ghostBody(), materials)
  const head = piece('Ghost_Head', ghostHead(), materials)
  head.position.y = neckHeight * 0.035
  body.add(head)
  const { rotations, times } = bobblePreview()
  const clip = new T.AnimationClip('Bobble', 4, [
    new T.QuaternionKeyframeTrack('Ghost_Head.quaternion', times, rotations),
  ])
  const data = await new GLTFExporter().parseAsync(body, { binary: true, animations: [clip], trs: true })
  let encoded = ''
  const src = new Uint8Array(data)
  for (let i = 0; i < src.length; i += 24576)
    encoded += btoa(String.fromCharCode(...src.subarray(i, i + 24576)))
  return encoded
}
