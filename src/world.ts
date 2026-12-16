import * as T from 'three'
import {
  type Frame,
  type Route,
  biome,
  landPoint,
  ground,
  guardrail,
  hash,
  hillside,
  point,
  RAIL,
  random,
  road,
  SEG,
  smooth,
  terrain,
} from './route'
import { skerries } from './shore'
import { Grid, type Surface } from './surface'
import type { Materials, Models } from './assets'
import { cols, rows, roadsideSign } from './signs'

const vec = new T.Vector3()
export const NEAR = 224
export function meshFromSurface(surface: Surface, mat: T.Material) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(surface.position, 3))
  g.setAttribute('normal', new T.BufferAttribute(surface.normal, 3))
  g.setAttribute('color', new T.BufferAttribute(surface.color, 3))
  g.setAttribute('uv', new T.BufferAttribute(surface.uv, 2))
  g.setIndex(new T.BufferAttribute(surface.index, 1))
  return new T.Mesh(g, mat)
}
class Strips extends Grid {
  markers: number[] = []
  panel(r: Frame, d: number, h: number, w: number, height: number, kind: number, shade = 1, sign = 0) {
    if (kind === 2) {
      const mid = point(r, d, h)
      this.markers.push(mid.x, mid.y, mid.z, shade)
    }
    const i = this.vertices.length / 3
    for (const k of [-1, 1])
      for (const a of [-1, 1]) {
        const p = point(r, d + w * a * 0.5)
        p.y = r.y + r.bank * d + h + k * height * 0.5
        this.v(
          p,
          kind === 1 ? ((a + 1) * 0.495 + 0.005 + (sign % cols)) / cols : (a + 1) * 0.5,
          kind === 1 ? (rows - 1 - Math.floor(sign / cols) + (k + 1) * 0.495 + 0.005) / rows : (k + 1) * 0.5,
          kind,
          shade,
        )
      }
    this.face(i, i + 1, i + 2, i + 3)
  }
  post(r: Frame, d: number, h: number, w: number, start = -0.28) {
    const i = this.vertices.length / 3
    for (const k of [start, h])
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
        [-1, -1],
      ]) {
        const p = point(r, d + w * a * 0.5, k)
        p.x += b * w * r.sin * 0.5
        p.z -= b * w * r.cos * 0.5
        this.v(p, a * 0.1, k, 0, 0.76)
      }
    this.row(5)
    this.face(i + 5, i + 6, i + 8, i + 7)
  }
  mesh(mat: T.Material) {
    const mesh = meshFromSurface(this.finish(), mat)
    mesh.position.z = -this.base
    return mesh
  }
}

function railPart(f: Strips, r: Frame, side: number, connect: boolean) {
  const shape = [
    [0.51, 0.03],
    [0.53, -0.058],
    [0.587, -0.057],
    [0.65, 0.015],
    [0.72, -0.057],
    [0.778, -0.058],
    [0.803, 0.04],
    [0.79, 0.095],
  ]
  for (const [y, dx] of shape)
    f.v(point(r, side * (RAIL + dx), y * (1 - 0.24 * r.region.coast)), y, r.s % 16384, 0, 1)
  if (connect) f.row(shape.length)
}
function fixtures(f: Strips, r: Frame, side: number) {
  const s = r.s
  if (guardrail(s, side, r.route)) {
    const guardScale = 1 - 0.24 * r.region.coast
    f.post(r, side * (RAIL + 0.125), 0.775 * guardScale, 0.134)
    if (s % 12 === 0) {
      f.panel(road(s - 0.1, r.route), side * (RAIL - 0.092), 0.75 * guardScale, 0.074, 0.18, 0, 0.36)
      f.panel(
        road(s - 0.125, r.route),
        side * (RAIL - 0.092),
        0.755 * guardScale,
        0.059,
        0.108,
        2,
        side < 0 ? 1 : 0,
      )
    }
  } else if (s % 24 === 0) {
    f.post(r, side * 4.68, 0.79, 0.115)
    f.panel(road(s - 0.068, r.route), side * 4.68, 0.675, 0.125, 0.21, 0, 0.14)
    f.panel(road(s - 0.076, r.route), side * 4.68, 0.69, 0.072, 0.125, 2, side < 0 ? 1 : 0)
  }
  // Raised pavement studs with retroreflective inserts.
  if (s % 12 === 0) {
    for (const d of [side * 3.93, side * 0.23]) {
      const face = road(s - 0.04, r.route)
      f.panel(face, d, 0.017, 0.138, 0.036, 0, 0.54)
      f.panel(road(s - 0.047, r.route), d, 0.021, 0.106, 0.025, 2, Math.abs(d) < 1 ? 1 : 0)
    }
  }
}
function sign(f: Strips, r: Frame, side: number, kind: number) {
  if (kind >= 3) {
    const offset = side * 6.23
    f.post(r, offset, 2.68, 0.091, -1.75 - 2.3 * r.region.coast)
    f.panel(road(r.s - 0.071, r.route), offset, 2.14, 2.35, 2.44, 1, 1, kind)
    return
  }
  const d = 5.39 * side,
    wide = kind ? 0.64 : 1.26
  f.post(r, d, 1.91, 0.069, -1.12)
  f.panel(road(r.s - 0.06, r.route), d, kind ? 1.43 : 1.92, wide, kind ? 0.82 : wide, 1, 1, kind)
}
type Placement = {
  x: number
  y: number
  z: number
  rotation: number
  size: number
  width: number
  tint: number
  id: string
}
class Section {
  markers: number[]
  private notice: ReturnType<typeof roadsideSign>
  objects: T.Mesh[] = []
  plants: Placement[] = []
  constructor(
    readonly start: number,
    mats: Materials,
    readonly route: Route,
  ) {
    this.notice = roadsideSign(start + SEG / 2, route)
    const tarmac = new Strips(start),
      land = new Strips(start),
      metal = new Strips(start)
    for (let i = 0; i <= SEG; i++) {
      const s = start + i,
        r = road(s, route)
      for (const d of [-4.34, 0, 4.34]) {
        const p = point(r, d)
        const n = { x: -r.grade * r.sin - r.bank * r.cos, y: 1, z: r.grade * r.cos - r.bank * r.sin }
        tarmac.v(p, d, s - start + (start % 32768), 0, 1, n)
      }
      if (i) tarmac.row(3)
    }
    for (let i = 0; i <= SEG; i += 2) {
      const s = start + i,
        r = road(s, route)
      for (const d of [
        -62, -45, -30, -21, -14, -10, -8, -6.8, -5.7, -5, -4.32, -4.04, 4.04, 4.32, 5, 5.7, 6.8, 8, 10, 14,
        21, 30, 45, 62,
      ]) {
        const p = landPoint(r, d, this.verge(s, d))
        land.v(p, d, s - start + (start % 32768), r.region.canyon, r.region.coast)
      }
      if (i) land.row(24)
    }
    for (const side of [-1, 1]) {
      let hasRail = false
      for (let i = 0; i < SEG; i += 2) {
        const s = start + i,
          r = road(s, route)
        const rail = guardrail(s + 1, side, route)
        if (rail) {
          if (!hasRail) railPart(metal, r, side, false)
          railPart(metal, road(s + 2, route), side, true)
        }
        hasRail = rail
      }
      for (let i = 0; i < SEG; i += 2) {
        const s = start + i,
          r = road(s, route)
        if (s % 4 === 0) fixtures(metal, r, side)
        const odd = this.notice
        if (odd.side === side && Math.abs(s - odd.s) < 14) {
          if (s === odd.s) sign(metal, r, side, odd.index + 3)
          continue
        }
        if (s === 28 && side === 1 && r.region.canyon < 0.5) sign(metal, r, side, 0)
        if (s % 192 === 0 && s !== 0 && side === 1 && Math.abs(road(s + 35, route).curve) > 0.004)
          sign(metal, r, side, 0)
        const curve = road(s + 3, route).curve
        if (s % 16 === 0 && Math.abs(s) > 20 && curve * side < -0.0105) sign(metal, r, side, side > 0 ? 1 : 2)
      }
    }
    const pavement = tarmac.mesh(mats.road),
      floor = land.mesh(mats.land),
      barriers = metal.mesh(mats.fixtures)
    pavement.layers.set(3)
    pavement.renderOrder = -5
    floor.renderOrder = -4
    barriers.renderOrder = -3
    this.objects.push(pavement, floor, barriers)
    this.markers = metal.markers
    this.scatter()
  }
  private verge(s: number, d: number) {
    const original = ground(s, d, this.route)
    const sign = this.notice
    if (sign.side * d < 0 || original < 0.18) return original
    const open = (1 - smooth(4, 14, Math.abs(sign.s - s))) * (1 - smooth(7.8, 12, Math.abs(d)))
    return original - (original - 0.18) * open
  }
  private scatter() {
    if (biome(this.start + 16, this.route).coast > 0.45) {
      // Assign by actual position so a cluster spanning two sections stays
      // in the same place while crossing its parent section in either direction.
      const base = Math.floor(this.start / 64) * 64
      for (const block of [base - 64, base, base + 64])
        for (const rock of skerries(block, this.route)) {
          if (rock.s < this.start || rock.s >= this.start + SEG) continue
          this.plants.push({
            id: 'boulder',
            x: rock.x,
            y: -rock.height * 0.26,
            z: -rock.s,
            size: rock.height,
            width: rock.size,
            rotation: rock.rot,
            tint: 0.95,
          })
        }
    }
    const seed = Math.floor(this.start / SEG)
    const rand = random(7193 ^ Math.imul(seed, 915727))
    const place = (
      id: string,
      s: number,
      d: number,
      height: number,
      size: number,
      width: number,
      rot = rand() * 6.28,
    ) => {
      const tint = 0.71 + rand() * 0.56
      const delta = this.notice.s - s
      if (
        this.notice.side * d > 0 &&
        Math.abs(d) < 11.2 &&
        delta > -5 &&
        delta < 14 &&
        id !== 'grass' &&
        id !== 'fern'
      )
        return
      const p = landPoint(road(s, this.route), d, height + this.verge(s, d))
      this.plants.push({ ...p, id, rotation: rot, size, width, tint })
    }
    for (const side of [-1, 1]) {
      const region = biome(this.start + 16, this.route)
      if (region.forest < 0.999) {
        const coastal = region.coast > region.canyon
        const count = 1 - region.forest
        const sea = coastal && side < 0
        // Salt-tolerant scrub hugs the cliff top. Leave the water side open.
        // Out in the desert, cluster creosote and dry grass in shallow washes.
        const formation = random(Math.imul(seed, 44567) + side * 94)
        if (!sea) {
          const outcrops = coastal ? 7 : 2 + Math.floor(2 * formation())
          for (let i = 0; i < outcrops * count; i++) {
            const s = this.start + ((i + formation()) * SEG) / outcrops
            const near = i % 2 === 0
            const r = road(s, this.route)
            const size = (coastal ? 0.86 : 0.72) + formation() * (coastal ? 0.48 : 1.26)
            const d = coastal ? (near ? 9.5 : 15.8 + formation() * 6.3) : 19 + formation() * 36
            const island = coastal && !near && formation() < 0.34
            place(
              coastal && !island ? 'cliff' : 'outcrop',
              s,
              side * d,
              -(coastal ? (near ? 3.52 : 3.06) : 2.27) * size,
              size * (0.85 + formation() * 0.37),
              size * (0.84 + formation() * 0.4),
              -side * Math.PI * 0.5 - r.yaw + (formation() - 0.5) * 0.29,
            )
          }
        }
        for (let i = 0; i < (sea ? 12 : coastal ? 68 : 109) * count; i++) {
          const s = this.start + rand() * SEG
          const d = sea ? 5.22 + rand() * 1.9 : 5.51 + Math.pow(rand(), 1.3) * (coastal ? 24 : 39)
          const size = coastal ? (sea ? 0.27 : 0.64) + rand() * (sea ? 0.45 : 1.48) : 0.31 + rand() * 0.83
          const thick = !coastal || rand() < 0.67
          const scale = size * (coastal ? (thick ? 1.42 : 1.17) : 1.68)
          place(thick ? 'brush' : 'shrub', s, side * d, -0.088 * scale, scale, scale * (1.02 + rand() * 0.65))
        }
        for (let i = 0; i < (sea ? 53 : coastal ? 133 : 324) * count; i++) {
          const s = this.start + rand() * SEG
          const d = 4.35 + Math.pow(rand(), 1.66) * (sea ? 1.46 : coastal ? 6.9 : 9.2)
          const size = (0.71 + rand() * 1.32) * smooth(4.12, 4.94, d)
          place('grass', s, side * d, -0.042, size, size * (coastal ? 2.21 : 3.3))
        }
        for (let i = 0; i < (coastal ? 46 : 24) * count; i++) {
          const s = this.start + rand() * SEG
          const size = (coastal ? 0.43 : 0.21) + Math.pow(rand(), 1.92) * (coastal ? 3.64 : 1.8)
          const d = 6.19 + size + rand() * (sea ? 8 : coastal ? 16 : 32)
          if (!coastal || sea || size < 1.53)
            place(
              'boulder',
              s,
              side * d,
              -size * (coastal ? 0.91 : 0.47),
              size * (0.93 + rand() * (coastal ? 0.93 : 0.48)),
              size * (coastal ? 0.79 : 1),
            )
        }
        if (coastal && !sea) {
          for (let i = 0; i < 36 * count; i++) {
            const s = this.start + rand() * SEG
            const size = 0.15 + rand() * 0.42
            place('tree' + (rand() < 0.67 ? 4 : 3), s, 14 + rand() * 31, -0.72, size, size * 1.7)
          }
        }
      }
      if (region.forest < 0.022 || (region.coast > 0.23 && side < 0)) continue
      const prevalence = terrain((this.start + 16) / 172, 156 * side)
      const steep = hillside(this.start, side)
      // Staggered groves with an uneven tree line and two layers of saplings.
      for (let row = 0; row < 10; row++) {
        const count = row < 3 ? 8 : row < 6 ? 9 : 11
        for (let i = 0; i < count; i++) {
          const s = this.start + ((i + 0.02 + 0.96 * rand()) * SEG) / count
          if (region.forest < 1 && rand() > region.forest * region.forest) continue
          const open = smooth(0.12, 0.53, terrain(s / 58, side * 5298))
          if (rand() < 0.085 + (row < 4 ? 0.71 : 0.26) * open && !(Math.abs(s) < 64 && row === 0)) continue
          const dist = 7.5 + row * 3.65 + (rand() - 0.22) * 3.28 + open * 3.85
          const a = rand()
          const species =
            a < 0.12 + 0.31 * prevalence
              ? 4
              : a < 0.25 + 0.23 * prevalence
                ? 3
                : a < 0.58
                  ? 2
                  : rand() < 0.5
                    ? 0
                    : 1
          const size = (0.74 + 0.5 * rand()) * (row > 6 ? 1.25 : 1)
          const spacing = species === 2 && dist < 10 ? 1.23 : 0
          place('tree' + species, s, side * (dist + spacing), -0.52, size, size * (0.69 + rand() * 0.28))
        }
      }
      for (let i = 0; i < 12 * region.forest; i++) {
        const s = this.start + rand() * SEG,
          d = 6.2 + rand() * 11
        const k = 0.14 + rand() * 0.26
        place('tree' + (rand() < 0.67 ? 2 : 4), s, side * d, -0.16, k, k * (0.89 + rand() * 0.45))
      }
      for (let i = 0; i < (10 + Math.max(0, steep) * 11) * region.forest; i++) {
        const s = this.start + rand() * SEG,
          d = 5.94 + rand() * 7.5
        const size = 0.2 + Math.pow(rand(), 2) * (0.75 + Math.max(0, steep) * 2.1)
        place('boulder', s, side * (d + size), -0.28 * size, size * (0.85 + rand()), size)
      }
      for (let i = 0; i < 32 * region.forest; i++) {
        const s = this.start + rand() * SEG
        const scale = 0.39 + rand() * 1.16
        place('shrub', s, side * (5.65 + rand() * 9), -0.12, scale, scale * (0.8 + 0.6 * rand()))
      }
      for (let i = 0; i < 53 * region.forest; i++) {
        const s = this.start + rand() * SEG,
          scale = 0.6 + rand() * 1.8
        place('fern', s, side * (4.8 + rand() * 3.3), -0.068, scale, scale)
      }
      for (let i = 0; i < 172 * region.forest; i++) {
        const s = this.start + rand() * SEG,
          d = 4.27 + Math.pow(rand(), 1.5) * 2.7
        const scale = (0.7 + rand() * 0.86) * smooth(4.07, 4.7, d)
        place('grass', s, side * d, -0.026, scale, scale * 2.25)
      }
    }
  }
}

export class Forest {
  private flecks = new T.BufferGeometry()
  private active = new Map<number, Section>()
  private batches: Record<string, T.InstancedMesh> = {}
  private prev = -Infinity
  private last = 0
  private route: Route = 'trip'
  private lastYaw = 0
  private lastAspect = 0
  private matrix = new T.Matrix4()
  private tint = new T.Color()
  constructor(
    private scene: T.Scene,
    models: Models,
    private mats: Materials,
  ) {
    // Keep the centre of each tiny insert luminous even when its physical face
    // is less than a pixel tall. One draw covers all road and rail reflectors.
    for (const attr of ['position', 'color']) {
      this.flecks.setAttribute(
        attr,
        new T.BufferAttribute(new Float32Array(256 * 3), 3).setUsage(T.DynamicDrawUsage),
      )
    }
    const glints = new T.Points(this.flecks, mats.glints)
    glints.layers.set(1)
    glints.frustumCulled = false
    glints.renderOrder = 9
    scene.add(glints)
    for (const id in models) {
      const max = id.startsWith('far')
        ? 1360
        : id === 'brush'
          ? 1100
          : id === 'grass'
            ? 1800
            : id === 'boulder' || id === 'shrub'
              ? 900
              : 420
      const batch = new T.InstancedMesh(models[id], mats[id], max)
      if (id === 'grass' || id === 'fern' || id === 'shrub') batch.layers.set(2)
      batch.setColorAt(0, this.tint)
      batch.count = 0
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
      batch.frustumCulled = false
      batch.renderOrder = id.startsWith('far') ? 2 : id.startsWith('tree') ? 0 : 1
      this.batches[id] = batch
      this.scene.add(batch)
    }
  }
  private append(p: Placement, origin: number, id = p.id, rotation = p.rotation, transition = 0) {
    const b = this.batches[id]
    if (b.count >= b.instanceMatrix.count) return
    this.matrix.makeRotationY(rotation)
    this.matrix.scale(vec.set(p.width, p.size, p.width))
    this.matrix.setPosition(p.x, p.y, p.z + origin)
    b.setMatrixAt(b.count, this.matrix)
    b.setColorAt(b.count, this.tint.setRGB(p.tint, transition, 0))
    b.count++
  }
  update(s: number, quality: number, yaw: number, aspect: number, route: Route) {
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw)
    const halfFov = Math.atan(0.68 * Math.max(1.1, aspect)) + 0.12
    const fovX = Math.cos(halfFov),
      fovZ = Math.sin(halfFov)
    const start = Math.floor(s / SEG) * SEG
    const distance = NEAR
    if (
      this.route === route &&
      Math.abs(this.prev - s) < 1.35 &&
      Math.floor(this.prev / SEG) === Math.floor(s / SEG) &&
      this.last === quality &&
      aspect === this.lastAspect &&
      Math.abs(this.lastYaw - yaw) < 0.06
    )
      return
    this.route = route
    this.lastYaw = yaw
    this.lastAspect = aspect
    this.prev = s
    this.last = quality
    const origin = Math.floor(s / 256) * 256
    for (const [base, chunk] of this.active)
      if (chunk.route !== route || base < start - SEG || base > start + distance) {
        for (const m of chunk.objects) {
          m.removeFromParent()
          m.geometry.dispose()
        }
        this.active.delete(base)
      }
    const center = road(s, route).x
    let count = 0
    const markerPos = this.flecks.attributes.position
    const markerColor = this.flecks.attributes.color
    for (const b of Object.values(this.batches)) b.count = 0
    for (let i = start - SEG; i <= start + distance; i += SEG) {
      let chunk = this.active.get(i)
      if (!chunk) {
        chunk = new Section(i, this.mats, route)
        this.scene.add(...chunk.objects)
        this.active.set(i, chunk)
      }
      for (const m of chunk.objects) m.position.z = origin - i
      const a = chunk.markers
      for (let j = 0; j < a.length; j += 4) {
        if (-a[j + 2] - s > 121 || -a[j + 2] - s < -8) continue
        markerPos.setXYZ(count, a[j], a[j + 1], a[j + 2] + origin)
        markerColor.setX(count, a[j + 3])
        count++
      }
      for (const p of chunk.plants) {
        const dist = -p.z - s
        if (dist < -16 || dist > distance) continue
        const id = p.id
        const deltaX = p.x - center,
          relX = Math.abs(deltaX)
        const radiusSq = dist * dist + relX * relX
        // Keep shadow casters just beyond the frustum. The extra margin absorbs
        // steering between updates without cutting off crowns at the screen edge.
        const ahead = dist * cos + deltaX * sin
        const outer = Math.abs(deltaX * cos - dist * sin) * fovX - ahead * fovZ
        if (outer > 21) continue
        if (id.startsWith('tree')) {
          const threshold = (quality === 2 ? 31 : quality === 1 ? 22 : 13) + hash(Math.floor(p.x * 100)) * 9
          const radius = Math.sqrt(radiusSq)
          const outside = dist < -4 || outer > 8
          // Submit both LODs in the transition zone. Complementary coverage
          // in the fragment shader avoids hard silhouette changes at speed.
          const fade = !outside && Math.abs(radius - threshold) < 6 ? threshold : 0
          if (!outside && radius < threshold + 6) this.append(p, origin, id, p.rotation, fade)
          if (outside || radius >= threshold - 6) {
            const rot = 0.7 * Math.atan2(center - p.x, Math.max(6, dist))
            this.append(p, origin, 'far' + id[4], rot, fade)
          }
        } else {
          const bluff = id === 'cliff' || id === 'outcrop'
          if (outer > 8 && id !== 'boulder' && !bluff) continue
          const far = bluff
            ? 192
            : id === 'grass'
              ? 33
              : id === 'fern'
                ? 39
                : id === 'shrub'
                  ? 56
                  : id === 'brush'
                    ? 56
                    : p.y < 0 && p.width > 1
                      ? 178
                      : 94
          const threshold = far * (quality === 0 && !bluff ? 0.73 : 1)
          if (radiusSq > (threshold + 4) * (threshold + 4)) continue
          this.append(p, origin, id, p.rotation, threshold)
        }
      }
    }
    this.flecks.setDrawRange(0, count)
    markerPos.needsUpdate = true
    markerColor.needsUpdate = true
    for (const b of Object.values(this.batches)) {
      b.visible = b.count > 0
      if (!b.visible) continue
      b.instanceMatrix.clearUpdateRanges()
      b.instanceMatrix.addUpdateRange(0, b.count * 16)
      b.instanceMatrix.needsUpdate = true
      if (b.instanceColor) {
        b.instanceColor.clearUpdateRanges()
        b.instanceColor.addUpdateRange(0, b.count * 3)
        b.instanceColor.needsUpdate = true
      }
    }
  }
}
