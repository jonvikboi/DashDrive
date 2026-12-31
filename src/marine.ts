import * as T from 'three'
import { Details, Finish as F, type XYZ } from './details'
import { dimensions, islandShipping, shipping, type VesselKind } from './navigation'
import { random } from './route'
import type { Simulation } from './sim'
import { meshFromSurface } from './world'

const white = 0xf9f8ec,
  hullBlue = 0x15364b,
  glass = 0x1c394d,
  stainless = 0xcecfd0
const dark = 0x262a30,
  red = 0xb13620

// Successive transverse sections form a flared V bow, flat transom,
// contrasting waterline, rub rail and a continuous cambered foredeck.
// The origin is the waterline, +Z points towards the bow.
class Vessel extends Details {
  constructor(private kind: VesselKind) {
    super()
    const [length, beam] = dimensions[kind]
    const large = length > 20,
      freeboard = large ? 4.37 : 1.18
    const ferry = kind === 'ferry',
      sport = kind === 'sport'
    const paint = large ? (ferry ? white : hullBlue) : sport ? 0xa82b23 : 0x16456a
    const line = ferry ? 0x1c5994 : large ? white : sport ? 0x232c33 : 0x41a2bc
    const profile = large
      ? [
          [-0.5, 0.83, 0.04],
          [-0.453, 0.987, 0.02],
          [-0.34, 1, 0],
          [0.225, 1, 0],
          [0.342, 0.9, 0.043],
          [0.416, 0.62, 0.16],
          [0.472, 0.26, 0.27],
          [0.5, 0.009, 0.31],
        ]
      : [
          [-0.5, 0.89, -0.14],
          [-0.34, 0.965, -0.081],
          [-0.145, 1, 0],
          [0.151, 0.967, 0.061],
          [0.305, 0.817, 0.117],
          [0.427, 0.534, 0.23],
          [0.486, 0.179, 0.3],
          [0.5, 0.013, 0.31],
        ]
    const ring = (j: number, k: number, side: number): XYZ => {
      const [pos, width, rise] = profile[j]
      const frac = large ? [0.72, 0.891, 0.984, 1, 1, 0.99, 0] : [0.059, 0.674, 0.97, 1, 0.998, 0.935, 0]
      const level = large
        ? [-1.04, 0.26, 0.84, 0.924, 1, 1.012, 1.02]
        : [-1.36, -0.12, 0.493, 0.63, 0.73, 1, 1.035]
      return [
        width * frac[k] * beam * 0.5 * side,
        freeboard * (level[k] + rise),
        length * (pos - Math.max(0, pos - 0.28) * (1 - frac[Math.min(k, 5)]) * 0.43),
      ]
    }
    const panels = large
      ? [red, paint, line, paint, stainless, 0x949492]
      : [white, paint, line, dark, white, white]
    for (const side of [-1, 1]) {
      for (let j = 0; j < profile.length - 1; j++)
        for (let k = 0; k < 6; k++) {
          this.quad(
            ring(j, k, side),
            ring(j + 1, k, side),
            ring(j, k + 1, side),
            ring(j + 1, k + 1, side),
            panels[k],
          )
        }
      this.box(
        side * beam * 0.46,
        freeboard * 1.11,
        0,
        large ? 0.41 : 0.18,
        large ? 0.39 : 0.13,
        large ? 0.58 : 0.28,
        side < 0 ? 0x46f184 : 0xff432c,
        F.navigation,
      )
    }
    for (let k = 0; k < 5; k++)
      this.quad(ring(0, k, -1), ring(0, k, 1), ring(0, k + 1, -1), ring(0, k + 1, 1), panels[k])
    if (large) this.ship(beam, length, ferry)
    else this.launch(beam, length, sport)
  }
  private launch(w: number, l: number, sport: boolean) {
    this.box(0, 1.19, -0.106 * l, w * 0.82, 0.113, l * 0.56, 0xb6885b, F.decking)
    this.box(0, 1.48, 0.012 * l, w * 0.689, 0.569, l * 0.34, white)
    // Swept windscreen with a dark continuous side band and a hardtop.
    for (const side of [-1, 1]) {
      const edge = side * w * 0.383
      const a: XYZ = [edge, 1.555, 0.209 * l],
        b: XYZ = [edge * 0.86, 2.368, 0.089 * l]
      const c: XYZ = [edge, 1.555, -0.143 * l],
        d: XYZ = [edge * 0.86, 2.368, -0.169 * l]
      this.quad(c, a, d, b, glass, F.mirror)
      this.quad(a, [0, 1.555, 0.209 * l], b, [0, 2.368, 0.089 * l], glass, F.mirror)
      this.beam(a, b, 0.079, stainless)
      this.beam(c, d, 0.128, white)
      this.beam([edge * 0.87, 1.142, -0.295 * l], [edge * 0.81, 2.34, -0.211 * l], 0.102, white)
      this.box(side * w * 0.23, 1.453, -0.323 * l, 0.83, 0.51, 0.512, 0xe6d7bd)
      this.box(side * 0.481, 0.566, -l * 0.52, 0.639, 1.57, 0.76, dark)
      this.box(side * 0.481, 0.934, -l * 0.52, 0.65, 0.141, 0.779, sport ? red : stainless)
      for (let j = 0; j < 4; j++)
        this.box(edge * (1.221 - j * 0.027), 1.162, l * (-0.24 + j * 0.102), 0.082, 0.189, 0.525, glass)
      this.beam([side * w * 0.41, 1.56, l * 0.206], [side * w * 0.232, 1.821, l * 0.417], 0.046, stainless)
      this.beam([side * w * 0.232, 1.821, l * 0.417], [0, 1.853, l * 0.491], 0.046, stainless)
    }
    this.box(0, 2.403, -l * 0.063, w * 0.773, 0.144, l * 0.333, sport ? dark : white)
    this.box(0, 2.498, -l * 0.063, w * 0.721, 0.087, l * 0.31, white)
    this.box(0, 2.64, -0.665, 0.68, 0.21, 0.38, stainless)
    this.box(0, 3.056, -0.89, 0.054, 1.13, 0.06, dark)
    this.box(0, 3.641, -0.89, 0.148, 0.147, 0.153, white, F.navigation)
  }
  private ship(w: number, l: number, ferry: boolean) {
    const bridge = ferry ? 0.249 * l : -0.31 * l
    const roof = ferry ? 14.22 : 12.43
    if (ferry) {
      // Passenger decks, uninterrupted ribbon windows and twin funnels.
      for (let i = 0; i < 3; i++) {
        const y = 5.68 + i * 2.77
        this.box(0, y, -2.09, w - 1.56, 2.74, l * (0.786 - i * 0.041), white)
        this.box(0, y + 0.26, -2.09, w - 1.38, 1.217, l * (0.775 - i * 0.041), glass, F.window)
        this.box(0, y + 1.28, -2.09, w - 0.514, 0.33, l * (0.81 - i * 0.041), stainless)
        for (const k of [-1, 1]) {
          for (let j = 0; j < 12; j++)
            this.box(
              k * (w * 0.5 - 0.687),
              y + 0.32,
              -23 + 3.82 * j,
              0.228,
              0.934,
              1.382,
              0xffddb2,
              j % 3 ? F.room : F.mirror,
            )
          if (i === 1)
            for (let j = 0; j < 4; j++)
              this.box(k * (w * 0.5 - 0.132), y, -15 + j * 7, 1.669, 1.22, 4.97, 0xef6825)
        }
      }
    } else {
      const rand = random(51204)
      const paint = [0xa74227, 0x275672, 0x3c6c64, 0x9e4d38, 0xb5bdb1, 0xb9894e, 0x484d60]
      for (let row = 0; row < 4; row++)
        for (let j = 0; j < 7; j++) {
          const h = 1 + Math.floor(rand() * 3)
          for (let k = 0; k < h; k++) {
            const c = paint[Math.floor(rand() * paint.length)]
            this.box((row - 1.5) * 2.815, 5.863 + k * 2.633, -13.57 + j * 6.43, 2.73, 2.56, 6.29, c, F.cedar)
          }
        }
      this.box(0, 8.3, bridge, w * 0.753, 7.78, 9.46, 0xe6e3d5)
      for (const k of [-1, 1])
        for (let i = 0; i < 3; i++)
          this.box(k * w * 0.38, 6.37 + 2 * i, bridge, 0.12, 0.756, 7.44, glass, F.window)
    }
    this.box(0, roof, bridge, w * 0.931, 2.74, 8.14, white)
    this.box(0, roof + 0.229, bridge, w * 0.95, 1.05, 8.37, glass, F.room)
    this.box(0, roof + 1.52, bridge, w, 0.345, 9.17, white)
    const stack = ferry ? -0.23 * l : -0.426 * l
    if (!ferry) {
      // Raised engine casing supports the funnel behind the bridge.
      this.box(0, 6.52, stack, w * 0.688, 4.41, 7.22, 0xe4e2d7)
      this.box(0, 8.86, stack, w * 0.712, 0.354, 7.48, stainless)
      for (const side of [-1, 1]) {
        for (let j = 0; j < 3; j++)
          this.box(side * w * 0.351, 6.19 + j * 0.52, stack, 0.19, 0.242, 4.88, dark)
        for (let j = 0; j < 4; j++)
          this.box(side * w * 0.387, 10.44, bridge - 3 + j * 2, 0.216, 0.57, 1.247, 0xffe0aa, F.room)
      }
    }
    this.box(0, roof - 0.416, stack, w * 0.42, 6.93, 4.13, ferry ? 0x2368a3 : red)
    this.box(0, roof + 2.88, stack, w * 0.439, 1.47, 4.3, dark)
    this.box(0, roof + 3.692, bridge, 0.318, 6.32, 0.343, stainless)
    this.box(0, roof + 5.175, bridge, 6.7, 0.315, 0.24, stainless)
    this.box(0, roof + 6.984, bridge, 0.48, 0.445, 0.521, white, F.navigation)
    for (const k of [-1, 1]) {
      this.box(
        k * w * 0.449,
        roof + 1.76,
        bridge,
        0.573,
        0.471,
        0.463,
        k < 0 ? 0x54ff8a : 0xff5548,
        F.navigation,
      )
      this.box(k * w * 0.424, 5.081, -l * 0.448, 0.19, 1.44, 0.2, stainless)
    }
    this.box(0, 7.335, l * 0.416, 0.18, 5.8, 0.19, stainless)
    this.box(0, 10.28, l * 0.416, 0.477, 0.457, 0.421, white, F.navigation)
  }
}

// One fixed pool for the whole endless coast. The same transforms
// drive the visible hulls and the foam bands on the displaced sea surface.
const MAX_VESSELS = 6
export class Marine {
  private geometry = new Map<VesselKind, T.BufferGeometry>()
  private hulls: T.Mesh<T.BufferGeometry, T.ShaderMaterial>[] = []
  private wakes = Array.from({ length: MAX_VESSELS }, () => new T.Vector4())
  private keels = Array.from({ length: MAX_VESSELS }, () => new T.Vector4())
  readonly uniforms = {
    uWakeCount: { value: 0 },
    uWake: { value: this.wakes },
    uKeel: { value: this.keels },
  }
  constructor(
    private scene: T.Scene,
    private material: T.ShaderMaterial,
  ) {}
  private hull(index: number, kind: VesselKind) {
    let geo = this.geometry.get(kind)
    if (!geo) {
      geo = meshFromSurface(new Vessel(kind).finish(), this.material).geometry
      this.geometry.set(kind, geo)
    }
    let hull = this.hulls[index]
    if (!hull) {
      const m = this.material
      const mat = new T.ShaderMaterial({
        vertexShader: m.vertexShader,
        fragmentShader: m.fragmentShader,
        side: m.side,
        defines: m.defines,
        vertexColors: true,
        uniforms: { ...m.uniforms, uHullFade: { value: 1 } },
      })
      hull = this.hulls[index] = new T.Mesh(geo, mat)
      hull.layers.set(1)
      hull.renderOrder = 2
      this.scene.add(hull)
    }
    hull.geometry = geo
    return hull
  }
  update(sim: Simulation, origin: number, horizon: number) {
    const boats =
      sim.route === 'island'
        ? islandShipping(sim.pos, sim.time, sim.events.rain, horizon)
        : horizon > 0
          ? shipping(sim.s, sim.route, sim.time, sim.events.rain, horizon)
          : []
    const count = Math.min(MAX_VESSELS, boats.length)
    this.uniforms.uWakeCount.value = count
    for (let i = 0; i < count; i++) {
      const boat = boats[i]
      const hull = this.hull(i, boat.kind)
      hull.visible = true
      hull.position.set(boat.x, boat.y, origin - boat.s)
      hull.rotation.set(-boat.pitch, Math.atan2(boat.dx, boat.dz), boat.roll, 'YXZ')
      hull.material.uniforms.uHullFade.value = boat.fade
      const [length, beam] = dimensions[boat.kind]
      this.wakes[i].set(boat.x, origin - boat.s, boat.dx, boat.dz)
      this.keels[i].set(length, beam, boat.fade, boat.curve)
    }
    for (let i = count; i < this.hulls.length; i++) this.hulls[i].visible = false
  }
}
