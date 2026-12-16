import { landscape } from './landscape'
import { bathymetry } from './shore'
import type { Route } from './route'
import type { Tile } from './surface'

export type Task = { kind: 'land' | 'sea'; route: Route; base: number; id: number }
export type Reply = { id: number; data: Tile | Uint8Array }
self.onmessage = ({ data }: MessageEvent<Task>) => {
  const { base, route, kind, id } = data
  if (kind === 'land') {
    const tile = landscape(base, route)
    const buffers = tile.surfaces.flatMap(surface => Object.values(surface).map(a => a.buffer))
    self.postMessage({ id, data: tile }, { transfer: buffers })
  } else {
    const depth = new Uint8Array(512 * 1024)
    bathymetry(depth, base, route)
    self.postMessage({ id, data: depth }, { transfer: [depth.buffer] })
  }
}
