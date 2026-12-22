import { type Details, Finish as F, type XYZ } from './details'
import { type Plot } from './plots'
import { type Decor } from './decor'
import { hash, random } from './route'

const tau = Math.PI * 2
const black = 0x201f25,
  velvet = 0xaf1224,
  brass = 0xd5a253,
  snow = 0xe9edee
const warm: XYZ = [1, 0.54, 0.145],
  amber: XYZ = [1, 0.225, 0.018],
  purple: XYZ = [0.39, 0.04, 1]
const ruby: XYZ = [1, 0.012, 0.016],
  green: XYZ = [0.024, 1, 0.32],
  blue: XYZ = [0.03, 0.24, 1],
  ice: XYZ = [0.39, 0.8, 1]
const winter = [
  [warm, ruby, green, blue, warm, purple],
  [ice, blue, ice, warm],
  [ruby, warm, green, warm],
  [warm, ice, warm],
]
const autumn = [
  [amber, amber, amber, purple],
  [amber, warm, amber, amber],
  [purple, amber, purple, amber, amber],
]
type Spill = (x: number, y: number, z: number, power: number, tint: XYZ) => void
type Porch = {
  entrance: number
  porch: number
  mid: number
  w: number
  garageFront: number
  gw: number
  eave: number
  fence: number
}

// All dimensions are metres in the house's local frame. Keep the random
// stream separate so changing a display never changes the house under it.
export class Holiday {
  bulbs: number[] = []
  private rand: () => number
  private palette: XYZ[]
  private christmas: boolean
  private beat: number
  private wireIndex = 0
  constructor(
    private m: Details,
    private lot: Plot,
    mode: Exclude<Decor, 0>,
    private light: Spill,
  ) {
    this.rand = random(lot.seed ^ 829363)
    this.christmas = mode === 1
    this.beat = hash(lot.seed ^ 74051) * tau
    const options = this.christmas ? winter : autumn
    this.palette = options[lot.frame.s === 48 ? 0 : Math.floor(this.rand() * options.length)]
  }
  private lamp(p: XYZ, c: XYZ, d = 0.058, phase = -1) {
    this.bulbs.push(...p, ...c, d, phase)
  }
  // A Christmas controller drives two opposing sets of bulbs. Give each
  // address its own clock offset. Halloween shares a fault across a short
  // run of cable so the lights cut out in patches, not one pixel at a time.
  private strand(p: XYZ, c: XYZ, d: number, index: number) {
    const phase = this.christmas
      ? (this.beat + (index % 2) * Math.PI) % tau
      : hash(this.lot.seed ^ Math.floor(this.wireIndex++ / 14)) * tau
    this.lamp(p, c, d, phase)
  }
  // A cable sags between its clips, with individual bulbs following the arc.
  string(a: XYZ, b: XYZ, sag = 0, spacing = 0.16, palette = this.palette) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2]
    // Even spans keep the alternation intact at each clip and around loops.
    const n = 2 * Math.max(1, Math.round(Math.hypot(dx, dy, dz) / (2 * spacing)))
    const start = Math.floor(this.rand() * palette.length)
    const point = (t: number): XYZ => [a[0] + dx * t, a[1] + dy * t - sag * 4 * t * (1 - t), a[2] + dz * t]
    const sections = sag ? 5 : 1
    for (let j = 0; j < sections; j++)
      this.m.beam(point(j / sections), point((j + 1) / sections), 0.019, 0x243022)
    for (let j = 0; j < n; j++) {
      const p = point((j + 0.5) / n)
      p[1] -= 0.026
      p[2] -= 0.014
      this.strand(p, palette[(j + start) % palette.length], 0.065, j)
    }
  }
  private ball(p: XYZ, r: XYZ, paint: number, finish: number = F.paint, n = 10) {
    this.m.patch(n, Math.max(4, Math.ceil(n * 0.58)), paint, finish, (u, v) => {
      const a = u * tau,
        h = (v - 0.5) * 3.137,
        w = Math.cos(h)
      return [p[0] + Math.sin(a) * w * r[0], p[1] + Math.sin(h) * r[1], p[2] - Math.cos(a) * w * r[2]]
    })
  }
  private barrel(x: number, y: number, z: number, r: number, h: number, c: number, finish: number = F.paint) {
    this.m.patch(12, 3, c, finish, (u, v) => {
      const w = v === 0 || v === 1 ? 0.001 : r
      return [x + Math.sin(u * tau) * w, y + (v > 0.5 ? h : 0), z + Math.cos(u * tau) * w]
    })
  }
  private star(x: number, y: number, z: number, r: number) {
    const phase = this.rand() * tau
    const point = (j: number): XYZ => {
      const a = (j * Math.PI) / 5,
        w = r * (j % 2 ? 0.45 : 1)
      return [x + Math.sin(a) * w, y + Math.cos(a) * w, z]
    }
    for (let i = 0; i < 10; i++) {
      const a = point(i),
        b = point(i + 1),
        c: XYZ = [x, y, z - r * 0.22]
      this.m.quad(a, b, c, c, i % 2 ? 0xffc746 : 0xffebaa, F.star, 1, 0)
      // The shader reads one phase for every facet of this particular star.
      const uv = this.m.uv
      for (let k = 1; k < 8; k += 2) uv[uv.length - k] = phase
      if (i % 2 === 0) this.lamp(a, warm, r * 0.18, phase)
    }
    this.lamp([x, y, z - r * 0.23], warm, r * 0.39, phase)
  }
  private fir(x: number, z: number, height: number) {
    const m = this.m
    m.box(x, 0.47, z, 0.22, 0.97, 0.22, 0x6a3923, F.cedar)
    // Uneven whorls of branches overlap, with needle clusters extending
    // beyond the silhouette. Light strings sit just outside each whorl.
    const tiers = 8
    for (let k = 0; k < tiers; k++) {
      const t = k / tiers,
        y = 0.45 + t * (height - 0.51)
      const r = height * 0.275 * (1 - 0.91 * t),
        rise = Math.min(height - y, height * (0.285 - 0.048 * t))
      const phase = this.rand() * tau
      m.patch(21, 3, k % 2 ? 0x174c2d : 0x205035, F.fir, (u, v) => {
        const a = u * tau
        const w = (1 - v * 0.97) * r * (0.96 + 0.085 * Math.cos(9 * a + phase) + 0.054 * Math.sin(13 * a))
        return [
          x + Math.sin(a) * w,
          y + v * rise + 0.11 * (1 - v) * Math.sin(a * 7 + phase),
          z - Math.cos(a) * w,
        ]
      })
      const tips = Math.floor(8 + 9 * (1 - t))
      for (let i = 0; i < tips; i++) {
        const a = (i * tau) / tips + phase,
          dx = Math.sin(a),
          dz = -Math.cos(a)
        const corner = (s: number, top: number): XYZ => {
          const w = r * (top ? 1.17 : 0.48),
            q = s * Math.min(0.35, 0.45 * r)
          return [x + dx * w - dz * q, y + rise * (top ? -0.077 : 0.38) + 0.04 * dx, z + dz * w + dx * q]
        }
        m.quad(corner(-1, 0), corner(1, 0), corner(-1, 1), corner(1, 1), 0x598f59, F.needles, 1, 1)
      }
      const n = 2 * Math.max(1, Math.round((tau * r) / 0.29))
      for (let i = 0; i < n; i++) {
        const a = phase + (i * tau) / n,
          rad = r * (1 + 0.034 * Math.sin(6 * a))
        const pos: XYZ = [
          x + Math.sin(a) * rad,
          y + 0.105 + 0.078 * Math.sin(5 * a + phase),
          z - Math.cos(a) * rad,
        ]
        if (i % 5 === 0 && k < 6) {
          this.ball(
            [pos[0], pos[1] - 0.127, pos[2]],
            [0.084, 0.093, 0.084],
            i % 2 ? 0xb10919 : brass,
            F.bauble,
            6,
          )
        }
        this.strand(pos, this.palette[i % this.palette.length], 0.082, i + k)
      }
    }
    this.star(x, height + 0.235, z, 0.46)
  }
  private present(x: number, z: number, size: number, paint: number, ribbon: number) {
    const h = size * (0.85 + 0.37 * this.rand())
    this.m.box(x, h * 0.5, z, size, h, size, paint, F.gift)
    this.m.box(x, h + 0.016, z, size + 0.052, 0.095, size + 0.052, paint, F.gift)
    this.m.box(x, h * 0.53, z, size + 0.066, h + 0.175, 0.107, ribbon, F.ribbon)
    this.m.box(x, h * 0.53, z, 0.107, h + 0.176, size + 0.067, ribbon, F.ribbon)
    for (const k of [-1, 1])
      this.ball([x + k * 0.107, h + 0.14, z], [0.139, 0.069, 0.076], ribbon, F.ribbon, 6)
    for (const k of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        this.lamp([x + k * size * 0.47, (h * (i + 0.5)) / 6, z - size * 0.51], warm, 0.033)
      }
    }
  }
  private snowman(x: number, z: number) {
    const m = this.m
    const face = (u: number, y: number, depth: number): XYZ => [
      x + u * 0.865 - depth * 0.5,
      y,
      z - u * 0.5 - depth * 0.865,
    ]
    this.ball([x, 0.56, z], [0.735, 0.69, 0.735], snow, F.frost, 15)
    this.ball([x, 1.4, z], [0.56, 0.573, 0.56], snow, F.frost, 14)
    this.ball([x, 2.132, z], [0.44, 0.434, 0.44], snow, F.frost, 15)
    for (const [h, d] of [
      [1.13, 0.511],
      [1.36, 0.562],
      [1.58, 0.531],
    ])
      this.ball(face(0, h, d), [0.057, 0.057, 0.057], black, 0, 6)
    for (const sign of [-1, 1]) {
      this.ball(face(sign * 0.157, 2.209, 0.41), [0.051, 0.062, 0.051], black, 0, 7)
      const end = face(sign * 1.09, 1.83 + sign * 0.161, 0.054)
      m.beam(face(sign * 0.39, 1.42, 0), end, 0.073, 0x573427)
      for (const j of [-1, 0, 1])
        m.beam(
          end,
          [end[0] + sign * (j * 0.106 + 0.12), end[1] + 0.211 - j * 0.099, end[2] - 0.047],
          0.038,
          0x583620,
        )
    }
    for (let j = -2; j <= 2; j++)
      this.ball(face(j * 0.076, 1.979 + 0.019 * j * j, 0.411), [0.029, 0.029, 0.028], black, 0, 6)
    m.patch(8, 1, 0xe76d15, F.paint, (u, v) =>
      face(
        0.091 * Math.cos(tau * u) * (1 - v),
        2.132 + 0.082 * Math.sin(tau * u) * (1 - v) - v * 0.048,
        0.405 + v * 0.342,
      ),
    )
    this.barrel(x, 1.762, z, 0.468, 0.169, velvet)
    m.beam(face(0.237, 1.828, 0.37), face(0.28, 1.266, 0.515), 0.176, velvet)
    this.barrel(x, 2.431, z, 0.51, 0.089, black)
    this.barrel(x, 2.466, z, 0.338, 0.426, black)
    this.barrel(x, 2.526, z, 0.35, 0.113, velvet)
  }
  private cane(x: number, z: number, side: number, height: number) {
    const radius = 0.225 * height
    // Follow a semicircle with a round tube. UV.y advances down the
    // shaft and through the crook without a break in the peppermint spiral.
    this.m.patch(7, 14, 0xfff7ed, F.candy, (u, v) => {
      const a = Math.max(0, (v * 14 - 1) / 13) * Math.PI
      const w = radius + Math.cos(u * tau) * 0.063
      return [
        x + side * (radius - w * Math.cos(a)),
        (v === 0 ? 0 : height) + w * Math.sin(a),
        z + 0.063 * Math.sin(u * tau),
      ]
    })
    this.lamp([x + side * radius, height + radius + 0.05, z], warm, 0.08)
  }
  private pumpkin(x: number, base: number, z: number, r: number, turn = -0.53) {
    const h = r * (0.74 + this.rand() * 0.22),
      y = base + h * 0.94
    this.m.patch(24, 10, this.rand() < 0.56 ? 0xe96009 : 0xff7912, F.pumpkin, (u, v) => {
      const a = (u - 0.5) * tau + turn
      const lat = (v - 0.5) * 3.137
      const w = r * Math.cos(lat) ** 0.78 * (1 - 0.072 * Math.cos(10 * tau * u))
      return [
        x + Math.sin(a) * w,
        y + Math.sin(lat) * h * (1 - 0.18 * Math.abs(Math.sin(lat)) ** 7),
        z - Math.cos(a) * w,
      ]
    })
    this.m.beam([x, y + h * 0.79, z], [x + 0.19 * r, y + h * 1.31, z + 0.1 * r], 0.24 * r, 0x544222)
    this.lamp(
      [x + Math.sin(turn) * r, y + 0.155 * h, z - Math.cos(turn) * r],
      amber,
      r * 0.17,
      this.rand() * tau,
    )
  }
  private ghost(x: number, y: number, z: number, size: number) {
    const m = this.m
    m.beam([x, y, z], [x, y - 0.36 * size, z], 0.014, 0x837c72)
    m.patch(19, 8, 0xdcd7c6, F.shroud, (u, v) => {
      const a = (u - 0.5) * tau - 0.38
      const w =
        size *
        (0.36 + 0.21 * (1 - v) ** 2 + 0.075 * Math.cos(7 * a + v * 4) * (1 - v)) *
        Math.sqrt(1 - Math.max(0, v - 0.76) ** 2 / 0.058)
      return [
        x + w * Math.sin(a) - 0.13 * size * (1 - v),
        y - size * (0.34 + (1 - v) * 1.53 + 0.102 * Math.sin(7 * a) * (1 - v) ** 4),
        z - w * Math.cos(a),
      ]
    })
  }
  private spider(x: number, y: number, z: number, scale: number) {
    const m = this.m
    m.quad(
      [x - 2 * scale, y - 1.62 * scale, z],
      [x + 2 * scale, y - 1.62 * scale, z],
      [x - 2 * scale, y + 1.51 * scale, z],
      [x + 2 * scale, y + 1.51 * scale, z],
      0xdeddd8,
      F.cobweb,
      1,
      1,
    )
    const local = (a: number, b: number, c: number): XYZ => [x + a * scale, y + b * scale, z - c * scale]
    this.ball(local(0, 0.15, 0.16), [0.37 * scale, 0.448 * scale, 0.31 * scale], 0x20151f)
    this.ball(local(0, -0.204, 0.35), [0.245 * scale, 0.25 * scale, 0.25 * scale], 0x170e19)
    for (const k of [-1, 1]) {
      const eye = local(0.106 * k, -0.177, 0.59)
      this.lamp(eye, ruby, 0.094, this.beat)
      for (let j = 0; j < 4; j++) {
        const at = local(k * 0.12, 0.173 - j * 0.082, 0.22)
        const elbow = local(k * (0.64 + 0.16 * Math.sin(j)), 0.85 - 0.37 * j, 0.34)
        const end = local(k * (0.97 + 0.273 * Math.sin(j)), 0.59 - 0.48 * j, 0.022)
        m.beam(at, elbow, 0.083 * scale, 0x18101a)
        m.beam(elbow, end, 0.067 * scale, 0x18101a)
        m.beam(end, local(k * (1.17 + 0.29 * Math.sin(j)), 0.39 - 0.48 * j, 0.035), 0.038 * scale, 0x18101a)
      }
    }
  }
  private headstone(x: number, z: number, w: number) {
    const m = this.m,
      h = 1.68 * w
    const point = (u: number, v: number): XYZ => [
      x + (u - 0.5) * w,
      v * (h + w * Math.sqrt(Math.max(0, 0.25 - (u - 0.5) ** 2))),
      z,
    ]
    m.patch(12, 1, 0x8a8786, F.headstone, point)
    m.box(x, h / 2, z + 0.088, w, h, 0.15, 0x797472)
    m.box(x, 0.097, z, w + 0.244, 0.225, 0.46, 0x696669)
    for (let i = 0; i < 12; i++) m.beam(point(i / 12, 1), point((i + 1) / 12, 1), 0.087, 0x6e686c)
  }
  // A bolted garden skeleton, with an articulated jaw and jointed limbs.
  private skeleton(x: number, z: number, height: number) {
    const m = this.m
    const scale = height / 4.3,
      bone = 0xc8b89c
    const at = (u: number, y: number, d = 0): XYZ => [
      x + scale * (0.916 * u - 0.4 * d),
      y * scale,
      z - scale * (0.4 * u + 0.916 * d),
    ]
    const part = (p: XYZ, w: number, h: number, b: number, paint = bone) =>
      this.ball(p, [w * scale, h * scale, b * scale], paint, F.paint, 9)
    const bar = (a: XYZ, b: XYZ, w = 0.093) => m.beam(a, b, w * scale, bone)
    bar(at(0, 1.86), at(-0.11, 3.58), 0.13)
    bar(at(-0.62, 3.36), at(0.58, 3.27), 0.112)
    bar(at(-0.06, 3.28, 0.34), at(-0.03, 2.54, 0.33), 0.091)
    part(at(-0.166, 3.979, 0.045), 0.393, 0.422, 0.361)
    part(at(-0.14, 3.668, 0.122), 0.262, 0.245, 0.231)
    for (const k of [-1, 1]) {
      part(at(-0.15 + 0.152 * k, 3.929, 0.358), 0.119, 0.134, 0.092, 0x2b1816)
      this.lamp(at(-0.154 + 0.16 * k, 3.92, 0.454), ruby, 0.093, (this.beat + Math.PI) % tau)
      part(at(0.22 * k, 1.984), 0.207, 0.232, 0.166)
      for (let i = 0; i < 5; i++) {
        const y = 3.196 - i * 0.158,
          w = (0.364 + 0.13 * Math.sin(i * 0.774)) * k
        const a = at(-0.08, y),
          b = at(w - 0.06, y - 0.052, 0.031),
          c = at(w * 0.71 - 0.046, y - 0.113, 0.306)
        bar(a, b, 0.064)
        bar(b, c, 0.062)
        bar(c, at(-0.06, y - 0.055, 0.369), 0.057)
      }
      const ankle = at(0.564 * k, 0.141),
        knee = at(0.391 * k, 1.018, 0.135),
        hip = at(0.28 * k, 1.907)
      part(knee, 0.14, 0.146, 0.119)
      part(at(0.56 * k, 0.091, 0.156), 0.143, 0.094, 0.271)
      bar(hip, knee, 0.126)
      bar(knee, ankle, 0.113)
      bar(at(0.464 * k, 0.997, 0.102), at(0.642 * k, 0.158), 0.051)
      const elbow = at(0.994 * k, 2.77 + k * 0.405, 0.006)
      const wrist = at(1.298 * k, 2.84 + k * 0.831, 0.354)
      part(elbow, 0.115, 0.117, 0.114)
      bar(at(0.579 * k, 3.32), elbow, 0.105)
      bar(elbow, wrist, 0.079)
      bar(at(0.914 * k, 2.749 + k * 0.405), at(1.198 * k, 2.84 + k * 0.831, 0.35), 0.052)
      part(wrist, 0.116, 0.142, 0.125)
      for (let i = -2; i <= 2; i++)
        bar(wrist, at((1.49 + i * 0.077) * k, 2.873 + k * 0.998 + i * 0.107, 0.542), 0.04)
    }
    part(at(-0.152, 3.754, 0.372), 0.057, 0.072, 0.066, 0x342425)
    part(at(-0.152, 3.59, 0.366), 0.162, 0.055, 0.035, 0x392522)
    for (let k = -2; k <= 2; k++)
      bar(at(-0.142 + 0.052 * k, 3.625, 0.397), at(-0.142 + 0.052 * k, 3.559, 0.402), 0.03)
  }
  private wreath(x: number, y: number, z: number, r: number) {
    this.m.patch(18, 5, 0x204323, F.fir, (u, v) => {
      const a = tau * u,
        w = r * (1 + 0.23 * Math.cos(v * tau))
      return [x + Math.sin(a) * w, y + Math.cos(a) * w, z + 0.234 * r * Math.sin(v * tau)]
    })
    for (let i = 0; i < 16; i++) {
      const a = (tau * i) / 16
      this.strand([x + Math.sin(a) * r, y + Math.cos(a) * r, z - 0.25 * r], i % 3 ? warm : ruby, 0.047, i)
    }
    for (const k of [-1, 1]) {
      this.ball([x + 0.26 * r * k, y - r * 0.92, z - r * 0.305], [r * 0.34, r * 0.199, r * 0.147], velvet)
      this.m.beam([x, y - r, z - 0.27 * r], [x + k * r * 0.325, y - r * 1.63, z - 0.27 * r], 0.112, velvet)
    }
  }
  private fence(a: number, b: number, y: number, z: number) {
    const n = Math.max(1, Math.round(Math.abs(b - a) / 2.06))
    for (let i = 0; i < n; i++) {
      const start = a + ((b - a) * i) / n,
        end = a + ((b - a) * (i + 1)) / n
      this.string([start, y, z], [end, y, z], 0.164, 0.155)
    }
  }
  porch({ entrance, porch, mid, w, garageFront, gw, eave, fence }: Porch) {
    const { drive, driveWidth, width, front } = this.lot
    const g = Math.sign(drive)
    const at = porch - 0.365,
      z = garageFront - 0.24
    this.fence(mid - w * 0.52, mid + w * 0.52, 2.92, at)
    this.string([drive - gw * 0.44, 2.732, z], [drive + gw * 0.44, 2.732, z], 0.068, 0.134)
    const gate = driveWidth * 0.5 + 0.32
    this.fence(-g * width, entrance - 0.88 * g, fence + 0.12, 8.708)
    this.fence(entrance + 0.88 * g, drive - gate * g, fence + 0.12, 8.708)
    this.fence(drive + gate * g, g * width, fence + 0.12, 8.708)
    for (const k of [-1, 1]) {
      for (const post of [mid + k * (w * 0.5 - 0.34), entrance + k * 1.17]) {
        for (let i = 0; i < 16; i++) {
          const a = i * 1.05
          this.strand(
            [post + Math.sin(a) * 0.138, 0.72 + i * 0.134, porch + 0.13 - 0.14 * Math.cos(a)],
            this.palette[i % this.palette.length],
            0.059,
            i,
          )
        }
      }
    }
    const twinkle = this.christmas
    const tree = -g * (width - 2.44 - 0.49 * this.rand()),
      figure = g * (width - 1.79 - 0.44 * this.rand())
    const center = (entrance + drive - g * gate) * 0.5
    if (twinkle) {
      this.fir(tree, 10.46, 4.72 + this.rand() * 1.56)
      this.snowman(figure, 9.94)
      this.wreath(entrance, 1.876, front - 0.395, 0.431)
      this.star(drive, eave + 1.263, z - 0.26, 0.418)
      for (const k of [-1, 1]) {
        this.star(mid + k * w * 0.295, 2.43, at - 0.059, 0.314)
        this.cane(entrance + 1.2 * k, 9.21, k, 1.59)
        this.cane(drive + k * (gate + 0.254), 10.85, k, 1.37)
      }
      this.present(tree + g * 0.82, 8.247, 0.895, 0xc92b2e, brass)
      this.present(tree - g * 0.365, 8.246, 0.784, 0x154dab, 0xf9dfa0)
      this.present(center, 9.84, 1.013, 0xc18c26, velvet)
      if (this.rand() < 0.7) this.wreath(drive, 1.23, z - 0.032, 0.547)
    } else {
      this.spider(drive, eave + 0.475, z - 0.239, 1.01)
      this.skeleton(tree, 10.47, 4.35 + this.rand() * 0.83)
      this.headstone(figure, 9.83, 1.039)
      this.headstone(tree + g * 1.71, 9.89, 0.914)
      this.ghost(mid + w * 0.28, 2.781, at + 0.242, 0.991)
      this.ghost(mid - w * 0.28, 2.781, at + 0.21, 1.104)
      this.pumpkin(center, 0, 9.752, 0.904)
      this.pumpkin(figure - g * 0.723, 0, 8.224, 0.582)
      this.pumpkin(tree + g * 1.298, 0, 8.27, 0.62)
      this.pumpkin(tree + g * 2.272, 0, 8.324, 0.431)
      for (const k of [-1, 1]) {
        this.pumpkin(entrance + 1.29 * k, 0, 8.192, 0.398)
        this.pumpkin(entrance + k * 1.508, 0, 10.049, 0.638)
        this.pumpkin(drive + k * (gate + 0.291), 0, 11.63, 0.503)
      }
    }
    this.light(entrance, 1.97, porch - 0.32, 1.76, twinkle ? warm : amber)
    this.light(tree, twinkle ? 2.1 : 3.1, 8.82, twinkle ? 2.6 : 5.38, twinkle ? ice : [1, 0.51, 0.26])
    this.light(figure, 1.42, 8.683, 1.68, twinkle ? warm : purple)
    this.light(drive, eave + 0.34, z - 0.93, 1.97, twinkle ? ice : purple)
    this.light(mid, 4.47, front - 1.79, 2.259, twinkle ? warm : purple)
    this.light(center, 1.248, 8.38, 1.587, twinkle ? ruby : amber)
  }
  balcony(wing: number, span: number, floor: number, h: number, lip: number, rail: number) {
    this.string(
      [0, floor + h + 0.146, lip - 0.211],
      [wing * (span + 0.24), floor + h + 0.146, lip - 0.211],
      0.057,
      0.147,
    )
    this.fence(wing * 0.856, wing * (span - 0.07), floor + 1.055, rail - 0.069)
    if (this.christmas) {
      for (const k of [0.22, 0.54, 0.8]) this.star(wing * span * k, floor + h - 0.461, lip - 0.105, 0.358)
    } else {
      this.ghost(wing * span * 0.26, floor + h, lip + 0.088, 1.325)
      this.pumpkin(wing * span * 0.67, floor + 0.08, rail + 0.708, 0.59)
    }
  }
  terrace(floor: number, balcony: number, foot: number) {
    const { drive, width, pool } = this.lot
    const g = Math.sign(drive),
      tree = g * 2.47,
      far = -g * (width - 1.35)
    const focus: XYZ = [tree, 2.24, 9.25]
    this.string([-width, 1.083, 8.764], [-width, 0.997, 21.633], 0.129)
    this.string([width, 1.083, 8.764], [width, 0.997, 21.633], 0.129)
    for (const k of [-1, 1]) {
      this.string([k * 0.747, 1.13, foot], [k * 0.747, floor + 1.08, balcony], 0.035, 0.142)
    }
    if (this.christmas) {
      this.fir(tree, 10.72, 4.56 + this.rand() * 0.729)
      this.snowman(g * (width - 2.24), 10.06)
      this.present(tree + 0.65 * g, 9.348, 0.747, 0x244aaf, brass)
      this.present(tree - 0.397 * g, 9.368, 0.619, 0xd02024, 0xfde398)
      for (const k of [-1, 1]) this.cane(k * 1.13, 8.696, k, 1.51)
      this.wreath(drive, floor + 1.63, balcony + 0.203, 0.625)
      if (!pool) this.fir(-g * 6.46, 12.375, 3.593)
    } else {
      this.skeleton(g * (width - 2.13), 10.8, 4.45)
      this.headstone(tree, 10.428, 1.049)
      this.spider(-g * 4.287, floor + 2.025, balcony + 0.62, 1.01)
      this.pumpkin(tree, 0, 9.15, 0.696)
      this.pumpkin(-g * 1.112, 0, 8.996, 0.572)
      this.pumpkin(far, 0, 10.312, 0.64)
      this.pumpkin(g * (width - 2.14), 0, 9.42, 0.72)
      for (let i = 0; i < 3; i++) this.pumpkin(-g * (2.07 + 3.92 * i), pool ? 0.156 : 0, 8.527, 0.327)
      if (!pool) this.headstone(-g * 5.99, 9.282, 0.947)
    }
    // Four accents fit alongside the eight existing terrace and pool lamps.
    this.light(...focus, 2.12, this.christmas ? ice : amber)
    this.light(
      g * (width - 2.33),
      this.christmas ? 1.81 : 3.16,
      8.837,
      this.christmas ? 2.28 : 5.36,
      this.christmas ? warm : [1, 0.51, 0.26],
    )
    this.light(-g * 3.664, floor + 1.594, balcony + 0.39, 2.537, this.christmas ? ice : purple)
    this.light(g * 4.977, floor + 0.536, balcony - 0.59, 1.89, this.christmas ? warm : amber)
  }
}
