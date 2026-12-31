import { Grid } from './surface'

export type XYZ = [number, number, number]
export const Finish = {
  paint: 0,
  siding: 1,
  shingle: 2,
  cedar: 3,
  garage: 4,
  window: 5,
  room: 6,
  mirror: 7,
  light: 8,
  pool: 9,
  picket: 10,
  brick: 11,
  paving: 12,
  decking: 13,
  tile: 14,
  navigation: 15,
  canvas: 16,
  shrub: 17,
  soffit: 18,
  sprig: 19,
  fir: 20,
  star: 21,
  bauble: 22,
  candy: 23,
  gift: 24,
  pumpkin: 25,
  cobweb: 26,
  shroud: 27,
  headstone: 28,
  ribbon: 29,
  frost: 30,
  needles: 31,
  sign: 32,
  reflector: 33,
  beacon: 34,
  streetLight: 35,
  chevron: 36,
  barricade: 37,
} as const

const channel = Array.from({ length: 256 }, (_, i) => Math.pow(i / 255, 2.2))

// Flat-shaded architectural details share one indexed buffer and shader.
// UVs are in metres. Store the finish in the integer part of red, keeping
// the rest of the vertex colour available for linear albedo.
export class Details extends Grid {
  constructor() {
    super(0)
  }
  quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, color: number, finish = 0, width?: number, height?: number) {
    const i = this.vertices.length / 3
    const w = width ?? Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const h = height ?? Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2])
    this.vertices.push(...a, ...b, ...c, ...d)
    this.uv.push(0, 0, w, 0, 0, h, w, h)
    const r = finish + 0.1 + channel[color >> 16] * 0.8,
      g = channel[(color >> 8) & 255],
      blue = channel[color & 255]
    for (let k = 0; k < 4; k++) this.colors.push(r, g, blue)
    this.face(i, i + 1, i + 2, i + 3)
  }
  // Shared vertices give curved surfaces smooth normals. UVs span the
  // entire patch so surface patterns stay continuous around a bend.
  patch(cols: number, rows: number, color: number, finish: number, sample: (u: number, v: number) => XYZ) {
    const r = finish + 0.1 + channel[color >> 16] * 0.8,
      g = channel[(color >> 8) & 255],
      b = channel[color & 255]
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const u = i / cols,
          v = j / rows
        this.vertices.push(...sample(u, v))
        this.colors.push(r, g, b)
        this.uv.push(u, v)
      }
      if (j) this.row(cols + 1)
    }
  }
  // Dimensions are full spans about the centre.
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, finish = 0) {
    const a = x - w / 2,
      b = x + w / 2,
      c = y - h / 2,
      e = y + h / 2,
      f = z - d / 2,
      g = z + d / 2
    this.quad([a, c, f], [b, c, f], [a, e, f], [b, e, f], color, finish, w, h)
    this.quad([a, c, g], [b, c, g], [a, e, g], [b, e, g], color, finish, w, h)
    this.quad([a, c, f], [a, c, g], [a, e, f], [a, e, g], color, finish, d, h)
    this.quad([b, c, f], [b, c, g], [b, e, f], [b, e, g], color, finish, d, h)
    this.quad([a, e, f], [b, e, f], [a, e, g], [b, e, g], color, finish, w, d)
    this.quad([a, c, f], [b, c, f], [a, c, g], [b, c, g], color, finish, w, d)
  }
  // A square-section beam between arbitrary endpoints.
  beam(a: XYZ, b: XYZ, w: number, color: number, finish = 0) {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2]
    const h = Math.hypot(x, z),
      length = Math.hypot(h, y)
    if (h < 1e-5) {
      this.box(a[0], (a[1] + b[1]) / 2, a[2], w, length, w, color, finish)
      return
    }
    const u: XYZ = [z / h, 0, -x / h]
    const v: XYZ = [(-y * x) / (length * h), h / length, (-y * z) / (length * h)]
    const corner = (p: XYZ, i: number, j: number): XYZ => [
      p[0] + (u[0] * i + v[0] * j) * w * 0.5,
      p[1] + v[1] * j * w * 0.5,
      p[2] + (u[2] * i + v[2] * j) * w * 0.5,
    ]
    for (const k of [-1, 1]) {
      this.quad(
        corner(a, k, 1),
        corner(b, k, 1),
        corner(a, k, -1),
        corner(b, k, -1),
        color,
        finish,
        length,
        w,
      )
      this.quad(
        corner(a, 1, k),
        corner(b, 1, k),
        corner(a, -1, k),
        corner(b, -1, k),
        color,
        finish,
        length,
        w,
      )
    }
  }
}
