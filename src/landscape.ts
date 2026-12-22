import {
  biome,
  clamp,
  ground,
  landPoint,
  mix,
  point,
  random,
  road,
  smooth,
  terrain,
  type Route,
} from './route'
import { Grid, type Tile } from './surface'
import { stacks } from './shore'
import { garden } from './plots'
import { SHIPPING } from './navigation'
// Wide valleys and long sea views need the horizon well beyond the streamed
// cars and vegetation. Each block has one index range for the road surface
// beyond the close mesh, a matching strip of terrain, and the outlying rock.
export const SPAN = 512
export const verge = [
  -62, -45, -30, -21, -14, -10, -8, -6.8, -5.7, -5, -4.32, -4.04, 4.04, 4.32, 5, 5.7, 6.8, 8, 10, 14, 21, 30,
  45, 62,
]
const cliff = [
  // relative height, overhang / scree distance, ambient occlusion
  [-0.16, 0.78, 0.53],
  [0.074, 0.614, 0.74],
  [0.18, 0.436, 0.87],
  [0.285, 0.32, 0.98],
  [0.322, 0.282, 0.93],
  [0.358, 0.267, 0.62],
  [0.369, 0.261, 0.96],
  [0.428, 0.204, 0.88],
  [0.47, 0.152, 0.69],
  [0.49, 0.149, 1.02],
  [0.527, 0.091, 0.78],
  [0.566, 0.081, 0.68],
  [0.618, 0.076, 0.84],
  [0.705, 0.065, 0.92],
  [0.791, 0.041, 0.81],
  [0.839, 0.046, 0.94],
  [0.877, 0.045, 0.76],
  [0.929, 0.029, 0.85],
  [0.94, 0.012, 0.6],
  [0.98, 0.016, 1.04],
  [0.998, 0, 1.07],
  [1.002, -0.027, 0.92],
]
const headland = [
  [-0.3, 1.09, 0.58],
  [0, 0.99, 0.56],
  [0.09, 0.914, 0.72],
  [0.17, 0.819, 0.99],
  [0.35, 0.76, 0.95],
  [0.46, 0.72, 0.8],
  [0.53, 0.671, 0.93],
  [0.633, 0.539, 0.96],
  [0.76, 0.377, 0.86],
  [0.9, 0.27, 0.91],
  [0.958, 0.114, 0.88],
  [1, 0.008, 0.99],
]
function ridge(
  mesh: Grid,
  base: number,
  route: Route,
  seed: number,
  x: number,
  s: number,
  rx: number,
  rz: number,
  h: number,
  isMesa: boolean,
  detail: number,
) {
  const rand = random(seed)
  const profile = isMesa ? cliff : headland
  const count = detail
  const first = mesh.vertices.length / 3
  const tint = rand()
  const phi = rand() * 6.28
  for (let i = 0; i <= count; i++) {
    const k = i % count
    const angle = (k / count) * Math.PI * 2
    const xx = Math.cos(angle),
      zz = Math.sin(angle)
    // Broad, almost rectangular caps, broken along radial erosion channels.
    const p = isMesa ? 0.67 : 0.83
    const dx = Math.sign(xx) * Math.pow(Math.abs(xx), p)
    const dz = Math.sign(zz) * Math.pow(Math.abs(zz), p)
    const flute = terrain(k * 0.45, seed) + 0.41 * terrain(k * 0.99, seed + 194)
    const pocket = terrain(k * 0.119, seed - 23) + 0.43 * Math.sin(angle * 5 + phi)
    const outcrop = flute * 0.82 + pocket * 0.84
    const cap = 1 + 0.013 * flute + 0.021 * pocket + 0.035 * dx + 0.009 * Math.sin(37 * angle)
    for (let j = 0; j < profile.length; j++) {
      const [v, ext, ao] = profile[j]
      const chisel = terrain(k * 0.56 + j * 0.72, seed + 34) * 0.017
      const crack = terrain(k * 0.81 + j * 0.047, seed + 154) * 0.066
      const spur = Math.max(-0.6, terrain(k * 0.151 + j * 0.041, seed + 816)) * 0.124
      const carve = outcrop * (0.054 + 0.073 * (1 - v)) + chisel + crack + spur
      const lip = ext + carve
      const broken =
        1 + 0.176 * flute + 0.218 * pocket + 0.135 * Math.sin(3 * angle + phi) + chisel * 3.17 + spur * 0.35
      const a = isMesa ? rx + h * lip : rx * ext * broken
      const b = isMesa ? rz + h * lip : rz * ext * broken
      const y = isMesa
        ? h * (v * cap + chisel * 0.59 + (1 - v) * crack * 0.67)
        : h *
          (v +
            (0.55 * pocket + 0.46 * flute + chisel * 6) * (1 - v) * Math.max(0, v) +
            chisel * 1.64 +
            0.22 * crack)
      const shade = clamp(ao * (0.94 + flute * 0.15 + 0.085 * pocket) + chisel * 3.5, 0.39, 1.21)
      mesh.v(
        { x: x + dx * a + (isMesa ? 0 : rx * 0.19 * v), y, z: -s + dz * b },
        v,
        tint,
        isMesa ? 1 : 0,
        shade,
      )
    }
    if (i) mesh.row(profile.length)
  }
  const n = profile.length
  const center = mesh.vertices.length / 3
  mesh.v({ x: x + (isMesa ? 0 : rx * 0.19), y: h, z: -s }, 1, tint, isMesa ? 1 : 0, 1)
  for (let i = 1; i <= count; i++) mesh.indices.push(first + n * i - 1, center, first + n * (i + 1) - 1)
  // The bounding box includes the buried foot and every eroded overhang.
  // Translate the whole formation outside the road envelope in its span.
  // Clamping vertices individually can leave a face across a sharp turn.
  const points = mesh.vertices
  let near = Infinity,
    far = -Infinity,
    edge = Infinity
  const side = x >= road(s, route).x ? 1 : -1
  for (let i = first * 3; i < points.length; i += 3) {
    near = Math.min(near, base - points[i + 2])
    far = Math.max(far, base - points[i + 2])
    edge = Math.min(edge, side * points[i])
  }
  let offset = 0
  const setback = isMesa || side > 0 ? 32 : 18
  for (let v = near - 8; v <= far + 8; v += 8)
    offset = Math.max(offset, side * road(v, route).x + setback - edge)
  if (offset > 0) for (let i = first * 3; i < points.length; i += 3) points[i] += side * offset
}
function relief(base: number, route: Route) {
  const peaks = new Grid(base)
  const seed = base / SPAN
  const rand = random(17359 ^ Math.imul(seed, 77675))
  for (const side of [-1, 1]) {
    // Keep the rock foot outside the road envelope along its full length,
    // including corners hidden behind the front of the outcrop.
    function mesa(center: number, rx: number, rz: number, h: number, margin: number, detail: number) {
      const b = biome(center, route)
      if (b.canyon < 0.18) return
      let edge = -Infinity
      const reach = rz + 1.3 * h
      for (let v = center - reach; v <= center + reach; v += 24)
        edge = Math.max(edge, road(v, route).x * side)
      const scale = Math.min(1, b.canyon * 1.44)
      const x = side * (edge + margin + rx + 0.68 * h * scale)
      ridge(
        peaks,
        base,
        route,
        Math.floor(center * 33 + side * 42),
        x,
        center,
        rx,
        rz,
        h * scale,
        true,
        detail,
      )
    }
    const start = route === 'canyon' ? 0 : 2048
    const opening = base === start
    const h = opening ? (side === 1 ? 135 : 105) : 79 + rand() * 98
    const center = base + (opening ? (side === 1 ? 426 : 382) : SPAN * (0.38 + 0.45 * rand()))
    mesa(center, 145 + rand() * 152, 94 + rand() * 69, h, 41 + rand() * 40, 162)
    const spur = base + 64 + rand() * 216
    mesa(spur, 23 + rand() * 53, 27 + rand() * 49, 29 + rand() * 37, 15 + rand() * 41, 54)
    if (rand() > 0.25 || opening) {
      const spire = base + 390 + rand() * 109
      mesa(spire, 9 + rand() * 25, 14 + rand() * 30, 63 + rand() * 54, 15 + rand() * 29, 52)
    }
    mesa(base + 285, 255 + rand() * 130, 181 + rand() * 72, 176 + rand() * 152, 395 + rand() * 115, 70)
  }
  // Off the coast the folded rock continues below the water. Low, broken
  // islets lead the eye towards taller, more distant green headlands.
  const rocks = stacks(base, route)
  rocks.forEach(({ s, x, size, height }, i) => {
    ridge(
      peaks,
      base,
      route,
      905 + seed * 147 + i,
      x,
      s,
      size,
      size * 1.23,
      height,
      false,
      height > 5 ? 54 : 21,
    )
  })
  for (let j = 0; j < 6; j += 2) {
    const s = base + 61 + 74 * j + rand() * 38
    const weight = biome(s, route).coast
    if (weight < 0.14) continue
    const c = road(s, route).x
    ridge(
      peaks,
      base,
      route,
      662 + seed * 67 + j,
      c + 315,
      s,
      145,
      145,
      weight * (129 + rand() * 78),
      false,
      65,
    )
  }
  const weight = biome(base + 322, route).coast
  // A promontory encloses the bay where the road starts climbing into
  // the forest. Keep these folds on the ocean side of the whole bend.
  if (route === 'trip' && biome(base, route).coast > 0.5 && biome(base + SPAN, route).forest > 0.5) {
    const tip = base + 201
    const shoreX = road(tip, route).x
    ridge(peaks, base, route, 193 + seed, shoreX - 190, tip, 86, 84, 44, false, 76)
    ridge(peaks, base, route, 417 + seed, shoreX - 130, tip - 12, 58, 65, 26, false, 61)
    ridge(peaks, base, route, 591 + seed, shoreX - 260, tip + 50, 96, 77, 52, false, 68)
  }
  if (weight > 0.24 && seed % 3 === 0) {
    const s = base + 375 + rand() * 131
    const x = -510 - rand() * 136
    for (let i = 0; i < 7; i++) {
      // A chain of eroded ridges, including secondary peaks on the flanks.
      const factor = (7 - i) / 7
      ridge(
        peaks,
        base,
        route,
        951 + seed * 17 + i,
        Math.min(-SHIPPING - 101, x + i * 39 + rand() * 40),
        s + i * 64 - 142,
        84 + rand() * 48,
        81 + rand() * 103,
        (38 + rand() * 49) * weight * factor,
        false,
        68,
      )
    }
  }
  if (peaks.vertices.length === 0) return
  return peaks.finish()
}
export function landscape(base: number, route: Route): Tile {
  const lane = new Grid(base),
    earth = new Grid(base),
    plain = new Grid(base)
  for (let i = 0; i <= SPAN; i += 2) {
    const s = base + i,
      r = road(s, route)
    for (const d of [-4.34, 0, 4.34]) {
      const n = { x: -r.grade * r.sin - r.bank * r.cos, y: 1, z: r.grade * r.cos - r.bank * r.sin }
      lane.v(point(r, d), d, i + (base % 32768), 0, 1, n)
    }
    if (i) lane.row(3)
    for (const d of verge) {
      const y = ground(s, d, route)
      const { p, lawn } = garden(r, d, y)
      earth.v(p, d, i + (base % 32768), r.region.canyon, r.region.coast)
      earth.colors[earth.colors.length - 1] = 1 - lawn
    }
    if (i) earth.row(verge.length)
  }
  // Continue the valley outside the shoulder mesh. Use the exact boundary
  // vertices on the inside edge to seal both resolutions.
  for (const side of [-1, 1]) {
    const widths = [62, 77, 106, 147, 199, 310, 490, 880, 1800]
    // Both sides run west to east so their surface normals face up.
    if (side < 0) widths.reverse()
    for (let i = 0; i <= SPAN; i += 2) {
      const s = base + i,
        r = road(s, route)
      const d = 62 * side
      const edge = landPoint(r, d, ground(s, d, route))
      for (const width of widths) {
        const p = { ...edge }
        p.x += side * (width - 62)
        const folds = terrain((s + side * width * 0.52) / 67, side * 2301)
        const rubble = terrain((s - width) / 23, side * 5208)
        const y = 6 + 9.2 * folds + 4.4 * rubble
        const raised = side > 0 ? 58 + 68 * folds + 22 * rubble : -85
        const coast = side > 0 ? r.region.coast : smooth(0, 0.16, r.region.coast)
        p.y = mix(edge.y, mix(y, raised, coast), clamp((width - 62) / 50))
        plain.v(p, width * side, i + (base % 32768), r.region.canyon, r.region.coast)
      }
      if (i) plain.row(widths.length)
    }
  }
  const surfaces = [lane.finish(), earth.finish(), plain.finish()]
  const distant = relief(base, route)
  if (distant) surfaces.push(distant)
  return { base, route, surfaces }
}
