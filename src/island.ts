// The survey and the playable world use one metre per pixel, north at -Z.
// Knots shared by two splines are real junctions, including the dirt shortcuts.
import { clamp, hash, mix, smooth } from './route'
import type { Plot } from './plots'
import { furnishIsland, overlaps, type Fixture } from './roadside'

export type Place = { x: number; z: number }
export const WIDTH = 2304,
  HEIGHT = 1728
export const place = (u: number, v: number): Place => ({ x: u - WIDTH / 2, z: v - HEIGHT / 2 })
export const distance = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.z - b.z)
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
type XY = [number, number]
const A: XY = [925, 353],
  B: XY = [1473, 382],
  C: XY = [1784, 617],
  D: XY = [1797, 753],
  E: XY = [1394, 1375],
  F: XY = [571, 886],
  G: XY = [941, 674],
  H: XY = [1229, 722],
  I: XY = [1500, 570],
  J: XY = [1266, 899],
  K: XY = [1513, 1309],
  L: XY = [800, 1014],
  M: XY = [737, 1411],
  N: XY = [711, 769],
  P: XY = [1185, 354],
  Q: XY = [1207, 793],
  R: XY = [1550, 843],
  S: XY = [1701, 1190]
const layout: XY[][] = [
  [
    [645, 388],
    [716, 389],
    [807, 387],
    A,
    [1015, 304],
    [1072, 301],
    P,
    [1254, 382],
    [1335, 391],
    [1442, 385],
    B,
    [1552, 360],
    [1640, 341],
    [1710, 352],
    [1763, 390],
    [1800, 461],
    [1802, 512],
    [1792, 580],
    C,
    [1777, 685],
    D,
    [1840, 845],
    [1864, 923],
    [1856, 985],
    [1812, 1061],
    [1747, 1130],
    S,
    [1670, 1260],
    [1622, 1336],
    [1550, 1376],
    [1485, 1389],
    E,
    [1288, 1330],
    [1193, 1293],
    [1097, 1274],
    [1034, 1273],
    [980, 1281],
    [914, 1306],
    [823, 1371],
    M,
    [654, 1425],
    [549, 1412],
    [460, 1368],
    [418, 1290],
    [424, 1195],
    [467, 1101],
    [533, 1013],
    [567, 943],
    F,
    [546, 807],
    [477, 684],
    [433, 598],
    [428, 527],
    [451, 471],
    [500, 425],
    [566, 401],
  ],
  [
    A,
    [955, 401],
    [959, 495],
    [954, 592],
    G,
    [910, 732],
    [860, 758],
    [787, 765],
    N,
    [672, 798],
    [649, 850],
    [610, 879],
    F,
  ],
  [G, [1042, 697], [1158, 708], H, [1308, 724], [1366, 708], [1424, 654], I, [1471, 494], [1468, 427], B],
  [I, [1555, 604], [1641, 616], [1718, 616], C],
  [H, Q, [1220, 861], J, [1345, 901], [1464, 855], R, [1683, 872], [1752, 861], [1790, 811], D],
  [E, [1455, 1335], K, [1553, 1245], [1610, 1223], S],
  [J, [1324, 993], [1420, 1050], [1495, 1162], K],
  [F, [661, 957], [720, 1008], L, [923, 964], [1040, 928], [1146, 926], J],
  [L, [739, 1144], [640, 1202], [666, 1280], M],
  [P, [1158, 425], [1096, 485], [1091, 559], [1134, 620], [1212, 642], H],
  [N, [683, 702], [649, 662], [608, 605], [619, 549], [682, 509], [776, 490], [852, 539], [895, 590], G],
  [S, [1768, 1222], [1800, 1264], [1815, 1354], [1789, 1399]],
  [R, [1606, 777], [1618, 725], [1715, 707], D],
]
const shore: XY[] = [
  [340, 131],
  [410, 180],
  [478, 237],
  [561, 201],
  [655, 213],
  [704, 303],
  [814, 295],
  [865, 230],
  [913, 153],
  [1010, 160],
  [1102, 138],
  [1197, 223],
  [1265, 245],
  [1337, 226],
  [1420, 175],
  [1559, 146],
  [1715, 170],
  [1817, 227],
  [1914, 345],
  [2003, 414],
  [2019, 535],
  [1955, 637],
  [1993, 780],
  [2060, 901],
  [2041, 1050],
  [1980, 1124],
  [2039, 1278],
  [2043, 1395],
  [2071, 1573],
  [1930, 1513],
  [1809, 1580],
  [1654, 1550],
  [1581, 1616],
  [1435, 1595],
  [1248, 1557],
  [1190, 1424],
  [1110, 1409],
  [1055, 1525],
  [944, 1513],
  [831, 1462],
  [746, 1511],
  [649, 1484],
  [584, 1467],
  [515, 1512],
  [383, 1423],
  [361, 1282],
  [270, 1257],
  [267, 1163],
  [329, 1032],
  [444, 904],
  [440, 789],
  [351, 755],
  [323, 666],
  [281, 608],
  [319, 511],
  [264, 426],
  [332, 281],
]
export const landmarks = [
  { name: 'Northshore', ...place(645, 388) },
  { name: 'Pine Hollow', ...place(803, 503) },
  { name: 'Beacon Point', ...place(1640, 341) },
  { name: 'East Village', ...place(1641, 616) },
  { name: 'Cedar Vale', ...place(1042, 697) },
  { name: 'West Bay', ...place(467, 1101) },
  { name: 'Copper Pass', ...place(1345, 901) },
  { name: 'Redstone Ridge', ...place(1610, 1223) },
  { name: 'Raven Gorge', ...place(1034, 1273) },
]
export function district(p: Place) {
  let best = landmarks[0]
  for (const l of landmarks) if (distance(p, l) < distance(p, best)) best = l
  return best.name
}
export type Sample = Place & { s: number; yaw: number; curve: number; id: number; junction: boolean }
export type Track = { samples: Sample[]; length: number; dirt: boolean; index: number }
type Node = Place & { links: { to: number; cost: number }[] }
export type Hit = Place & { d: number; distance: number; yaw: number; s: number; track: Track }
export type Prop = Place & {
  y: number
  radius: number
  seed: number
  size: number
  kind: 'tree' | 'rock' | 'bush'
}
export type Lot = { plot: Plot; center: Place }
export const TILE = 72
export const GROUND_INSET = 0.087
export const roadHalfWidth = (t: Track) => (t.dirt ? 3.1 : 4.34)
export const roadInset = (t: Track) => (t.dirt ? 0.027 : t.index ? 0.012 : 0)
// Maximum horizontal radii of the five flora meshes and their canopy cards.
// Keep road setbacks in step with the non-uniform scaling in IslandView.
const crown = [7.29, 5.77, 4.61, 5.11, 6.45]
export const species = (seed: number) => Math.floor(hash(seed + 11) * crown.length)
export const treeScale = (seed: number) => (0.72 + hash(seed + 9) * 0.28) / 13
export function propSpread(kind: Prop['kind'], seed: number, canyon: number) {
  return kind === 'tree'
    ? crown[species(seed)] * treeScale(seed)
    : kind === 'rock'
      ? 1.94
      : canyon > 0.48
        ? 0.53
        : 1.18
}
export const key = (i: number, j: number) => i + j * 256
export const tileKey = (x: number, z: number) => key(Math.floor(x / TILE), Math.floor(z / TILE))
const sq = (x: number) => x * x
const cubic = (a: number, b: number, c: number, d: number, t: number) =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
export const STEP = 3
export const COLS = WIDTH / STEP + 1,
  ROWS = HEIGHT / STEP + 1
const count = COLS * ROWS
const field = (arr: Float32Array, x: number, z: number) => {
  const u = clamp((x + WIDTH / 2) / STEP, 0, COLS - 1.001),
    v = clamp((z + HEIGHT / 2) / STEP, 0, ROWS - 1.001)
  const i = Math.floor(u),
    j = Math.floor(v),
    k = i + j * COLS
  return mix(mix(arr[k], arr[k + 1], u - i), mix(arr[k + COLS], arr[k + COLS + 1], u - i), v - j)
}
function addTo<T>(bins: Map<number, T[]>, k: number, item: T) {
  const bin = bins.get(k)
  if (bin) bin.push(item)
  else bins.set(k, [item])
}

export class Island {
  tracks: Track[] = []
  nodes: Node[] = []
  shore = new Float32Array(count).fill(160)
  terrain = new Float32Array(count)
  clearance = new Float32Array(count).fill(42)
  tiles = new Map<number, Prop[]>()
  lots: Lot[] = []
  fixtures: Fixture[] = []
  private streetBins = new Map<number, Fixture[]>()
  private segments = new Map<number, { track: Track; i: number }[]>()
  constructor() {
    this.network()
    this.elevation()
    this.settle()
  }
  private network() {
    const shared = new Map<XY, number>()
    for (const [index, knots] of layout.entries()) {
      const closed = index === 0,
        n = knots.length,
        dirt = index >= 4
      const knot = (i: number) => knots[closed ? (i + n) % n : clamp(i, 0, n - 1)]
      const samples: Sample[] = []
      let s = 0
      const append = (p: Place, anchor?: XY) => {
        const prev = samples.at(-1)
        let id = anchor && shared.get(anchor)
        if (id === undefined) {
          id = this.nodes.push({ ...p, links: [] }) - 1
          if (anchor) shared.set(anchor, id)
        }
        if (prev) {
          const len = distance(prev, p),
            cost = len * (dirt ? 1.27 : 1)
          this.nodes[id].links.push({ to: prev.id, cost })
          this.nodes[prev.id].links.push({ to: id, cost })
          s += len
        }
        samples.push({ ...p, s, id, yaw: 0, curve: 0, junction: false })
      }
      for (let i = 0; i < n - (closed ? 0 : 1); i++) {
        const a = knot(i - 1),
          b = knot(i),
          c = knot(i + 1),
          d = knot(i + 2)
        const steps = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 2)
        for (let k = 0; k < steps; k++) {
          const coord = (j: number) => cubic(a[j], b[j], c[j], d[j], k / steps)
          append(place(coord(0), coord(1)), k ? undefined : b)
        }
      }
      const end = knot(closed ? n : n - 1)
      append(place(...end), end)
      const track = { samples, length: s, dirt, index }
      this.tracks.push(track)
      const adj = (i: number) =>
        samples[closed ? (i + samples.length - 1) % (samples.length - 1) : clamp(i, 0, samples.length - 1)]
      for (let i = 0; i < samples.length; i++) {
        const p = samples[i],
          a = adj(i - 1),
          b = adj(i + 1)
        p.yaw = Math.atan2(b.x - a.x, a.z - b.z)
        if (i < samples.length - 1) addTo(this.segments, tileKey(p.x, p.z), { track, i })
      }
      for (let i = 0; i < samples.length; i++)
        samples[i].curve = wrapAngle(adj(i + 2).yaw - adj(i - 2).yaw) / distance(adj(i + 2), adj(i - 2))
    }
    for (const t of this.tracks) for (const p of t.samples) p.junction = this.nodes[p.id].links.length > 2
  }
  private elevation() {
    // A signed coastal distance field drives land height, breakers and safe travel.
    for (let j = 0; j < ROWS; j++) {
      const v = j * STEP,
        cuts: number[] = []
      for (let i = 0; i < shore.length; i++) {
        const [x, z] = shore[i],
          [a, b] = shore[(i + 1) % shore.length]
        if (z > v !== b > v) cuts.push(x + ((a - x) * (v - z)) / (b - z))
        if (v < Math.min(z, b) - 160 || v > Math.max(z, b) + 160) continue
        const lo = Math.max(0, Math.floor((Math.min(x, a) - 160) / STEP)),
          hi = Math.min(COLS - 1, Math.ceil((Math.max(x, a) + 160) / STEP))
        for (let h = lo; h <= hi; h++) {
          const u = h * STEP,
            t = clamp(((u - x) * (a - x) + (v - z) * (b - z)) / (sq(a - x) + sq(b - z)))
          const k = h + j * COLS
          this.shore[k] = Math.min(
            this.shore[k],
            Math.sqrt(sq(u - x - t * (a - x)) + sq(v - z - t * (b - z))),
          )
        }
      }
      cuts.sort((a, b) => a - b)
      let c = 0
      for (let i = 0; i < COLS; i++) {
        const u = i * STEP,
          k = i + j * COLS
        while (c < cuts.length && u >= cuts[c]) c++
        const coast = (this.shore[k] =
          (c % 2 ? 1 : -1) * this.shore[k] +
          Math.sin(u * 0.09 + v * 0.05) * 3 +
          Math.sin(v * 0.16 - u * 0.08) * 1.6 +
          Math.sin(u * 0.037 - v * 0.016) * Math.cos(v * 0.028 + u * 0.01) * 9 +
          Math.cos(u * 0.251 + v * 0.172) * 1.35)
        const dune =
          3.8 * Math.sin(u * 0.013 + v * 0.006) +
          2.4 * Math.sin(v * 0.023 - u * 0.009) +
          1.8 * Math.sin(u * 0.036 + v * 0.016)
        const warp = smooth(780, 1010, v)
        const east = u + warp * (17 * Math.sin(v * 0.042 + u * 0.013) + 6 * Math.cos(v * 0.074 - u * 0.026))
        const south = v + warp * (14 * Math.sin(u * 0.033 - v * 0.019) + 4 * Math.sin(v * 0.063 + u * 0.106))
        const hill = (x: number, z: number, w: number, h: number) =>
          Math.max(0, 1 - sq((east - x) / w) - sq((south - z) / h)) ** 2
        const mesas =
          46 * hill(931, 1090, 216, 137) +
          38 * hill(1206, 1010, 171, 133) +
          42 * hill(1672, 990, 233, 112) +
          27 * hill(1430, 1173, 125, 89) +
          27 * hill(1877, 1386, 145, 164) +
          24 * hill(1527, 1502, 157, 94) +
          19 * hill(684, 598, 219, 135) +
          17 * hill(1080, 467, 131, 206)
        this.terrain[k] =
          coast < 0 ? coast * 0.32 : coast * 0.019 + smooth(-8, 110, coast) * (13 + dune + mesas) + 0.2
      }
    }
    // Fit a smooth longitudinal profile, then project grid points onto the
    // segments. Using the closest sample here produces a step every two metres.
    // Limit sustained road gradients before rounding over each summit.
    // Propagate both cut and fill limits through the shared junction nodes
    // so two roads cannot choose different heights for the same crossing.
    const cut = this.nodes.map(p => this.height(p)),
      fill = cut.slice()
    for (let pass = 0; pass < 2; pass++)
      for (const t of this.tracks) {
        const a = t.samples
        const limit = t.dirt ? 0.148 : 0.104
        for (const dir of [1, -1]) {
          for (let i = dir === 1 ? 1 : a.length - 2; i >= 0 && i < a.length; i += dir) {
            const p = a[i],
              q = a[i - dir],
              rise = limit * Math.abs(p.s - q.s)
            cut[p.id] = Math.min(cut[p.id], cut[q.id] + rise)
            fill[p.id] = Math.max(fill[p.id], fill[q.id] - rise)
          }
        }
      }
    const grade = new Float32Array(count)
    for (const t of this.tracks) {
      const a = t.samples
      const elevations = a.map(p => mix(cut[p.id], fill[p.id], 0.38))
      const profile = a.map((p, i) => {
        let sum = 0,
          weights = 0
        for (let j = -16; j <= 16; j++) {
          const k = t.index ? clamp(i + j, 0, a.length - 1) : (i + j + a.length - 1) % (a.length - 1)
          const weight = Math.exp((-j * j) / (t.dirt ? 46 : 65))
          sum += elevations[k] * weight
          weights += weight
        }
        return sum / weights
      })
      for (let n = 1; n < a.length; n++) {
        const p = a[n - 1],
          q = a[n]
        const dx = q.x - p.x,
          dz = q.z - p.z,
          len2 = dx * dx + dz * dz
        const u = Math.round((p.x + q.x + WIDTH) / (2 * STEP)),
          v = Math.round((p.z + q.z + HEIGHT) / (2 * STEP))
        for (let j = v - 10; j <= v + 10; j++)
          for (let i = u - 10; i <= u + 10; i++) {
            const x = i * STEP - WIDTH / 2 - p.x,
              z = j * STEP - HEIGHT / 2 - p.z
            const f = clamp((x * dx + z * dz) / len2)
            const k = i + j * COLS,
              d2 = sq(x - dx * f) + sq(z - dz * f)
            if (d2 >= sq(this.clearance[k])) continue
            this.clearance[k] = Math.sqrt(d2)
            grade[k] = mix(profile[n - 1], profile[n], f)
          }
      }
    }
    for (let i = 0; i < count; i++) {
      const d = this.clearance[i]
      if (d < 27) {
        const apron = 17 + Math.min(10, Math.abs(this.terrain[i] - grade[i]) * 0.94)
        this.terrain[i] = mix(grade[i], this.terrain[i], smooth(7, apron, d))
      }
      // Erosion on the exposed red-rock slopes, well away from road cuts.
      // The same ledges are visible under the wheels and from the air.
      const x = (i % COLS) * STEP,
        z = Math.floor(i / COLS) * STEP,
        h = this.terrain[i]
      if (d < 9 || z < 775 || h < 7) continue
      const bed = smooth(775, 988, z) * smooth(9, 18, d) * smooth(7, 19, h)
      const rifts =
        Math.sin(x * 0.054 + Math.sin(z * 0.04) * 1.7) +
        Math.sin(z * 0.073 - x * 0.018 + Math.cos(x * 0.052) * 1.2)
      const layer = h + 0.84 * rifts
      const terraces = 1.13 * Math.sin(layer * 0.83) + 0.4 * Math.sin(layer * 1.66)
      this.terrain[i] += bed * (rifts * 1.67 + terraces * smooth(17, 29, h))
    }
    // Blend the crossfall where two independently graded alignments meet.
    // Work on the shared height field so tyres, junctions and shoulders agree.
    const filtered = new Float32Array(count)
    for (let pass = 0; pass < 3; pass++) {
      for (let k = 0; k < count; k++) {
        if (this.clearance[k] > 12) continue
        const a = this.terrain
        filtered[k] = (a[k - 1] + 2 * a[k] + a[k + 1]) * 0.25
      }
      for (let k = 0; k < count; k++) {
        const d = this.clearance[k]
        if (d > 9) continue
        this.terrain[k] = mix(
          (filtered[k - COLS] + 2 * filtered[k] + filtered[k + COLS]) * 0.25,
          this.terrain[k],
          smooth(5, 9, d),
        )
      }
    }
  }
  private occupied(p: Place, margin: number, underbody = -Infinity, moving = false) {
    const bin = this.streetBins.get(tileKey(p.x, p.z))
    if (bin) for (const f of bin) if (overlaps(f, p, margin, underbody, moving)) return true
    return false
  }
  canGrow(p: Place) {
    return (
      field(this.clearance, p.x, p.z) > 6.25 &&
      !this.occupied(p, 0.65) &&
      !this.lots.some(l => sq(l.center.x - p.x) + sq(l.center.z - p.z) < sq(17))
    )
  }
  height(p: Place) {
    return field(this.terrain, p.x, p.z)
  }
  coast(p: Place) {
    return field(this.shore, p.x, p.z)
  }
  region(p: Place) {
    const coast = 1 - smooth(24, 145, this.coast(p))
    const canyon = (1 - coast) * smooth(-145, 50, p.z + 0.24 * p.x + 31 * Math.sin(p.x * 0.009))
    return { forest: 1 - coast - canyon, canyon, coast }
  }
  sample(track: Track, s: number) {
    const m = track.samples
    const at = track.index === 0 ? s - track.length * Math.floor(s / track.length) : clamp(s, 0, track.length)
    let low = 0,
      high = m.length - 1
    while (high - low > 1) {
      const mid = (low + high) >> 1
      if (m[mid].s <= at) low = mid
      else high = mid
    }
    const a = m[low],
      b = m[high],
      f = (at - a.s) / (b.s - a.s)
    return {
      x: mix(a.x, b.x, f),
      z: mix(a.z, b.z, f),
      yaw: a.yaw + wrapAngle(b.yaw - a.yaw) * f,
      curve: mix(a.curve, b.curve, f),
      s,
    }
  }
  frame(s: number, track = this.tracks[0]) {
    const p = this.sample(track, s),
      sin = Math.sin(p.yaw),
      cos = Math.cos(p.yaw)
    const grade =
      (this.height({ x: p.x + 2 * sin, z: p.z - 2 * cos }) -
        this.height({ x: p.x - 2 * sin, z: p.z + 2 * cos })) /
      4
    return {
      ...p,
      y: this.height(p),
      sin,
      cos,
      len: 1,
      bank: 0,
      grade,
      region: this.region(p),
      route: 'island' as const,
    }
  }
  nearest(p: Place, ringOnly = false): Hit {
    let best = Infinity,
      which = this.tracks[0],
      s = 0
    function check(track: Track, i: number) {
      const a = track.samples[i],
        b = track.samples[i + 1],
        dx = b.x - a.x,
        dz = b.z - a.z
      const f = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz))
      const d = sq(p.x - a.x - f * dx) + sq(p.z - a.z - f * dz)
      if (d < best) {
        best = d
        which = track
        s = mix(a.s, b.s, f)
      }
    }
    const col = Math.floor(p.x / TILE),
      row = Math.floor(p.z / TILE)
    for (let j = row - 1; j <= row + 1; j++)
      for (let i = col - 1; i <= col + 1; i++) {
        const bin = this.segments.get(key(i, j))
        if (bin) for (const e of bin) if (!ringOnly || e.track.index === 0) check(e.track, e.i)
      }
    if (best > sq(TILE - 3))
      for (const track of this.tracks) {
        if (ringOnly && track.index) break
        for (let i = 0; i < track.samples.length - 1; i++) check(track, i)
      }
    const a = this.sample(which, s)
    return {
      ...a,
      track: which,
      d: (p.x - a.x) * Math.cos(a.yaw) + (p.z - a.z) * Math.sin(a.yaw),
      distance: Math.sqrt(best),
    }
  }
  private settle() {
    // Plan drives before scattering trees. Keep junction sight lines and trail exits clear.
    for (const track of this.tracks.slice(0, 4)) {
      for (let s = 31; s < track.length - 25; s += 64) {
        const frame = this.frame(s, track)
        if (Math.abs(frame.curve) > 0.017 || track.samples.some(p => p.junction && Math.abs(p.s - s) < 36))
          continue
        for (const side of [-1, 1]) {
          const seed = Math.floor(s) * 17 + side * 123 + track.index * 7391
          if (hash(seed) > (frame.region.canyon > 0.5 ? 0.19 : track.index ? 0.72 : 0.59)) continue
          const center = { x: frame.x + frame.cos * side * 20, z: frame.z + frame.sin * side * 20 }
          if (
            this.coast(center) < 35 ||
            this.nearest(center).distance < 17 ||
            this.lots.some(l => distance(l.center, center) < 38)
          )
            continue
          const y = frame.y,
            coastal = this.coast(center) < 110,
            drive = (hash(seed + 3) < 0.5 ? -1 : 1) * (coastal ? 5.6 : 4.9)
          const plot = {
            frame,
            seed,
            side,
            y,
            width: 11.7,
            drive,
            driveS: s + drive,
            driveWidth: 3.9,
            coastal,
            pool: coastal && hash(seed + 2) < 0.4,
            front: 14,
          }
          this.lots.push({ plot, center })
          const u = Math.round((center.x + WIDTH / 2) / STEP),
            v = Math.round((center.z + HEIGHT / 2) / STEP)
          for (let j = v - 10; j <= v + 10; j++)
            for (let i = u - 10; i <= u + 10; i++) {
              const dx = i * STEP - WIDTH / 2 - frame.x,
                dz = j * STEP - HEIGHT / 2 - frame.z
              const along = Math.abs(dx * frame.sin - dz * frame.cos),
                across = side * (dx * frame.cos + dz * frame.sin)
              const k = i + j * COLS
              if (across < 6 || this.clearance[k] < 6) continue
              const edge = Math.max(along - 13, across - 32)
              this.terrain[k] = mix(
                this.terrain[k],
                y,
                (1 - smooth(0, 8, edge)) * smooth(6, 12, this.clearance[k]),
              )
            }
        }
      }
    }
    this.fixtures = furnishIsland(this, district)
    for (const f of this.fixtures) {
      // All props and the widest tested canopy fit within one adjacent bin.
      const bin = tileKey(f.x, f.z)
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) addTo(this.streetBins, bin + key(a, b), f)
    }
    for (let v = 104; v < 1640; v += 6)
      for (let u = 235; u < 2100; u += 6) {
        const seed = u + v * 3001,
          p = place(u + hash(seed) * 5, v + hash(seed + 1) * 5)
        const coast = this.coast(p),
          clear = field(this.clearance, p.x, p.z)
        if (coast < 1 || clear < 6.5) continue
        const b = this.region(p),
          thicket = Math.sin(u * 0.031 + v * 0.02) + Math.cos(v * 0.042 - u * 0.019)
        if (hash(seed + 2) > 0.15 + b.forest * (0.28 + 0.17 * thicket) + 0.1 * b.coast) continue
        if (this.lots.some(l => sq(l.center.x - p.x) + sq(l.center.z - p.z) < sq(21))) continue
        const tree = coast > 18 && hash(seed + 3) < 0.77 * b.forest + 0.27 * b.coast + 0.025
        const rock = !tree && (coast < 14 || hash(seed + 4) < 0.23 + 0.3 * b.canyon)
        const kind = tree ? 'tree' : rock ? 'rock' : 'bush'
        const natural = tree
          ? 7 + hash(seed + 5) * 12
          : rock
            ? 1.1 + hash(seed + 5) ** 3 * (3 + 5 * b.canyon)
            : 0.55 + hash(seed + 5) * 1.45
        // The centre alone is not enough: a rotated boulder can be nearly
        // twice its nominal size. Leave a shoulder even at dirt junctions.
        const spread = propSpread(kind, seed, b.canyon)
        const size = Math.min(natural, (clear - 5.35) / spread)
        if (size < (tree ? 6.5 : 0.5) || this.occupied(p, spread * size + 0.35)) continue
        const radius = tree ? 0.42 : rock ? size * 0.64 : 0
        addTo(this.tiles, tileKey(p.x, p.z), {
          ...p,
          y: this.height(p),
          kind,
          radius,
          seed,
          size,
        })
      }
  }
  blocked(p: Place, margin = 1, underbody = -Infinity, moving = false) {
    if (this.coast(p) < 5 || this.occupied(p, margin, underbody, moving)) return true
    const col = Math.floor(p.x / TILE),
      row = Math.floor(p.z / TILE)
    for (let i = col - 1; i <= col + 1; i++)
      for (let j = row - 1; j <= row + 1; j++) {
        const bin = this.tiles.get(key(i, j))
        if (bin)
          for (const prop of bin)
            if (prop.radius && sq(prop.x - p.x) + sq(prop.z - p.z) < sq(prop.radius + margin)) {
              if (
                prop.kind === 'rock' &&
                underbody > prop.y + prop.size * (0.794 * (0.8 + 0.64 * hash(prop.seed + 9)) - 0.21)
              )
                continue
              return true
            }
      }
    for (const lot of this.lots) {
      const f = lot.plot.frame,
        dx = p.x - f.x,
        dz = p.z - f.z
      if (Math.abs(dx) > 45 || Math.abs(dz) > 45) continue
      const x = dx * f.sin - dz * f.cos,
        z = lot.plot.side * (dx * f.cos + dz * f.sin)
      if (Math.abs(x) < 10 + margin && z > 13 - margin && z < 26 + margin) return true
      if (underbody > lot.plot.y + 1.3) continue
      const w = lot.plot.width
      if (
        (Math.abs(Math.abs(x) - w) < margin && z > 8.83 && z < 24.8) ||
        (Math.abs(x) < w &&
          (Math.abs(z - 24.8) < margin || (Math.abs(z - 8.83) < margin && Math.abs(x - lot.plot.drive) > 2)))
      )
        return true
    }
    return false
  }
  destination(p: Place): Place | null {
    if (this.coast(p) < 0) return null
    if (!this.blocked(p, 1.6)) return { x: p.x, z: p.z }
    for (let r = 1; r <= 36; r++)
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 12,
          q = { x: p.x + r * Math.sin(a), z: p.z + r * Math.cos(a) }
        if (!this.blocked(q, 1.6)) return q
      }
    return null
  }
  surface(p: Place) {
    const hit = this.nearest(p)
    const verge = this.coast(p) < 26 ? 0.89 : 0.72
    const roughness = hit.track.dirt
      ? mix(0.32, verge, smooth(2.55, 3.7, hit.distance))
      : mix(0, verge, smooth(3.7, 5.3, hit.distance))
    return {
      hit,
      roughness,
      name:
        hit.distance < roadHalfWidth(hit.track)
          ? hit.track.dirt
            ? 'Dirt trail'
            : 'Asphalt'
          : this.coast(p) < 26
            ? 'Beach'
            : this.region(p).canyon > 0.5
              ? 'Sandstone'
              : 'Grassland',
    }
  }
  // A* on sampled road centrelines. Access legs keep the exact off-road endpoints.
  route(a: Place, b: Place): Place[] {
    const closest = (p: Place) => {
      const h = this.nearest(p)
      let best = h.track.samples[0]
      for (const s of h.track.samples) if (Math.abs(s.s - h.s) < Math.abs(best.s - h.s)) best = s
      return best.id
    }
    const start = closest(a),
      end = closest(b),
      cost = new Float64Array(this.nodes.length).fill(Infinity)
    const prev = new Int32Array(this.nodes.length).fill(-1),
      open = new Set([start])
    const heuristic = (id: number) => cost[id] + distance(this.nodes[id], this.nodes[end])
    cost[start] = 0
    while (open.size) {
      let best = Infinity,
        id = start
      for (const k of open) {
        const f = heuristic(k)
        if (f < best) {
          best = f
          id = k
        }
      }
      if (id === end) break
      open.delete(id)
      for (const { to, cost: step } of this.nodes[id].links) {
        if (cost[id] + step >= cost[to]) continue
        cost[to] = cost[id] + step
        prev[to] = id
        open.add(to)
      }
    }
    const path: Place[] = [b]
    for (let i = end; i !== -1; i = prev[i]) path.push(this.nodes[i])
    if (distance(a, b) < Math.max(18, distance(a, this.nodes[start]) + distance(b, this.nodes[end])))
      return [a, b]
    path.push(a)
    return path.reverse()
  }
}
let world: Island | undefined
export function island(): Island {
  return (world ??= new Island())
}
