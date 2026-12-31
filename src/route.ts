import { island } from './island'

export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const damp = (a: number, b: number, k: number, dt: number) => mix(a, b, 1 - Math.exp(-dt * k))
export function hash(n: number) {
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
export function random(seed: number) {
  let n = seed | 0
  return () => hash((n += 0x6d2b79f5))
}
// Uniform cubic B-spline. Continuous curvature means no steering impulses at knots.
export function terrain(t: number, seed: number) {
  const k = Math.floor(t),
    x = t - k,
    y = 1 - x
  return (
    (hash(k + seed - 1) * y * y * y +
      hash(k + seed) * (4 - 6 * x * x + 3 * x * x * x) +
      hash(k + seed + 1) * (4 - 6 * y * y + 3 * y * y * y) +
      hash(k + seed + 2) * x * x * x) /
      3 -
    1
  )
}
export const LANE = -1.88
export const START_LANE = -2.68
export const EDGE = 3.73
export const RAIL = 4.86
export const SEG = 32
export const ROUTES = ['trip', 'forest', 'canyon', 'coast', 'island'] as const
export type Route = (typeof ROUTES)[number]
export type Biome = Exclude<Route, 'trip' | 'island'>
export const roadNames: Record<Route, string> = {
  island: 'Meridian Island',
  trip: 'Road trip',
  forest: 'Pine Forest',
  canyon: 'Red Canyon',
  coast: 'Pacific Coast',
}
export const LEG = 2048
// Signed distance along the route from the midpoint of the nearest bay.
// The full-width section of ocean ends at the midpoint of each blend.
export const BAY_END = LEG / 2
export const BAY_APRON = LEG / 8
export function bayOffset(s: number) {
  const d = s - (2 * LEG + BAY_END - (3 * BAY_APRON) / 2)
  return d - 3 * LEG * Math.round(d / (3 * LEG))
}
const woods = { forest: 1, canyon: 0, coast: 0 }
const sand = { forest: 0, canyon: 1, coast: 0 }
const ocean = { forest: 0, canyon: 0, coast: 1 }
// Each leg opens into the next over 512 m. Quintic weights preserve
// curvature and slope at both ends, including when driving backwards.
function ease(t: number) {
  return t * t * t * (10 + t * (6 * t - 15))
}
export function biome(s: number, route: Route = 'trip') {
  if (route === 'island') return island().frame(s).region
  if (route === 'forest') return woods
  if (route === 'canyon') return sand
  if (route === 'coast') return ocean
  const n = (s + 128) / LEG
  const leg = Math.floor(n)
  const k = ((leg % 3) + 3) % 3
  const t = (n - leg) * 4 - 3
  if (t <= 0) return k === 0 ? woods : k === 1 ? sand : ocean
  const f = ease(t)
  return k === 0
    ? { forest: 1 - f, canyon: f, coast: 0 }
    : k === 1
      ? { forest: 0, canyon: 1 - f, coast: f }
      : { forest: f, canyon: 0, coast: 1 - f }
}
export function currentBiome(b: ReturnType<typeof biome>): Biome {
  return b.canyon >= 0.5 ? 'canyon' : b.coast >= 0.5 ? 'coast' : 'forest'
}
// The sky and all surface shaders use the same far extinction distance
// as the CPU visibility checks. Narrow the view gradually between regions.
export function visibilityRange({ forest, canyon, coast }: ReturnType<typeof biome>) {
  const openness = smooth(0.015, 0.94, canyon + coast)
  const boundary = 4 * (canyon * coast + (canyon + coast) * forest)
  return mix(185, 1230 - coast * 185, openness) * (1 - 0.61 * boundary)
}

function forestEast(s: number) {
  const k = clamp((s - 60) / 200)
  const blend = k * k * k * (10 - 15 * k + 6 * k * k)
  const start = 24 * Math.cos(s * 0.025) + 9 * Math.cos(s * 0.012)
  return (
    mix(start, 50 * terrain(s / 107, 319) + 10 * terrain(s / 48, 7643), blend) + 90 * terrain(s / 372, 91827)
  )
}
function forestHeight(s: number) {
  return 18 * terrain(s / 286, 1015) + 3.6 * terrain(s / 99, 9012) + 1.6 * Math.sin(s * 0.018 - 0.6)
}
function axis(s: number, route: Route, b: ReturnType<typeof biome>) {
  let x = 0,
    y = 0
  if (b.forest) {
    x += forestEast(s) * b.forest
    y += forestHeight(s) * b.forest
  }
  if (b.canyon) {
    const v = s - (route === 'trip' ? LEG : 0)
    const opening = smooth(88, 440, Math.abs(v))
    x +=
      b.canyon *
      mix(
        0.296 * v,
        54 * terrain(v / 166, 2912) + 12 * terrain(v / 65, 3943) + 34 * Math.sin(v * 0.004),
        opening,
      )
    y +=
      b.canyon *
      (10 +
        5.8 * terrain(v / 220, 731) -
        3.46 * Math.sin(0.014 * v) +
        1.76 * Math.sin(0.027 * v - 1.3) -
        (1 - opening) * 4.68 * Math.sin(v * 0.024))
  }
  if (b.coast) {
    const v = s - (route === 'trip' ? LEG * 2 : 0)
    // Long headlands separated by shorter inlets and broad views of open water.
    x +=
      b.coast *
      (-28 * Math.sin(v * 0.017 + 0.32) -
        12 * Math.sin(v * 0.0083) +
        18 * terrain(v / 72, 7761) +
        22 * terrain(v / 180, 998))
    const shore =
      9.7 - 2.5 * Math.sin(0.014 * v) + 3.6 * terrain(v / 160, 1549) + 1.08 * Math.cos(v * 0.023 + 1.12)
    // Reach the coastal grade before the cliff opens up to water. Some
    // inland forest valleys on later laps lie well below sea level.
    const inland = b.coast === 1 ? 0 : smooth(BAY_END, BAY_END + BAY_APRON, Math.abs(bayOffset(s)))
    y = mix(shore, y + shore * b.coast, inland)
  }
  return { x, y }
}
export function road(s: number, route: Route = 'trip') {
  if (route === 'island') return island().frame(s)
  const region = biome(s, route)
  const { x, y } = axis(s, route, region)
  const a = axis(s - 1, route, biome(s - 1, route)),
    b = axis(s + 1, route, biome(s + 1, route))
  const prev = a.x,
    next = b.x
  const slope = (next - prev) * 0.5,
    len = Math.hypot(1, slope)
  const yaw = Math.atan(slope),
    sin = slope / len,
    cos = 1 / len
  const curve = (next - 2 * x + prev) / (len * len * len)
  const bank = clamp(-curve * 3.7, -0.055, 0.055)
  const grade = ((b.y - a.y) * 0.5) / len
  return { s, x, y, z: -s, sin, cos, yaw, len, grade, curve, bank, region, route }
}
export type Frame = ReturnType<typeof road>
export function point(r: Frame, d: number, dy = 0) {
  return { x: r.x + r.cos * d, y: r.y + r.bank * d + dy, z: r.z + r.sin * d }
}
export function guardrail(s: number, side: number, route: Route = 'trip') {
  if (route === 'island') return false
  const b = biome(s, route)
  if (b.coast > 0.38) return side < 0
  if (b.canyon > 0.45) return terrain(s / 78, side * 5521) > 0.59 && s > 155
  return Math.abs(s) < 90 || terrain(s / 86, side * 401) > -0.16
}
export function hillside(s: number, side: number) {
  return terrain(s / 112, 3152 * side) * 1.3 + 0.13 + 0.28 * Math.cos(s * 0.014) * side
}
function forestGround(s: number, d: number) {
  const f = Math.max(0, Math.abs(d) - 4.15)
  const side = Math.sign(d)
  return (
    -0.065 -
    0.24 * smooth(0, 1.4, f) +
    Math.min(16, Math.max(0, f - 1.5)) * hillside(s, side) * 0.94 -
    26 * smooth(28, 55, f) +
    smooth(0.4, 6, f) *
      (0.39 * Math.sin(s * 0.27 + d * 0.5) +
        0.27 * Math.sin(s * 0.61 - d * 0.72) +
        1.4 * terrain(s / 11, side * 37))
  )
}

// Off the shoulder, soften the bank and extend along world X. This avoids
// folding terrain strips inside tight corners which a pure normal offset does.
export function landPoint(r: Frame, d: number, dy: number) {
  const t = 1 - r.region.forest
  const dx = clamp(d, -10, 10)
  const p = point(r, d, dy)
  p.x += (d - dx) * (1 - r.cos) * t
  p.y -= (d - dx) * r.bank * t
  p.z -= (d - dx) * r.sin * t
  return p
}
export function ground(s: number, d: number, route: Route = 'trip') {
  const b = biome(s, route)
  let y = b.forest ? b.forest * forestGround(s, d) : 0
  const f = Math.max(0, Math.abs(d) - 4.26)
  if (b.canyon) {
    const side = Math.sign(d)
    const shelf = terrain((s + f * 0.54) / 83, side * 237)
    const gully = terrain((s - f * 0.85) / 17, side * 713)
    const rise = Math.min(f, 60) * (0.084 + 0.17 * shelf)
    const rubble = 0.082 * Math.sin(s * 0.837 + d * 0.5) + 0.14 * Math.cos(0.51 * s - 0.87 * d)
    y +=
      b.canyon *
      (-0.07 -
        0.46 * smooth(0, 3, f) +
        smooth(0.2, 5, f) * (rise + gully * 0.94 + rubble) +
        smooth(6, 55, f) *
          (3.65 * terrain((s + 2 * f) / 47, side * 711) + 1.4 * Math.sin(d * 0.25 + s * 0.019)))
  }
  if (b.coast) {
    const cliff = f - 1.6
    const split =
      0.71 * Math.sin(0.47 * s + d * 0.32) +
      0.42 * Math.sin(1.28 * s - 0.84 * d) +
      0.24 * Math.sin(0.43 * s + d * 1.7)
    const rock = terrain((s + 0.54 * d) / 8.1, 312) * 2.7 + split
    const ridge = terrain((s + 0.31 * d) / 51, 682)
    const shelf =
      d < 0
        ? -Math.max(0, cliff) * (1.32 + ridge * 0.52) + rock * 0.66
        : Math.max(0, cliff) * (0.92 + 0.62 * ridge) +
          rock * 1.21 +
          Math.min(f, 16) * terrain(s / 22, 194) * 0.41
    y += b.coast * (-0.067 - 0.18 * smooth(0, 1.5, f) + smooth(1.15, 4.9, f) * shelf)
  }
  return y
}

const origin = point(road(0), START_LANE)
function coord(angle: number, positive: string, negative: string) {
  const thousandths = Math.round(Math.abs(angle) * 60000)
  return (
    Math.floor(thousandths / 60000) +
    '°' +
    ((thousandths % 60000) / 1000).toFixed(3).padStart(6, '0') +
    "'" +
    (angle >= 0 ? positive : negative)
  )
}
export function gps(p: { x: number; z: number }) {
  // Fictional route, expressed in degrees and decimal minutes from the reference fix.
  const lat = 45 + 36.713 / 60 + (origin.z - p.z) / 111132
  const lon = 9 + 23.236 / 60 + (p.x - origin.x) / (111320 * Math.cos((45.611883 * Math.PI) / 180))
  return coord(lon, 'E', 'W') + ',' + coord(lat, 'N', 'S')
}
export function timestamp(now: Date) {
  const p = (t: number) => String(t).padStart(2, '0')
  return (
    now.getFullYear() +
    '-' +
    p(now.getMonth() + 1) +
    '-' +
    p(now.getDate()) +
    ' ' +
    p(now.getHours()) +
    ':' +
    p(now.getMinutes()) +
    ':' +
    p(now.getSeconds())
  )
}
