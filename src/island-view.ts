import * as T from 'three'
import type { Materials } from './assets'
import {
  type Place,
  type Lot,
  type Prop,
  TILE,
  GROUND_INSET,
  roadHalfWidth,
  roadInset,
  species,
  treeScale,
  WIDTH,
  HEIGHT,
  STEP,
  distance,
  island,
  wrapAngle,
} from './island'
import { hash, point, smooth, SEG } from './route'
import { Grid } from './surface'
import {
  type Forest,
  type Placement,
  meshFromSurface,
  illuminate,
  Strips,
  sign,
  stud,
  trafficCalming,
} from './world'
import { residence } from './houses'
import { StreetModels } from './street-models'
import { lampPosition } from './roadside'
import { STUD } from './pavement'
import { roadsideSign } from './signs'
import type { Decor } from './decor'

const PATCH = TILE * 2

function placement(a: Prop): Placement {
  const seed = a.seed,
    canyon = island().region(a).canyon,
    tree = a.kind === 'tree',
    rock = a.kind === 'rock'
  const id = tree ? 'tree' + species(seed) : rock ? 'boulder' : canyon > 0.48 ? 'brush' : 'shrub'
  const size = tree ? a.size / 13 : rock ? a.size * (0.8 + hash(seed + 9) * 0.64) : a.size
  return {
    id,
    canyon,
    x: a.x,
    z: a.z,
    y: a.y - 0.13 - (tree ? 0.36 : rock ? a.size * 0.21 : 0),
    size,
    width: tree ? a.size * treeScale(seed) : a.size,
    rotation: hash(seed + 7) * 6.28,
    tint: 0.78 + hash(seed + 6) * 0.46,
  }
}

function dispose(m: T.Mesh) {
  m.removeFromParent()
  m.geometry.dispose()
  for (const c of m.children) (c as T.Points).geometry.dispose()
}

// One set of meshes for the entire finite island. Expand the visible area
// with the camera footprint, retaining the same objects on the way back.
export class IslandView {
  readonly lamps: ReturnType<typeof lampPosition>[] = []
  private root = new T.Group()
  private floor: { mesh: T.Mesh; center: Place }[] = []
  private groves: { center: Place; plants: { prop: Prop; model: Placement }[] }[] = []
  private extent = -1
  private altitude = -1
  private homes = new Map<Lot, T.Mesh>()
  private markers: number[][] = []
  private strips: { mesh: T.Mesh; center: Place }[] = []
  private addStrip(mesh: T.Mesh, center: Place) {
    this.strips.push({ mesh, center })
    this.root.add(mesh)
  }
  private prev: Place = { x: Infinity, z: Infinity }
  private lastDecor: Decor = 0
  private quality = -1
  constructor(
    scene: T.Scene,
    private mats: Materials,
    private forest: Forest,
  ) {
    scene.add(this.root)
  }
  private build() {
    this.roads()
    const w = island()
    for (let z = -HEIGHT / 2; z < HEIGHT / 2; z += PATCH)
      for (let x = -WIDTH / 2; x < WIDTH / 2; x += PATCH) {
        const center = { x: x + PATCH / 2, z: z + PATCH / 2 }
        if (w.coast(center) < -PATCH) continue
        this.floor.push({ center, mesh: this.tile(x, z, center) })
      }
    // Batch street furniture by terrain patch. Keep each actual model in
    // the scene as the map camera lifts and the shadow camera moves.
    const patches = new Map<number, { model: StreetModels; center: Place }>()
    for (const f of w.fixtures) {
      const x = Math.floor(f.x / PATCH),
        z = Math.floor(f.z / PATCH),
        key = x + z * 64
      if (!patches.has(key))
        patches.set(key, {
          model: new StreetModels(),
          center: { x: (x + 0.5) * PATCH, z: (z + 0.5) * PATCH },
        })
      patches.get(key)!.model.add(f)
      if (f.kind === 'lamp') this.lamps.push(lampPosition(f))
    }
    for (const { model, center } of patches.values()) {
      const mesh = meshFromSurface(model.finish(), this.mats.roadside)
      mesh.renderOrder = -2
      this.addStrip(mesh, center)
    }
    for (const props of w.tiles.values()) {
      const center = {
        x: (Math.floor(props[0].x / TILE) + 0.5) * TILE,
        z: (Math.floor(props[0].z / TILE) + 0.5) * TILE,
      }
      this.groves.push({ center, plants: props.map(prop => ({ prop, model: placement(prop) })) })
    }
  }
  private roads() {
    const w = island()
    for (const track of w.tracks) {
      const { samples, dirt } = track,
        half = roadHalfWidth(track)
      // Tuck the gravel lips under the verge. Keep the full driving surface
      // above the triangulated terrain even through a steep banking change.
      const offsets = [-half - 0.42, -half, -half * 0.5, 0, half * 0.5, half, half + 0.42]
      const junctions = samples.filter(p => p.junction)
      for (let start = 0; start < samples.length - 1; start += 48) {
        const ribbon = new Strips(0)
        const end = Math.min(samples.length - 1, start + 48)
        for (let i = start; i <= end; i++) {
          const p = samples[i],
            r = w.frame(p.s, track)
          let markings = dirt ? 0 : 1
          for (const j of junctions) markings = Math.min(markings, smooth(5, 8, Math.abs(p.s - j.s)))
          for (const d of offsets) {
            const at = point(r, d)
            // Let the main road cover the end of the trail, with no coplanar faces.
            at.y = w.height(at) - roadInset(track) - (Math.abs(d) > half ? 0.17 : 0)
            ribbon.v(at, d, r.s, +dirt, markings)
            ribbon.colors[ribbon.colors.length - 1] = r.region.canyon
          }
          if (i > start) ribbon.row(offsets.length)
        }
        const mesh = ribbon.mesh(this.mats.road)
        mesh.layers.set(3)
        mesh.renderOrder = -5
        this.addStrip(mesh, samples[(start + end) >> 1])
      }
      if (track.index) continue
      const drives = w.lots.filter(l => w.nearest(l.plot.frame).track === track).map(l => l.plot)
      const entrance = (s: number, side: number) =>
        drives.some(p => p.side === side && Math.abs(p.driveS - s) < p.driveWidth / 2 + 1.25)
      for (let start = 0; start < track.length; start += SEG * 3) {
        const f = new Strips(0)
        for (let j = start; j < Math.min(track.length, start + SEG * 3); j += SEG)
          trafficCalming(f, j, 'island')
        for (let s = start; s < Math.min(track.length, start + SEG * 3); s += 2) {
          if (junctions.some(p => Math.abs(p.s - s) < 14)) continue
          const r = w.frame(s),
            odd = roadsideSign(s, 'island')
          if (odd.s === s) sign(f, entrance(s, odd.side) ? w.frame(s - 7) : r, odd.side, odd.index + 3)
          if (s % STUD.step === 0)
            for (const side of [-1, 1]) {
              stud(f, r, side * STUD.inner, 1)
              stud(f, r, side * STUD.outer, 0)
              if (s % 36 === 0 && !entrance(s, side)) {
                f.post(r, side * 4.85, 0.76, 0.1)
                f.panel(w.frame(s - 0.06), side * 4.85, 0.65, 0.09, 0.18, 2, side < 0 ? 1 : 0)
              }
            }
          const outside = r.curve > 0 ? -1 : 1
          if (s % 24 === 0 && Math.abs(r.curve) > 0.012 && !entrance(s, outside))
            sign(f, r, outside, r.curve > 0 ? 2 : 1)
        }
        if (!f.vertices.length) continue
        const mesh = f.mesh(this.mats.fixtures)
        mesh.renderOrder = -3
        this.addStrip(mesh, w.frame(start + SEG * 1.5))
        this.markers.push(f.markers)
      }
    }
  }
  private tile(x: number, z: number, center: Place) {
    const w = island(),
      land = new Grid(0)
    const lots = w.lots.filter(l => distance(l.center, center) < PATCH)
    const yards: number[] = []
    for (let j = PATCH; j >= 0; j -= STEP) {
      for (let i = 0; i <= PATCH; i += STEP) {
        const p = { x: x + i, z: z + j },
          region = w.region(p)
        let lawn = 0,
          bed = [0, 0, 0, 0]
        for (const { plot } of lots) {
          const r = plot.frame,
            dx = p.x - r.x,
            dz = p.z - r.z
          const u = dx * r.sin - dz * r.cos,
            v = plot.side * (dx * r.cos + dz * r.sin)
          if (v < 4 || v > 30 || Math.abs(u) > 16) continue
          bed = [u, v, plot.width, plot.drive]
          lawn = smooth(4, 8, v) * (1 - smooth(11, 15, Math.abs(u))) * (1 - smooth(25, 30, v))
          break
        }
        yards.push(...bed)
        land.v({ ...p, y: w.height(p) - GROUND_INSET }, p.x + 2048, p.z, region.canyon, region.coast)
        land.colors[land.colors.length - 1] = 1 - lawn
      }
      if (j < PATCH) land.row(PATCH / STEP + 1)
    }
    const mesh = meshFromSurface(land.finish(), this.mats.land)
    mesh.geometry.setAttribute('yard', new T.Float32BufferAttribute(yards, 4))
    mesh.renderOrder = -4
    this.root.add(mesh)
    return mesh
  }
  hide() {
    this.root.visible = false
    this.prev.x = Infinity
  }
  update(p: Place, quality: number, decor: Decor, height = 0, reach = 0, halfHeight = 0) {
    this.root.visible = true
    const extent = Math.max(216, reach + 30)
    if (
      this.quality === quality &&
      this.lastDecor === decor &&
      this.extent === extent &&
      this.altitude === height &&
      distance(this.prev, p) < 1.25
    )
      return
    if (!this.root.children.length) this.build()
    this.extent = extent
    this.altitude = height
    const w = island()
    for (const { mesh, center } of this.strips)
      mesh.visible = distance(p, center) < extent + 126 && (mesh.layers.isEnabled(3) || height < 580)
    for (const { mesh, center } of this.floor) mesh.visible = distance(p, center) < extent + PATCH + 54
    this.forest.islandBatches(this.markers, p.x, p.z)
    const above = smooth(4, 31, height)
    // Instanced meshes cannot rely on Three's per-object frustum culling.
    // Include the shadows of trees just beyond the viewport.
    const halfWidth = Math.sqrt(Math.max(0, reach * reach - halfHeight * halfHeight))
    for (const { center, plants } of this.groves) {
      if (distance(p, center) > extent + TILE) continue
      if (
        height > 150 &&
        (Math.abs(center.x - p.x) > halfWidth + 140 || Math.abs(center.z - p.z) > halfHeight + 140)
      )
        continue
      for (const { prop: a, model } of plants) {
        const d = distance(a, p)
        if (d > extent) continue
        if (a.kind === 'tree') {
          const limit = 16 + quality * 8 + hash(a.seed) * 8
          const range = Math.hypot(d, height * 0.32)
          const fade = Math.abs(range - limit) < 6 ? limit : 0
          if (range < limit + 6) this.forest.append(model, 0, model.id, model.rotation, fade)
          if (range > limit - 6) {
            let rotation = model.rotation
            if (above < 1) {
              const face = Math.atan2(p.x - a.x, p.z - a.z)
              rotation = face + wrapAngle(model.rotation - face) * above
            }
            this.forest.append(model, 0, 'far' + model.id[4], rotation, fade)
          }
        } else {
          // Keep the actual boulders and bushes while they resolve to a pixel.
          const limit = (a.kind === 'rock' ? 140 : 58) + above * extent
          const cut = a.size / (a.kind === 'rock' ? 0.0019 : 0.0045)
          if (d < limit + 5 && height < cut) {
            const fade = smooth(cut * 0.72, cut, height)
            this.forest.append(model, 0, model.id, model.rotation, fade > 0 ? -fade : limit)
          }
        }
      }
    }
    // Local ground cover follows the same deterministic lattice from any direction.
    if (height < 65)
      for (let z = 2 * Math.floor(p.z / 2) - 34; z <= p.z + 35; z += 2)
        for (let x = 2 * Math.floor(p.x / 2) - 34; x <= p.x + 35; x += 2) {
          const seed = x * 1979 + z * 19,
            at = { x: x + hash(seed), z: z + hash(seed + 1) }
          if (distance(at, p) > 34 || w.coast(at) < 16 || !w.canGrow(at)) continue
          const canyon = w.region(at).canyon,
            grass = canyon < 0.5
          if (!grass && hash(seed + 5) > 0.14) continue
          const size = 0.47 + hash(seed + 7) * 0.72
          const plant = {
            ...at,
            canyon,
            y: w.height(at) - 0.13,
            width: 1.75 * size,
            size,
            tint: 0.7 + hash(seed + 2) * 0.45,
            id: grass ? (hash(seed + 3) < 0.17 ? 'fern' : 'grass') : 'brush',
            rotation: hash(seed + 4) * 6.28,
          }
          const fade = smooth(30, 65, height)
          this.forest.append(
            plant,
            0,
            plant.id,
            plant.rotation,
            fade > 0 ? -Math.max(fade, smooth(21, 33, distance(at, p))) : 31,
          )
        }
    this.forest.flush()
    if (decor !== this.lastDecor) {
      for (const house of this.homes.values()) dispose(house)
      this.homes.clear()
    }
    for (const lot of w.lots) {
      let mesh = this.homes.get(lot)
      if (!mesh) {
        const surface = residence(lot.plot, 0, decor)
        mesh = meshFromSurface(surface, this.mats.homes)
        illuminate(mesh, this.mats, surface)
        mesh.renderOrder = -2
        this.homes.set(lot, mesh)
        this.root.add(mesh)
      }
      mesh.visible = distance(lot.center, p) < extent + 25
    }
    this.lastDecor = decor
    this.prev = { x: p.x, z: p.z }
    this.quality = quality
  }
}
