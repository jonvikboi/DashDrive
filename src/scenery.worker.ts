import { landscape } from './landscape'
import { bathymetry } from './shore'
import { lotsInSection } from './plots'
import { residence } from './houses'
import type { Route } from './route'
import type { Tile } from './surface'
import type { Decor } from './decor'

export type Task = { kind: 'land' | 'sea' | 'homes'; route: Route; base: number; id: number; decor: Decor }
export type Reply = { id: number; data: Tile | Uint8Array }
self.onmessage = ({ data }: MessageEvent<Task>) => {
  const { base, route, kind, id } = data
  if (kind !== 'sea') {
    const tile: Tile =
      kind === 'land'
        ? landscape(base, route)
        : { base, route, surfaces: lotsInSection(base, route).map(lot => residence(lot, base, data.decor)) }
    const buffers = tile.surfaces.flatMap(surface => Object.values(surface).map(a => a.buffer))
    self.postMessage({ id, data: tile }, { transfer: buffers })
  } else {
    const depth = new Uint8Array(512 * 1024)
    bathymetry(depth, base, route)
    self.postMessage({ id, data: depth }, { transfer: [depth.buffer] })
  }
}
