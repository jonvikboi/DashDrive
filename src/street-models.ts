import { Details, Finish as F, type XYZ } from './details'
import { landmarks } from './island'
import { wirePoint, type Fixture } from './roadside'
import { hash } from './route'
import { BUS_STOP, LIMIT_50, LIMIT_80, TIMETABLE, PARKING, TRAIL, DETOUR } from './street-signs'

const steel = 0x89969c,
  iron = 0x36434a,
  rubber = 0x22282a,
  wood = 0x966340,
  cream = 0xf5f0db
const amber = 0xff9821,
  orange = 0xff5719,
  blue = 0x146480

// Build a whole roadside section in one buffer. X runs along the road,
// Z points away from it. All detail shares the existing shadow/depth pass.
export class StreetModels extends Details {
  private round(
    x: number,
    y: number,
    z: number,
    base: number,
    top: number,
    h: number,
    tint: number,
    finish = 0,
    steps = 9,
  ) {
    this.patch(steps, 1, tint, finish, (u, v) => {
      const a = 2 * Math.PI * u,
        r = base + (top - base) * v
      return [x + r * Math.sin(a), y + h * v, z + r * Math.cos(a)]
    })
  }
  private post(x: number, z: number, h: number) {
    this.box(x, h * 0.5 - 0.12, z, 0.089, h + 0.24, 0.086, steel)
    this.box(x, 0.08, z, 0.2, 0.24, 0.2, iron)
    for (const y of [0.52, 0.67]) this.box(x, y, z, 0.092, 0.075, 0.09, cream, F.reflector)
  }
  // Paint the actual face of the plate, never a second sheet on top of
  // it. Both sides have a solid edge and can cast shadows independently.
  private plate(
    center: XYZ,
    w: number,
    h: number,
    depth: number,
    edge: number,
    pigment: number,
    finish: number,
    face = 0,
  ) {
    const [x, y, z] = center
    const corner = (u: number, v: number, n: number): XYZ =>
      finish === F.barricade
        ? [x + u * w * 0.5, y + v * h * 0.5, z + n * depth * 0.5]
        : [x + n * depth * 0.5, y + v * h * 0.5, z - u * w * 0.5]
    for (const side of [-1, 1]) {
      this.quad(corner(side, -1, -1), corner(side, 1, -1), corner(side, -1, 1), corner(side, 1, 1), edge)
      this.quad(corner(-1, side, -1), corner(1, side, -1), corner(-1, side, 1), corner(1, side, 1), edge)
    }
    for (const k of [-1, 1]) {
      const side = k * (face || 1)
      const paint = !face || k === 1
      this.quad(
        corner(-1, -1, side),
        corner(1, -1, side),
        corner(-1, 1, side),
        corner(1, 1, side),
        paint ? pigment : edge,
        paint ? finish : 0,
        1,
        1,
      )
    }
  }
  // The front reads correctly for traffic approaching from either direction.
  private panel(x: number, y: number, z: number, w: number, h: number, index: number, face: number) {
    this.plate([x, y, z], w, h, 0.07, steel, cream, F.sign, face)
    for (let i = this.uv.length - 8; i < this.uv.length; i += 2) {
      this.uv[i] = ((index % 4) + 0.012 + 0.976 * this.uv[i]) / 4
      this.uv[i + 1] = (3 - Math.floor(index / 4) + 0.023 + 0.954 * this.uv[i + 1]) / 4
    }
    for (const dy of [-0.32, 0.32]) this.box(x - face * 0.051, y + dy * h, z, 0.041, 0.048, w * 0.93, iron)
  }
  private lamp(f: Fixture) {
    this.round(0, -0.3, 0, 0.107, 0.062, 7.33, steel)
    this.round(0, -0.12, 0, 0.174, 0.132, 1.23, iron)
    this.box(0, 0.092, 0, 0.34, 0.24, 0.34, steel)
    this.box(0, 0.63, -0.146, 0.124, 0.26, 0.03, steel)
    this.round(0, 0.91, 0, 0.146, 0.146, 0.081, cream, F.reflector)
    this.beam([0, 6.92, 0], [0, 7.35, -0.69], 0.105, steel)
    this.beam([0, 7.35, -0.69], [0, 7.49, -3.18], 0.096, steel)
    this.beam([0, 6.22, 0], [0, 7.41, -1.76], 0.055, iron)
    this.box(0, 7.44, -3.17, 0.44, 0.162, 1.11, iron)
    this.box(0, 7.357, -3.17, 0.48, 0.052, 1.16, steel)
    this.box(0, 7.296, -3.17, 0.38, 0.082, 0.92, hash(f.seed) < 0.65 ? 0xffdfaf : 0xe1f4ff, F.streetLight)
  }
  private pole(f: Fixture) {
    this.round(0, -0.4, 0, 0.16, 0.103, 8.69, 0x805237, F.cedar)
    this.box(0, 8.29, 0, 0.22, 0.064, 0.22, iron)
    for (const y of [0.35, 1.1, 6.55, 7.03])
      this.round(0, y, 0, y < 2 ? 0.16 : 0.128, y < 2 ? 0.16 : 0.128, 0.076, iron)
    this.box(0, 7.76, 0, 0.164, 0.155, 2.32, wood, F.cedar)
    for (const z of [-0.94, 0, 0.94]) {
      if (z) this.beam([0, 7.1, 0], [0, 7.72, z], 0.043, steel)
      this.round(0, 7.81, z, 0.068, 0.052, 0.29, 0x5e827e)
      for (const y of [7.89, 8.01]) this.round(0, y, z, 0.114, 0.081, 0.055, 0x99b5ac)
    }
    if (hash(f.seed + 2) < 0.37) {
      this.box(0, 5.73, 0.3, 0.48, 1.04, 0.45, 0x727977)
      this.box(0, 6.25, 0.3, 0.53, 0.06, 0.49, steel)
      for (const side of [-1, 1])
        for (let n = 0; n < 4; n++) this.box(side * 0.247, 5.74, 0.14 + n * 0.105, 0.052, 0.79, 0.052, iron)
      this.beam([0, 6.26, 0.43], [0, 7.74, 0.73], 0.032, rubber)
    }
    this.box(0, 1.57, -0.162, 0.16, 0.25, 0.018, amber, F.reflector)
  }
  private bench(x: number, z: number, w: number) {
    for (const sign of [-1, 1]) {
      const a = x + sign * w * 0.37
      this.box(a, 0.28, z, 0.075, 0.51, 0.38, iron)
      this.beam([a, 0.34, z + 0.16], [a, 1.04, z + 0.29], 0.069, iron)
    }
    for (let i = 0; i < 4; i++) {
      this.box(x, 0.53, z - 0.195 + i * 0.134, w, 0.061, 0.115, wood, F.cedar)
      this.box(x, 0.666 + i * 0.121, z + 0.19 + i * 0.021, w, 0.103, 0.048, wood, F.cedar)
    }
  }
  private stop(f: Fixture) {
    const bus = f.kind === 'shelter'
    const paint = bus ? blue : 0x40594c
    this.box(0, -0.284, 0, 5.65, 0.7, 2.08, 0x98958b, F.paving)
    this.bench(-0.46, 0.25, 2.45)
    this.post(2.34, -0.74, 2.7)
    this.panel(
      2.34 + f.side * 0.086,
      2.36,
      -0.74,
      bus ? 1 : 0.67,
      bus ? 0.54 : 0.69,
      bus ? BUS_STOP : PARKING,
      f.side,
    )
    this.round(1.52, 0.06, 0.18, 0.25, 0.266, 0.89, paint)
    this.round(1.52, 0.9, 0.18, 0.28, 0.29, 0.09, rubber)
    this.box(1.52, 0.98, 0.18, 0.45, 0.05, 0.45, iron)
    if (!bus) return
    for (const z of [-0.74, 0.79])
      for (const x of [-2.44, 1.17]) this.box(x, 1.29, z, 0.098, 2.68, 0.095, iron)
    this.box(-0.63, 2.66, 0, 4.19, 0.19, 2.05, iron)
    this.box(-0.63, 2.76, 0, 4.26, 0.072, 2.1, steel)
    this.box(-0.63, 2.61, -1.01, 4.21, 0.2, 0.087, paint)
    this.box(-0.63, 2.54, -0.67, 2.2, 0.05, 0.084, 0xffe7c8, F.light)
    for (const x of [-1.84, -0.635, 0.57]) {
      this.box(x, 1.41, 0.79, 1.15, 2.2, 0.036, 0x627577, F.mirror)
      this.box(x + 0.57, 1.42, 0.79, 0.05, 2.28, 0.09, steel)
      this.box(x, 1.42, 0.757, 1.17, 0.063, 0.035, 0xbac8cc)
    }
    this.box(-2.43, 1.37, 0.026, 0.05, 2.27, 1.41, 0x748282, F.mirror)
    this.panel(-2.43 + f.side * 0.09, 1.47, 0.02, 0.98, 1.23, TIMETABLE, f.side)
  }
  private barrier(f: Fixture) {
    const timber = f.kind === 'trail'
    const n = timber ? 2 : 4,
      width = 2 * f.length
    for (let i = 0; i <= n; i++) {
      const x = -f.length + (width * i) / n
      this.box(x, 0.32, 0, 0.15, 1.1, 0.14, timber ? wood : steel, timber ? F.cedar : 0)
      if (i % 2 === 0) this.box(x, 0.84, -0.14, 0.11, 0.086, 0.044, amber, F.reflector)
    }
    if (timber) {
      for (const y of [0.38, 0.75]) this.box(0, y, -0.081, width, 0.126, 0.076, wood, F.cedar)
      this.post(-1.42, 0, 2.18)
      this.panel(-1.42 + f.side * 0.1, 1.83, 0, 1.1, 0.66, TRAIL, f.side)
    } else {
      this.box(0, 0.628, -0.089, width, 0.282, 0.061, 0x7b888d)
      for (const h of [0.52, 0.711]) this.box(0, h, -0.143, width, 0.082, 0.064, 0xb6bfc2)
      for (const x of [-1, 1])
        this.box(x * (f.length - 0.15), 0.635, -0.114, 0.28, 0.303, 0.144, amber, F.reflector)
    }
  }
  private chevron() {
    this.post(0, 0, 1.94)
    this.plate([0, 1.49, 0], 0.81, 1, 0.139, rubber, 0xffbf14, F.chevron)
  }
  private guide() {
    this.box(0, 0.17, 0, 0.13, 1.085, 0.149, cream)
    this.box(0, 0.89, 0, 0.139, 0.356, 0.156, rubber)
    for (const side of [-1, 1])
      this.box(0.072 * side, 0.895, 0, 0.013, 0.199, 0.103, side < 0 ? amber : cream, F.reflector)
    this.box(0, 1.124, 0, 0.137, 0.072, 0.158, orange)
  }
  cone() {
    this.box(0, 0.038, 0, 0.46, 0.076, 0.46, rubber)
    for (const [a, b, c] of [
      [0, 0.19, orange],
      [0.19, 0.31, cream],
      [0.31, 0.39, orange],
      [0.39, 0.475, cream],
      [0.475, 0.61, orange],
    ])
      this.round(0, 0.075 + a, 0, 0.18 - 0.24 * a, 0.18 - 0.24 * b, b - a, c, c === cream ? F.reflector : 0)
    return this.finish()
  }
  private works(f: Fixture) {
    for (const x of [-0.92, 0.92]) {
      this.box(x, 0.51, 0, 0.1, 1.1, 0.11, orange)
      this.box(x, 0.038, 0, 0.37, 0.12, 0.86, rubber)
      this.round(x, 1.02, 0, 0.102, 0.092, 0.185, amber, F.beacon)
    }
    for (const y of [0.42, 0.85]) this.plate([0, y, 0], 2.48, 0.254, 0.142, cream, orange, F.barricade)
    this.post(0, 0, 1.85)
    this.panel(f.side * 0.09, 1.53, 0, 1.2, 0.61, DETOUR, f.side)
  }
  add(f: Fixture, base = 0) {
    const start = this.vertices.length
    switch (f.kind) {
      case 'lamp':
        this.lamp(f)
        break
      case 'pole':
        this.pole(f)
        break
      case 'shelter':
      case 'lookout':
        this.stop(f)
        break
      case 'trail':
      case 'rail':
        this.barrier(f)
        break
      case 'works':
        this.works(f)
        break
      case 'guide':
        this.guide()
        break
      case 'chevron':
        this.chevron()
        break
      case 'board':
        for (const z of [-0.91, 0.91]) this.post(0, z, 2.95)
        this.panel(
          f.side * 0.11,
          2.36,
          0,
          2.94,
          1.36,
          Math.max(
            0,
            landmarks.findIndex(l => l.name === f.name),
          ),
          f.side,
        )
        break
      case 'limit':
        this.post(0, 0, 2.37)
        this.panel(0.103 * f.side, 1.96, 0, 0.71, 0.87, f.limit === 50 ? LIMIT_50 : LIMIT_80, f.side)
    }
    // A level shelter stands on a solid plinth. Long barriers and works
    // equipment follow the local grade instead of hovering on an incline.
    const slope = ['rail', 'trail', 'works'].includes(f.kind) ? f.grade : 0
    for (let i = start; i < this.vertices.length; i += 3) {
      const u = this.vertices[i],
        v = f.side * this.vertices[i + 2]
      this.vertices[i] = f.x + u * f.sin + v * f.cos
      this.vertices[i + 1] += f.y + u * slope
      this.vertices[i + 2] = base + f.z - u * f.cos + v * f.sin
    }
    if (f.next) {
      const next = f.next
      for (const d of [-0.94, 0, 0.94]) {
        const wire = (t: number): XYZ => {
          const p = wirePoint(f, next, d, t)
          return [p.x, p.y, p.z + base]
        }
        for (let i = 0; i < 9; i++) this.beam(wire(i / 9), wire((i + 1) / 9), 0.028, rubber)
      }
    }
  }
}
