import { Details, Finish as F, type XYZ } from './details'
import { type Plot } from './plots'
import type { Decor } from './decor'
import { Holiday } from './holiday'
import { island, roadHalfWidth, roadInset } from './island'
import { hash, point, random, road } from './route'

export const LOT_LIGHTS = 12

const ivory = 0xf2ede1,
  trim = 0xebe9df,
  iron = 0x323537,
  teak = 0xad7141
const siding = [0xf2efe4, 0xabbac1, 0x92a6a4, 0xdad2b9, 0xc1c7b8, 0xc1b6ab, 0xd8e0df, 0x728797]
const roofs = [0x554f50, 0x925d43, 0x876b5a, 0x48484f, 0x414953, 0x998477, 0x5b5653]
const doors = [0x643633, 0x293e4e, 0x36514d, 0x803f30, 0x2f3b42, 0x5b473d]

// Local X runs along the road, Z points into the lot. The two pitches,
// garage, porch and trim are built in this level frame, even on a hill.
class House extends Details {
  // Compact light data travels with the mesh through the scenery worker.
  private lamps = new Float32Array(4 * LOT_LIGHTS)
  private lampColors = new Float32Array(3 * LOT_LIGHTS)
  private nextLamp = 0
  private shine(x: number, y: number, z: number, power: number, tint?: XYZ) {
    this.lamps.set([x, y, z, power], this.nextLamp)
    this.lampColors.set(tint ?? (power < 0 ? [0.09, 0.67, 0.97] : [1, 0.54, 0.24]), (this.nextLamp / 4) * 3)
    this.nextLamp += 4
  }
  private holiday?: Holiday
  private rand: () => number
  private pick = (colors: number[]) => colors[Math.floor(this.rand() * colors.length)]
  constructor(
    private lot: Plot,
    decor: Decor,
  ) {
    super()
    this.rand = random(lot.seed ^ 1938)
    if (decor) this.holiday = new Holiday(this, lot, decor, this.shine.bind(this))
  }
  private pane(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    side: number,
    frame: number,
    modern = false,
    lit = this.rand() < 0.52,
  ) {
    const slab = (du: number, dy: number, out: number, W: number, H: number, D: number, c: number, f = 0) => {
      if (side) this.box(x + out * side, y + dy, z + du, D, H, W, c, f)
      else this.box(x + du, y + dy, z - out, W, H, D, c, f)
    }
    const edge = modern ? 0.064 : 0.093
    // Only the jambs and rails surround the glass. A filled frame 5 mm
    // behind the pane can win the depth test on the far side of the street.
    for (const sign of [-1, 1]) slab(0, sign * (h + edge) * 0.5, 0.024, w + edge * 1.7, edge, 0.094, frame)
    const col = modern ? 0x477585 : 0x405264
    const shader = lit ? F.room : F.window
    if (side)
      this.quad(
        [x + side * 0.076, y - h / 2, z - w / 2],
        [x + side * 0.076, y - h / 2, z + w / 2],
        [x + side * 0.076, y + h / 2, z - w / 2],
        [x + side * 0.076, y + h / 2, z + w / 2],
        col,
        shader,
      )
    else
      this.quad(
        [x - w / 2, y - h / 2, z - 0.076],
        [x + w / 2, y - h / 2, z - 0.076],
        [x - w / 2, y + h / 2, z - 0.076],
        [x + w / 2, y + h / 2, z - 0.076],
        col,
        shader,
      )
    // Project the side jambs over the pane. The recess catches direct sunlight.
    for (const sign of [-1, 1]) slab(sign * (w / 2 + 0.31 * edge), 0, 0.089, edge, h + 0.072, 0.109, frame)
    const divisions = modern ? Math.max(2, Math.round(w / 1.52)) : w > 1.7 ? 4 : 2
    for (let i = 1; i < divisions; i++)
      slab(w * (i / divisions - 0.5), 0, 0.09, modern ? 0.058 : 0.037, h, 0.051, frame)
    if (!modern) {
      slab(0, 0, 0.09, w, 0.05, 0.053, frame)
      slab(0, -h / 2 - 0.065, 0.074, w + 0.27, 0.1, 0.17, frame)
      slab(0, h / 2 + 0.07, 0.075, w + 0.25, 0.089, 0.142, frame)
    }
  }
  private lantern(x: number, y: number, z: number, brightness: number) {
    this.box(x, y, z - 0.077, 0.114, 0.291, 0.173, iron)
    this.box(x, y, z - 0.203, 0.157, 0.265, 0.148, 0xffdfa0, F.light)
    for (const k of [-1, 1]) {
      this.box(x, y + k * 0.152, z - 0.203, 0.213, 0.051, 0.209, iron)
      this.box(x + k * 0.078, y, z - 0.277, 0.018, 0.282, 0.021, iron)
    }
    this.box(x, y + 0.198, z - 0.203, 0.125, 0.069, 0.107, iron)
    this.shine(x, y, z - 0.44, brightness)
  }
  private downpipe(top: XYZ, x: number, z: number) {
    const y = top[1] - 0.327
    const pipe = 0xb4b3a8
    this.beam(top, [x, y, z], 0.109, pipe)
    this.box(x, (y + 0.165) / 2, z, 0.113, y - 0.13, 0.109, pipe)
    this.beam([x, 0.151, z], [x, 0.056, z - 0.239], 0.116, pipe)
    for (const t of [0.26, 0.87]) this.box(x, y * t, z, 0.132, 0.046, 0.133, 0x6c6b65)
  }
  private gable(
    x: number,
    z: number,
    y: number,
    width: number,
    depth: number,
    rise: number,
    wall: number,
    roof: number,
    sideways = false,
  ) {
    const p = (u: number, h: number, v: number): XYZ =>
      sideways ? [x + v, y + h, z + u] : [x + u, y + h, z + v]
    const e = width * 0.5,
      r = depth * 0.5
    for (const side of [-1, 1]) {
      const end = side * r
      this.quad(p(-e, 0, end), p(e, 0, end), p(0, rise, end), p(0, rise, end), wall, F.siding, width, rise)
      const edge = side * (e + 0.36)
      const bottom = (-0.36 * rise) / e
      this.quad(
        p(edge, bottom, -r - 0.31),
        p(edge, bottom, r + 0.31),
        p(0, rise, -r - 0.31),
        p(0, rise, r + 0.31),
        roof,
        F.shingle,
      )
      this.beam(p(edge, bottom - 0.06, -r - 0.33), p(edge, bottom - 0.06, r + 0.33), 0.16, trim)
      this.beam(
        p(edge + side * 0.078, bottom - 0.04, -r - 0.28),
        p(edge + side * 0.078, bottom - 0.04, r + 0.28),
        0.069,
        0x959692,
      )
      if (this.holiday) {
        if (!sideways) {
          const corner = p(edge, bottom, -r - 0.409),
            peak = p(0, rise, -r - 0.409)
          if (side < 0) this.holiday.string(corner, peak)
          else this.holiday.string(peak, corner)
        }
        if (!sideways || side < 0) {
          const front = p(edge + side * 0.098, bottom - 0.073, -r - 0.33)
          const back = p(edge + side * 0.098, bottom - 0.073, r + 0.33)
          if (side < 0) this.holiday.string(back, front)
          else this.holiday.string(front, back)
        }
      }
      for (const j of [-1, 1]) {
        this.beam(p(edge, bottom, j * (r + 0.31)), p(0, rise, j * (r + 0.31)), 0.155, ivory)
        this.beam(p(edge, bottom - 0.12, j * (r + 0.17)), p(0, rise - 0.12, j * (r + 0.17)), 0.135, trim)
      }
    }
    this.beam(p(0, rise, -r - 0.36), p(0, rise, r + 0.36), 0.134, roof)
  }
  private fanlight(entrance: number, front: number, top: number, wall: number, roof: number) {
    const pediment = 3.18 + this.rand() * 0.76
    this.gable(entrance, front + 1.32, top - 0.1, pediment, 3.86, 1.5, wall, roof)
    const bottom = 3.73
    this.box(entrance, (bottom + top) / 2, front - 0.328, pediment - 0.26, top - bottom, 0.66, wall, F.siding)
    this.pane(entrance, 4.86, front - 0.665, 1.73, 1.65, 0, trim)
    this.box(entrance, top + 0.39, front - 0.645, 0.64, 0.31, 0.1, 0x756a62, F.siding)
    // Fanlight in the projecting centre gable.
    const paneY = 5.746,
      radius = 0.862
    const fan = (a: number): XYZ => [
      entrance + Math.cos(a) * radius,
      paneY + Math.sin(a) * radius * 0.69,
      front - 0.755,
    ]
    for (let i = 0; i < 12; i++) {
      const a = fan((i * Math.PI) / 12),
        b = fan(((i + 1) * Math.PI) / 12),
        center: XYZ = [entrance, paneY, front - 0.755]
      this.quad(center, a, b, b, 0x405264, F.window)
      this.beam(a, b, 0.081, ivory)
      if (i % 3 === 0) this.beam(center, a, 0.032, ivory)
    }
  }
  private suburban() {
    const { drive, driveWidth, front, frame } = this.lot
    const g = Math.sign(drive),
      roof = this.pick(roofs),
      door = this.pick(doors)
    const style = frame.s === 48 ? 0 : Math.floor(hash(this.lot.seed + 491) * 3)
    const wall = this.pick(
      frame.region.canyon > 0.5 ? [0xeedac1, 0xb99f80, 0xf4e9d8, 0xe4c5a5, 0xabbac1] : siding,
    )
    const gw = driveWidth + 1.63,
      garage = drive - (g * gw) / 2
    const w = 8.4 + this.rand() * 1.52,
      depth = 7.3 + this.rand() * 1.47
    const mid = garage - g * (w / 2 - 0.2),
      far = mid - (g * w) / 2
    const z = front + depth / 2
    const top = 5.88 + this.rand() * 0.61
    const apron = 1.55 + this.rand() * 0.8
    const garageFront = front - apron
    const story = this.rand() < 0.39
    const eave = story ? top - 0.51 : 3.26
    const garageDepth = depth + apron - 0.35
    const garageMid = garageFront + garageDepth / 2
    // Main wing, projecting garage and load-bearing masonry plinth.
    this.box(mid, top / 2, z, w, top, depth, wall, F.siding)
    if (style === 2) {
      this.box(mid, 1.63, z, w + 0.05, 3.18, depth + 0.03, 0xba886a, F.brick)
      this.box(mid, 3.21, z, w + 0.12, 0.15, depth + 0.07, trim)
    }
    this.box(mid, 0.06, z, w + 0.11, 0.78, depth + 0.18, 0x90897f, F.brick)
    this.box(drive, eave / 2, garageMid, gw, eave, garageDepth, wall, F.siding)
    this.box(drive, 0.01, garageMid, gw + 0.11, 0.54, garageDepth + 0.04, 0x9f9488, F.brick)
    this.gable(mid, z, top, depth, w, 2.05 + this.rand() * 0.7, wall, roof, true)
    const pitch = 1.83 + this.rand() * 0.54
    this.gable(drive, garageMid, eave, gw, garageDepth, pitch, wall, roof)
    const corner = drive + g * gw * 0.5
    this.downpipe(
      [corner + g * 0.4, eave - (0.72 * pitch) / gw - 0.081, garageFront - 0.221],
      corner - g * 0.055,
      garageFront - 0.144,
    )
    const garageDoor = driveWidth + 0.33
    this.box(drive, 1.28, garageFront - 0.054, garageDoor + 0.27, 2.67, 0.13, trim)
    this.box(drive, 1.245, garageFront - 0.131, garageDoor, 2.43, 0.04, 0xd0d2cc, F.garage)
    const double = garageDoor > 4.29
    if (double) this.box(drive, 1.267, garageFront - 0.163, 0.166, 2.49, 0.139, trim)
    const lights = double ? 6 : 5
    for (let i = 0; i < lights; i++)
      this.box(
        drive + ((i + 0.5) / lights - 0.5) * garageDoor,
        2.16,
        garageFront - 0.166,
        garageDoor / (lights + 1.7),
        0.23,
        0.032,
        0x354656,
        F.mirror,
      )
    this.pane(drive, eave + 0.45, garageFront, 1.12, 0.73, 0, trim)
    if (story) this.pane(drive, 4.2, garageFront, 2, 1.29, 0, trim)
    for (const sign of [-1, 1]) {
      this.box(drive + sign * (gw / 2 - 0.09), eave / 2, garageFront - 0.04, 0.16, eave, 0.13, trim)
      const sconce = drive + sign * (garageDoor / 2 + 0.32)
      this.lantern(sconce, 2.08, garageFront, 0.87)
      this.box(mid + sign * (w / 2 - 0.075), top / 2, front - 0.055, 0.15, top, 0.12, trim)
    }
    // Porch, pediment and stairs. The path follows the same door that
    // was picked for this facade rather than the centre of the building.
    const entrance = mid + g * (this.rand() - 0.5) * 0.81
    const porchDepth = 1.53 + this.rand() * 0.55
    const porch = front - porchDepth
    this.box(mid, 0.115, front - porchDepth * 0.5, w, 0.55, porchDepth + 0.08, 0x999386, F.brick)
    this.box(mid, 0.413, front - porchDepth * 0.5, w + 0.1, 0.09, porchDepth + 0.12, 0xb99a76, F.decking)
    for (let i = 0; i < 3; i++)
      this.box(entrance, 0.063 + i * 0.123, porch - 0.78 + i * 0.31, 1.94, 0.145, 0.326, 0xc8c0ae)
    this.box(entrance, 0.015, (porch + 8.1) / 2, 1.66, 0.055, porch - 8.1, 0xc8c4b6, F.paving)
    this.box(entrance, 1.58, front - 0.06, 1.42, 2.46, 0.16, trim)
    this.box(entrance, 1.56, front - 0.17, 1.12, 2.23, 0.135, door)
    this.box(entrance, 2, front - 0.254, 0.74, 0.89, 0.05, 0x4d7088, F.room)
    this.box(entrance + 0.405, 1.37, front - 0.27, 0.085, 0.145, 0.11, 0xe6bd67)
    for (const sign of [-1, 1]) {
      const ax = mid + sign * (w / 2 - 0.34),
        bx = entrance + sign * 1.17
      for (const post of [ax, bx]) {
        this.box(post, 1.675, porch + 0.13, 0.169, 2.49, 0.17, ivory)
        for (const y of [0.62, 2.75]) this.box(post, y, porch + 0.13, 0.256, 0.32, 0.25, trim)
      }
      this.fence(ax, porch + 0.14, bx, porch + 0.14, 0.46, 0.75, ivory, true)
      this.pane(mid + sign * w * 0.301, 1.77, front, 1.82, 1.45, 0, trim)
      const bay = mid + sign * w * 0.31
      if (style === 1) {
        this.gable(bay, front + 1.23, top - 0.13, 2.46, 3.62, 1.09, wall, roof)
        this.box(bay, top * 0.5 + 1.877, front - 0.299, 2.29, top - 3.754, 0.614, wall, F.siding)
        this.pane(bay, 4.784, front - 0.61, 1.63, 1.68, 0, trim)
      } else {
        this.pane(bay, 4.52, front, 1.48, 1.51, 0, trim)
      }
      const sconce = entrance + sign * 0.894
      this.lantern(sconce, 2.24, front, 0.77)
    }
    this.quad(
      [mid - w / 2 - 0.25, 2.925, porch - 0.24],
      [mid + w / 2 + 0.25, 2.925, porch - 0.24],
      [mid - w / 2 - 0.25, 3.61, front + 0.04],
      [mid + w / 2 + 0.25, 3.61, front + 0.04],
      roof,
      F.shingle,
    )
    this.box(mid, 2.87, porch - 0.227, w + 0.52, 0.195, 0.173, trim)
    this.box(mid, 2.902, porch - 0.322, w + 0.54, 0.081, 0.07, 0x959692)
    this.downpipe([far, 2.867, porch - 0.301], far + g * 0.172, porch - 0.011)
    if (style === 0) this.fanlight(entrance, front, top, wall, roof)
    else if (style === 1) this.pane(entrance, 4.62, front, 1.04, 1.36, 0, trim)
    else {
      // A second-storey French balcony and a peaked canopy over the door.
      this.pane(entrance, 4.81, front, 1.72, 1.94, 0, trim)
      this.box(entrance, 3.824, front - 0.412, 2.389, 0.137, 0.88, ivory)
      this.railing(entrance - 1.08, front - 0.821, entrance + 1.08, front - 0.821, 3.857)
      this.gable(entrance, porch + 0.32, 3.021, 2.34, 1.31, 0.682, wall, roof)
    }
    if (style !== 1 && this.rand() > 0.48)
      for (const sign of [-1, 1]) {
        for (const wing of [-1, 1])
          this.box(
            mid + sign * w * 0.31 + wing * 0.987,
            4.52,
            front - 0.075,
            0.296,
            1.57,
            0.072,
            door,
            F.siding,
          )
      }
    for (let i = 0; i < 3; i++) {
      const sideZ = front + ((i + 0.62) * depth) / 3
      this.pane(far, 1.81, sideZ, 1.23, 1.48, -g, trim)
      this.pane(far, 4.56, sideZ, 1.18, 1.34, -g, trim)
      if (i < 2) this.pane(drive + (g * gw) / 2, 1.74, sideZ, 1.16, 1.02, g, trim, false, false)
    }
    if (this.rand() < 0.8) {
      this.box(
        far + g * 0.8,
        top + 1.17,
        z + 0.8,
        0.72,
        3.74,
        0.91,
        frame.region.canyon > 0.5 ? 0xa67556 : 0x885846,
        F.brick,
      )
      this.box(far + g * 0.8, top + 3.08, z + 0.8, 0.89, 0.18, 1.05, 0x58575a)
    }
    const fence = this.gardenFence(entrance)
    this.holiday?.porch({ entrance, porch, mid, w, garageFront, gw, eave, fence })
    for (const k of [-1, 1]) {
      for (let j = 0; j < 5; j++)
        this.bush(mid + k * (1.64 + 0.55 * j), 0, porch - 0.52, 0.49 + this.rand() * 0.24)
    }
  }
  private bush(x: number, y: number, z: number, radius: number) {
    const count = 6
    const paint = this.pick([0x708b43, 0x547639, 0x43663d, 0x6d8a44])
    const ring = (i: number, k: number): XYZ => {
      const angle = ((i + 0.42 * k) * Math.PI * 2) / count
      const w = radius * [0.66, 0.93, 0.71, 0.247][k] * (1 + 0.094 * Math.cos(5 * angle))
      return [x + Math.cos(angle) * w, y + radius * [-0.133, 0.42, 0.825, 1.018][k], z + w * Math.sin(angle)]
    }
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++)
        this.quad(ring(i, k), ring(i + 1, k), ring(i, k + 1), ring(i + 1, k + 1), paint, F.shrub)
      this.quad(
        ring(i, 3),
        ring(i + 1, 3),
        [x, y + radius * 1.064, z],
        [x, y + radius * 1.064, z],
        paint,
        F.shrub,
      )
    }
    // Overlapping leaf clusters soften the silhouettes of the hedge and
    // cast cutout shadows. Reuse the existing oak atlas in this same draw.
    for (let i = 0; i < 11; i++) {
      const a = i * 2.39996 + x * 4.3
      const ca = Math.cos(a),
        sa = Math.sin(a)
      const tip = i >= 7
      const leaf = (side: number, top: number): XYZ => {
        const span = side * (0.72 + 0.11 * top)
        const reach = tip ? 0.18 + 0.39 * top : 0.88 + 0.12 * top
        const h = tip ? 0.31 + 1.03 * top : -0.03 + 1.06 * top
        return [
          x + radius * (ca * reach - sa * span),
          y + radius * (h + 0.13 * Math.cos(a * 5.2) + 0.11 * side * sa),
          z + radius * (sa * reach + ca * span),
        ]
      }
      this.quad(leaf(-1, 0), leaf(1, 0), leaf(-1, 1), leaf(1, 1), paint, F.sprig, 1, 1)
    }
  }
  private fence(
    a: number,
    z0: number,
    b: number,
    z1: number,
    base: number,
    h: number,
    c: number,
    porch = false,
  ) {
    const len = Math.hypot(b - a, z1 - z0)
    if (len < 0.3) return
    const postCount = Math.ceil(len / 2.34)
    const y = base + h
    for (let i = 0; i <= postCount; i++) {
      const x = a + ((b - a) * i) / postCount,
        z = z0 + ((z1 - z0) * i) / postCount
      this.box(x, base + h * 0.42, z, 0.128, h * 1.36, 0.128, c)
      if (!porch) this.box(x, y + 0.112, z, 0.189, 0.083, 0.189, c)
    }
    for (const height of [0.17, 0.8])
      this.beam([a, base + h * height, z0], [b, base + h * height, z1], porch ? 0.066 : 0.083, c)
    if (porch) this.beam([a, y, z0], [b, y, z1], 0.095, c)
    const z = a === b ? 0 : -0.054,
      x = z0 === z1 ? 0 : 0.054
    this.quad(
      [a + x, base - 0.044, z0 + z],
      [b + x, base - 0.044, z1 + z],
      [a + x, y, z0 + z],
      [b + x, y, z1 + z],
      c,
      F.picket,
      Math.round(len / (porch ? 0.14 : 0.157)),
      1,
    )
  }
  private gardenFence(entrance: number) {
    const { width, drive, driveWidth } = this.lot
    const g = Math.sign(drive)
    const paint = this.rand() > 0.31 ? ivory : this.pick([0x97836d, 0xd9dbd4, 0xd1b78d, 0xbd9369])
    const height = 0.8 + this.rand() * 0.23
    const gap = driveWidth * 0.5 + 0.32
    const edge = g * width
    const z = 8.83
    this.fence(-edge, z, entrance - g * 0.88, z, 0, height, paint)
    this.fence(entrance + g * 0.88, z, drive - g * gap, z, 0, height, paint)
    this.fence(drive + g * gap, z, edge, z, 0, height, paint)
    for (const x of [-width, width]) this.fence(x, z, x, 24.8, 0, height + 0.16, paint)
    this.fence(-width, 24.8, width, 24.8, 0, height + 0.16, paint)
    const mailX = drive + g * (gap + 0.39)
    this.box(mailX, 0.485, 8.19, 0.104, 1.25, 0.11, iron)
    this.box(mailX, 1.135, 8.14, 0.312, 0.24, 0.521, 0x535853)
    this.box(mailX + 0.173, 1.257, 8.13, 0.042, 0.184, 0.1, 0xbc4731)
    return height
  }
  private driveway() {
    const { drive, driveWidth, driveS, frame: r, side, y, front } = this.lot
    const width = driveWidth / 2
    const apron = this.lot.coastal ? 0xb1aca0 : this.pick([0x606060, 0x49484a, 0x646568, 0xbfb6a8])
    // Match the curve and crossfall of the road along the complete mouth,
    // then flatten the paving into the garage slab. Skirts close either side.
    const track = r.route === 'island' ? island().nearest(r).track : undefined
    const edge = (t: number): XYZ => {
      const s = driveS + (t * (width + 0.64)) / (r.len * (1 - side * 4.3 * r.curve))
      const p = track
        ? point(island().frame(s, track), side * (roadHalfWidth(track) - 0.02))
        : point(road(s, r.route), side * 4.25, 0.014)
      if (track) p.y = island().height(p) - roadInset(track) + 0.012
      return [
        (p.x - r.x) * r.sin - (p.z - r.z) * r.cos,
        p.y - y,
        (r.cos * (p.x - r.x) + r.sin * (p.z - r.z)) * side,
      ]
    }
    const end = (t: number): XYZ => [drive + t * width, 0.052, 8.9]
    for (let i = 0; i < 8; i++) {
      const a = i / 4 - 1,
        b = a + 0.25
      this.quad(edge(a), edge(b), end(a), end(b), apron, F.paving)
    }
    for (const k of [-1, 1]) {
      const a = edge(k),
        b = end(k)
      this.quad(a, b, [a[0], a[1] - 0.45, a[2]], [b[0], b[1] - 0.45, b[2]], 0x8c8a80)
      this.beam(a, b, 0.082, 0xc6bfb0)
    }
    const endZ = front + (this.lot.coastal ? 4.35 : 0.6)
    this.box(drive, -0.017, (endZ + 8.9) / 2, driveWidth, 0.139, endZ - 8.9, apron, F.paving)
  }
  private railing(x1: number, z1: number, x2: number, z2: number, y: number) {
    const n = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 1.72)
    for (let i = 0; i <= n; i++)
      this.box(x1 + ((x2 - x1) * i) / n, y + 0.49, z1 + ((z2 - z1) * i) / n, 0.043, 0.98, 0.043, iron)
    for (const h of [0.22, 0.48, 0.73, 0.98])
      this.beam([x1, y + h, z1], [x2, y + h, z2], h > 0.9 ? 0.054 : 0.017, iron)
  }
  private lounge(x: number, z: number, y: number, cover: number) {
    this.box(x, y + 0.33, z, 0.71, 0.114, 1.29, cover, F.canvas)
    this.quad(
      [x - 0.355, y + 0.382, z + 0.6],
      [x + 0.355, y + 0.382, z + 0.6],
      [x - 0.355, y + 0.97, z + 1.11],
      [x + 0.355, y + 0.97, z + 1.11],
      cover,
      F.canvas,
    )
    for (const k of [-1, 1]) {
      this.beam([x + k * 0.336, y + 0.3, z + 0.53], [x + k * 0.336, y + 0.96, z + 1.12], 0.049, teak)
      for (const l of [-1, 1]) this.box(x + k * 0.316, y + 0.149, z + l * 0.5, 0.061, 0.31, 0.062, teak)
    }
  }
  private pool() {
    const { drive, front, width } = this.lot
    const sign = -Math.sign(drive)
    const x = sign * 5.82,
      z = 11.12,
      w = 7.98,
      d = 4.51
    this.box(sign * 6, 0.008, 12.63, width - 0.5, 0.267, 8.99, 0xbb865a, F.decking)
    this.box(x, 0.221, z, w + 0.47, 0.341, d + 0.46, 0xefe4d1)
    this.box(x, 0.302, z - d / 2 - 0.232, w, 0.244, 0.046, 0x328898, F.tile)
    this.box(x, 0.426, z - d / 2 - 0.232, w, 0.048, 0.094, 0xb2d3d4)
    const y = 0.413
    this.shine(x, y + 0.58, z, -2.2)
    this.quad(
      [x - w / 2, y, z - d / 2],
      [x + w / 2, y, z - d / 2],
      [x - w / 2, y, z + d / 2],
      [x + w / 2, y, z + d / 2],
      0x208899,
      F.pool,
    )
    for (const side of [-1, 1]) this.box(x + side * (w / 2 + 0.118), y, z, 0.23, 0.086, d + 0.45, ivory)
    this.box(x, y, z + d / 2 + 0.12, w, 0.086, 0.24, trim)
    // A glassy spill edge faces the road and the sea. Two chrome handrails
    // turn down into the water from the deck at the shallow end.
    for (const dx of [-0.29, 0.29]) {
      const a = x + dx + sign * 2.78
      this.beam([a, y, 13.91], [a, y + 0.66, 13.83], 0.057, trim)
      this.beam([a, y + 0.66, 13.83], [a, y + 0.66, 13.09], 0.057, trim)
      this.beam([a, y + 0.66, 13.09], [a, y - 0.091, 13.04], 0.057, trim)
    }
    for (const dx of [-0.7, 0.7]) this.lounge(x + dx, front - 2.12, 0.143, ivory)
  }
  private seaside() {
    const { drive, front, width, pool } = this.lot
    const g = Math.sign(drive)
    const finish = this.pick([0xf4efe3, 0xe8e3da, 0xe9e4d5, 0xd4cbbd])
    const wood = this.pick([teak, 0xa96d49, 0x845336, 0xc5946b])
    const floor = 2.87 + this.rand() * 0.53
    const entry = front + 2.61
    const end = front + 7.31
    const balcony = front - 1.57
    const w = width - 1.82
    // A deep carport and recessed timber service core leave the coastal
    // pavilion suspended on independent piers above the garden.
    this.box(0, floor * 0.48, entry + 1.84, 6.04, floor + 0.06, 4.53, wood, F.cedar)
    this.box(drive, floor * 0.45, entry + 1.68, 5.26, floor * 0.92, 0.22, iron, F.garage)
    this.box(drive, floor - 0.34, entry + 0.18, 1.38, 0.053, 0.17, 0xffdfac, F.light)
    this.shine(drive, floor - 0.52, entry + 0.18, 1.84)
    for (const x of [-g * (w - 0.82), -g * w * 0.44, g * 2.89, g * (w - 0.82)])
      for (const z of [front + 0.41, end - 0.75])
        this.box(x, floor / 2 - 0.12, z, 0.39, floor + 0.41, 0.385, finish)
    this.box(0, floor - 0.144, (balcony + end) * 0.5, w * 2, 0.316, end - balcony, finish)
    this.box(0, floor + 0.041, (balcony + end) * 0.5, w * 2 + 0.045, 0.093, end - balcony, wood, F.decking)
    for (const i of [-1, 1]) {
      const span = w - (i === g ? 0.34 : 0.12)
      const x = span * i * 0.5
      const high = hash(this.lot.seed + 77) < 0.29 ? g : -g
      const h = i === high ? 3.66 + this.rand() * 0.37 : 3.15
      const face = front + (i === g ? 0.87 : 0.08)
      const lip = i === g ? balcony + 0.24 : balcony - 0.55
      const depth = end - face
      this.box(x, floor + h * 0.5, face + depth / 2, span - 0.08, h, depth, wood, F.cedar)
      this.pane(x, floor + h * 0.5, face, span - 0.89, h - 0.44, 0, iron, true, i !== g || this.rand() > 0.37)
      if (hash(this.lot.seed + 18 + i) > 0.42) {
        const n = 5 + Math.round(hash(this.lot.seed + 41) * 8)
        for (let j = 0; j < n; j++)
          this.box(i * (span - 0.59 - 0.166 * j), floor + h * 0.5, face - 0.24, 0.068, h, 0.243, wood)
      }
      this.pane(
        i * (span - 0.04),
        floor + h * 0.5,
        face + depth * 0.455,
        depth * 0.74,
        h - 0.45,
        i,
        iron,
        true,
      )
      this.box(x, floor + h + 0.147, (lip + end) / 2, span + 0.58, 0.364, end - lip + 0.18, finish)
      this.box(x, floor + h - 0.066, (lip + face) / 2, span + 0.05, 0.074, face - lip, wood, F.soffit)
      for (let j = 0; j < 4; j++)
        this.box(i * (1.36 + 2.18 * j), floor + h - 0.12, lip + 0.73, 0.167, 0.05, 0.176, 0xffe098, F.light)
      // Each pair of adjacent downlights shares a pool of light.
      for (const offset of [2.45, 6.81]) this.shine(i * offset, floor + h - 0.36, lip + 0.73, 1.48)
      this.box(i * (span + 0.07), floor + h / 2, (face + lip) / 2, 0.27, h + 0.28, face - lip + 0.47, finish)
      this.box(i * (span - 0.94), floor + h / 2, end - 0.59, 2.02, h + 0.18, 1.37, finish)
      const border = i === g ? front + 0.22 : lip - 0.056
      for (let j = 0; j < 9; j++)
        this.box(i * (0.14 + 0.162 * j), floor + h / 2, border, 0.079, h, 0.17, wood)
      const railZ = Math.max(lip + 0.12, balcony + 0.12)
      this.railing(i * 0.866, railZ, i * (span - 0.08), railZ, floor + 0.07)
      this.holiday?.balcony(i, span, floor, h, lip, railZ)
      this.box(i * (span - 0.8), floor + 0.33, railZ + 0.52, 0.97, 0.49, 0.66, finish)
      this.bush(i * (span - 0.8), floor + 0.57, railZ + 0.52, 0.49)
      for (let j = 0; j < 5; j++)
        this.bush(i * (width - 1.36), 0, 12.22 + j * 1.29, 0.73 + this.rand() * 0.31)
      this.lounge(x + 0.86, face - 1.21, floor + 0.09, 0xe8dbbd)
      this.lounge(x - 0.86, face - 1.21, floor + 0.09, 0xe8dbbd)
      this.box(x, floor + 0.455, face - 1.31, 0.54, 0.082, 0.54, wood)
      this.box(x, floor + 0.274, face - 1.31, 0.08, 0.334, 0.08, iron)
    }
    // Recessed garage entry, shutter surround and overhanging sidelights.
    for (const k of [-1, 1]) this.box(drive + k * 2.43, 1.41, entry + 1.453, 0.167, 2.95, 0.255, finish)
    this.box(drive, floor - 0.291, entry + 1.394, 5.03, 0.175, 0.158, wood)
    // Open exterior steps rise into the central landing.
    const foot = balcony - 4.91
    for (let j = 0; j < 17; j++) {
      this.box(0, (floor * (j + 1)) / 17, foot + (j + 0.5) * 0.289, 1.58, 0.133, 0.32, wood)
      if (j % 4 === 0)
        this.box(0, (floor * (j + 1)) / 17, foot + j * 0.289 - 0.026, 1.352, 0.029, 0.025, 0xffc482, F.light)
    }
    for (const k of [-1, 1]) {
      this.beam([k * 0.681, 0, foot], [k * 0.681, floor - 0.095, balcony], 0.142, iron)
      this.beam([k * 0.733, 1.08, foot], [k * 0.733, floor + 1, balcony], 0.064, iron)
      for (let j = 0; j <= 4; j++)
        this.box(k * 0.733, 0.53 + (floor * j) / 4, foot + (4.91 * j) / 4, 0.053, 1.1, 0.057, iron)
    }
    if (pool) this.pool()
    else for (let i = 0; i < 7; i++) this.bush(-g * (2.24 + i * 1.12), 0, 10.43, 0.62 + this.rand() * 0.64)
    for (const k of [-1, 1]) {
      const x = k * width
      this.box(x, 0.375, 16.46, 0.36, 1.04, 15.7, 0xb2a997, F.brick)
      this.box(x, 0.894, 16.46, 0.41, 0.074, 15.7, ivory)
      this.box(x, 1.05, 8.91, 0.44, 0.24, 0.44, 0xffdfa6, F.light)
      this.shine(x - k * 0.33, 1.17, 8.65, 0.6)
    }
    const length = width - Math.abs(drive) - 2.68
    this.box(g * (width - length / 2), 0.284, 8.7, length, 0.81, 0.38, finish)
    this.box(g * (width - 0.96), 0.87, 8.7, 0.49, 1.98, 0.47, wood, F.cedar)
    this.box(g * (width - 0.96), 1.838, 8.7, 0.52, 0.115, 0.5, 0xffedbc, F.light)
    this.holiday?.terrace(floor, balcony, foot)
  }
  build(base: number) {
    this.driveway()
    if (this.lot.coastal) this.seaside()
    else this.suburban()
    const { frame: r, side, y } = this.lot
    // Keep both sets of positions relative to this section as the world rebases.
    const place = (p: number[] | Float32Array, count: number, stride: number) => {
      for (let i = 0; i < count; i += stride) {
        const u = p[i],
          v = p[i + 2] * side
        p[i] = r.x + u * r.sin + v * r.cos
        p[i + 1] += y
        p[i + 2] = base + r.z - u * r.cos + v * r.sin
      }
    }
    place(this.vertices, this.vertices.length, 3)
    place(this.lamps, this.nextLamp, 4)
    const surface = { ...this.finish(), lamps: this.lamps, lampColors: this.lampColors }
    if (!this.holiday) return surface
    const bulbs = this.holiday.bulbs
    place(bulbs, bulbs.length, 8)
    return { ...surface, bulbs: new Float32Array(bulbs) }
  }
}

export function residence(lot: Plot, base: number, decor: Decor = 0) {
  return new House(lot, decor).build(base)
}
