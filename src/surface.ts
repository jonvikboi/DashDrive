import type { Route } from './route'
type Position = { x: number; y: number; z: number }
export type Surface = {
  position: Float32Array
  color: Float32Array
  normal: Float32Array
  uv: Float32Array
  index: Uint16Array | Uint32Array
  lamps?: Float32Array
  lampColors?: Float32Array
  bulbs?: Float32Array
}
export interface Tile {
  base: number
  route: Route
  surfaces: Surface[]
}

export class Grid {
  vertices: number[] = []
  indices: number[] = []
  uv: number[] = []
  colors: number[] = []
  normals: number[] = []
  constructor(protected base: number) {}
  v(p: Position, u: number, v: number, kind = 0, shade = 1, n?: Position) {
    this.vertices.push(p.x, p.y, p.z + this.base)
    this.uv.push(u, v)
    this.colors.push(kind, shade, 1)
    if (n) this.normals.push(n.x, n.y, n.z)
  }
  face(a: number, b: number, c: number, d: number) {
    this.indices.push(a, b, c, b, d, c)
  }
  row(columns: number) {
    const top = this.vertices.length / 3 - columns
    for (let i = top; i < top + columns - 1; i++) this.face(i - columns, i - columns + 1, i, i + 1)
  }

  // Accumulate area-weighted normals before transferring the buffers. The
  // render thread only needs to wrap these arrays as WebGL attributes.
  finish(): Surface {
    const p = new Float32Array(this.vertices)
    const index = p.length > 3 * 65535 ? new Uint32Array(this.indices) : new Uint16Array(this.indices)
    const n = this.normals.length ? new Float32Array(this.normals) : new Float32Array(p.length)
    if (!this.normals.length) {
      for (let i = 0; i < index.length; i += 3) {
        const a = index[i] * 3,
          b = index[i + 1] * 3,
          c = index[i + 2] * 3
        const ax = p[b] - p[a],
          ay = p[b + 1] - p[a + 1],
          az = p[b + 2] - p[a + 2]
        const bx = p[c] - p[a],
          by = p[c + 1] - p[a + 1],
          bz = p[c + 2] - p[a + 2]
        const x = ay * bz - az * by,
          y = az * bx - ax * bz,
          z = ax * by - ay * bx
        n[a] += x
        n[a + 1] += y
        n[a + 2] += z
        n[b] += x
        n[b + 1] += y
        n[b + 2] += z
        n[c] += x
        n[c + 1] += y
        n[c + 2] += z
      }
      for (let i = 0; i < n.length; i += 3) {
        const scale = 1 / (Math.sqrt(n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2]) || 1)
        n[i] *= scale
        n[i + 1] *= scale
        n[i + 2] *= scale
      }
    }
    return {
      position: p,
      index,
      normal: n,
      uv: new Float32Array(this.uv),
      color: new Float32Array(this.colors),
    }
  }
}
