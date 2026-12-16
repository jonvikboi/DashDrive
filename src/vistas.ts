import * as T from 'three'
import type { Materials } from './assets'
import { biome, clamp, SEG, type Route } from './route'
import { meshFromSurface, NEAR } from './world'
import { landscape, SPAN, verge } from './landscape'
import type { Scenery } from './scenery'
class Panorama {
  objects: T.Mesh[] = []
  private road: T.Mesh
  private land: T.Mesh
  private front = 0
  private rear = 0
  constructor(
    readonly base: number,
    readonly route: Route,
    mats: Materials,
    queue: Scenery,
  ) {
    const tile = queue.take('land', base, route) ?? landscape(base, route)
    const textures = [mats.road, mats.land, mats.land, mats.ridges]
    this.objects = tile.surfaces.map((data, i) => meshFromSurface(data, textures[i]))
    this.road = this.objects[0]
    this.land = this.objects[1]
    const peaks = tile.surfaces[3]?.position
    if (peaks) {
      for (let i = 2; i < peaks.length; i += 3) {
        this.front = Math.max(this.front, peaks[i])
        this.rear = Math.min(this.rear, peaks[i])
      }
    }
    for (const mesh of this.objects) {
      mesh.layers.set(1)
      mesh.renderOrder = 3
    }
  }
  update(origin: number, nearEnd: number, s: number, horizon: number) {
    const skip = clamp(nearEnd - this.base, 0, SPAN) / 2
    this.road.geometry.setDrawRange(12 * skip, 12 * (SPAN / 2 - skip))
    this.land.geometry.setDrawRange(6 * (verge.length - 1) * skip, 6 * (verge.length - 1) * (SPAN / 2 - skip))
    // Keep streamed geometry resident, but stop sending fully fogged
    // blocks to the GPU. Include the actual bounds of overhanging rock.
    const ahead = this.base - s
    const coast = ahead < horizon + 32 && ahead + SPAN > -horizon - 32
    this.road.visible = this.land.visible = coast && skip < SPAN / 2
    this.objects[2].visible = coast
    if (this.objects[3])
      this.objects[3].visible = ahead - this.front < horizon + 16 && ahead - this.rear > -horizon - 16
    for (const m of this.objects) m.position.z = origin - this.base
  }
  dispose() {
    for (const m of this.objects) {
      m.removeFromParent()
      m.geometry.dispose()
    }
  }
}
export class Vistas {
  private blocks = new Map<number, Panorama>()
  constructor(
    private scene: T.Scene,
    private mats: Materials,
    private queue: Scenery,
  ) {}
  update(s: number, route: Route, origin: number, horizon: number) {
    const start = Math.floor(s / SPAN) * SPAN
    const visible =
      biome(s, route).forest < 1 || biome(s + 220, route).forest < 1 || biome(s - 75, route).forest < 1
    const end = Math.floor(s / SEG) * SEG + NEAR + SEG
    for (const [base, block] of this.blocks) {
      if (!visible || route !== block.route || base < start - SPAN || base > start + 2048) {
        block.dispose()
        this.blocks.delete(base)
      }
    }
    if (!visible) {
      // Allow several seconds of lead at the fastest possible road speed.
      const next = biome(s + 760, route).forest < 1
      const last = biome(s - 290, route).forest < 1
      if (next || last) {
        const at = Math.floor((s + (next ? 390 : -160)) / SPAN) * SPAN
        for (let i = at - SPAN; i <= at + 2048; i += SPAN) this.queue.prepare('land', i, route)
      }
      return
    }
    this.queue.prepare('land', start + 2560, route)
    this.queue.prepare('land', start - 1024, route)
    for (let i = start - SPAN; i <= start + 2048; i += SPAN) {
      let block = this.blocks.get(i)
      if (!block) {
        block = new Panorama(i, route, this.mats, this.queue)
        this.scene.add(...block.objects)
        this.blocks.set(i, block)
      }
      block.update(origin, end, s, horizon)
    }
  }
}
