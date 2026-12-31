import type { Island, Place } from './island'
import { type Frame, type Route, ground, hash, point, road, SEG } from './route'
import { crossing, WARNING_DISTANCE } from './pavement'
import { frontage, garden, guardrail } from './plots'
import { signStation } from './signs'

// Half-length along the verge, half-depth across it and height in metres.
// The narrow posts reserve their real footprint. The panels sit above them.
const footprint = {
  lamp: [0.2, 0.2, 7.65],
  pole: [0.18, 0.18, 8.6],
  shelter: [2.85, 1.28, 2.94],
  lookout: [2.85, 1.18, 2.72],
  board: [0.16, 1.52, 3.1],
  limit: [0.15, 0.38, 2.41],
  guide: [0.112, 0.112, 1.17],
  chevron: [0.12, 0.43, 2.01],
  works: [4.86, 0.77, 1.92],
  rail: [7.2, 0.18, 0.89],
  trail: [2.85, 0.23, 2.24],
} as const
export type FixtureKind = keyof typeof footprint
export type Fixture = Place & {
  y: number
  s: number
  sin: number
  cos: number
  grade: number
  d: number
  side: number
  kind: FixtureKind
  seed: number
  track: number
  name: string
  length: number
  depth: number
  height: number
  limit?: 50 | 80
  next?: Fixture
}
const spread: Record<FixtureKind, number> = {
  pole: 6.46,
  lamp: 5.69,
  shelter: 6.72,
  lookout: 7.17,
  board: 7.28,
  limit: 5.85,
  works: 5.92,
  rail: 5.33,
  trail: 5.61,
  guide: 5.17,
  chevron: 5.61,
}

function fixture(
  r: Frame,
  side: number,
  kind: FixtureKind,
  seed: number,
  track = -1,
  d = spread[kind],
): Fixture {
  const p = point(r, side * d)
  const [length, depth, height] = footprint[kind]
  return {
    ...p,
    s: r.s,
    sin: r.sin,
    cos: r.cos,
    grade: r.grade,
    d,
    side,
    kind,
    seed,
    track,
    name: '',
    length,
    depth,
    height,
  }
}

// Oriented footprints leave the entire driving surface clear. Test the
// car's underbody separately, so it can jump over low roadside objects.
export function overlaps(f: Fixture, p: Place, margin: number, underbody = -Infinity, moving = false) {
  const x = p.x - f.x,
    z = p.z - f.z
  if (Math.abs(x) > f.length + f.depth + margin || Math.abs(z) > f.length + f.depth + margin) return false
  const along = x * f.sin - z * f.cos,
    across = x * f.cos + z * f.sin
  if (underbody > f.y + f.height + along * f.grade) return false
  // Reserve the approach cones for landscaping and teleport checks. A
  // moving car only hits the rigid barricade here. The cones scatter.
  if (moving && f.kind === 'works') return Math.abs(along) < 1.27 + margin && Math.abs(across) < 0.58 + margin
  return Math.abs(along) < f.length + margin && Math.abs(across) < f.depth + margin
}
export function lampPosition(f: Fixture) {
  const arm = f.side * 3.17
  return { x: f.x - arm * f.cos, y: f.y + 7.29, z: f.z - arm * f.sin, tone: hash(f.seed) < 0.65 ? 1 : -1 }
}

// The wire and its clearance test share the exact same sag profile.
export function wirePoint(a: Fixture, b: Fixture, d: number, t: number) {
  const span = Math.hypot(b.x - a.x, b.z - a.z)
  return {
    x: (1 - t) * (a.x + d * a.cos) + t * (b.x + d * b.cos),
    y: 8.1 + (1 - t) * a.y + t * b.y - 4 * t * (1 - t) * Math.min(1.5, span * 0.019),
    z: (1 - t) * (a.z + d * a.sin) + t * (b.z + d * b.sin),
  }
}
function clearsCrest(world: Island, a: Fixture, b: Fixture) {
  for (const d of [-0.94, 0.94])
    for (let j = 1; j < 36; j++) {
      const p = wirePoint(a, b, d, j / 36)
      if (p.y - world.height(p) < 5.6) return false
    }
  return true
}

// Reserve the roadside before placing vegetation. Spacing follows the
// street graph rather than the streaming grid, including at the lap seam.
export function furnishIsland(world: Island, district: (p: Place) => string) {
  const result: Fixture[] = []
  for (const t of world.tracks) {
    const junctions = t.samples.filter(a => a.junction)
    const near = (s: number, distance: number) => junctions.some(a => Math.abs(a.s - s) < distance)
    const plots = world.lots.map(l => l.plot).filter(l => world.nearest(l.frame).track === t)
    function add(kind: FixtureKind, s: number, side: number) {
      const seed = t.index * 4253 + Math.round(s) * 11 + side
      const r = world.frame(s, t)
      const f = fixture(r, side, kind, seed, t.index, t.dirt ? spread[kind] - 1 : spread[kind])
      if (near(s, 13 + f.length)) return
      if (!t.index) {
        if (
          Math.abs(s - signStation(s)) < 5 + f.length ||
          Math.abs(s - crossing(s).s + WARNING_DISTANCE) < 4 + f.length
        )
          return
        if (Math.abs(s - Math.round(s / 36) * 36) < f.length + 1 && kind !== 'rail') return
      }
      for (const l of plots) {
        if (l.side !== side) continue
        if (Math.abs(s - l.driveS) < 4 + f.length) return
        if (Math.abs(s - l.frame.s) < l.width + f.length + 1 && f.d + f.depth > 7.65) return
      }
      f.y = world.height(f) - 0.086
      // Fit both ends to the terrain, leaving foundations on the soil.
      if (f.length > 1) {
        const at = (k: number) => world.height({ x: f.x + k * r.sin, z: f.z - k * r.cos })
        f.grade = (at(f.length) - at(-f.length)) / (2 * f.length)
        if (Math.abs(f.grade) > (kind === 'rail' ? 0.19 : 0.085)) return
        if (Math.abs(at(f.length) + at(-f.length) - 2 * world.height(f)) > 0.42) return
        if (kind === 'shelter' || kind === 'lookout') {
          let low = Infinity,
            high = -Infinity
          for (const u of [-f.length, 0, f.length])
            for (const v of [-1.04, 1.04]) {
              const h = world.height({ x: f.x + r.sin * u + r.cos * v, z: f.z - r.cos * u + r.sin * v })
              low = Math.min(low, h)
              high = Math.max(high, h)
            }
          // Level pads at the uphill edge. Avoid building on a steep bank.
          if (high - low > 0.55) return
          f.y = high - 0.09
        }
      }
      // Test corners against *all* streets, including acute intersections.
      for (const u of [-f.length, 0, f.length])
        for (const v of [-f.depth, f.depth]) {
          const p = { x: f.x + r.sin * u + r.cos * v, z: f.z - r.cos * u + r.sin * v }
          const h = world.nearest(p)
          if (h.distance < (h.track.dirt ? 3.85 : 5.02) || world.coast(p) < 6) return
        }
      if (result.some(o => (o.x - f.x) ** 2 + (o.z - f.z) ** 2 < (o.length + f.length + 4.2) ** 2)) return
      if (kind === 'board') f.name = district(world.sample(t, s - side * 65))
      if (kind === 'limit') f.limit = t.index || plots.some(l => Math.abs(l.frame.s - s) < 78) ? 50 : 80
      result.push(f)
      return f
    }
    // Signed approaches to real junctions, in both directions.
    for (const j of junctions)
      for (const side of [-1, 1]) {
        const s = j.s + side * 27
        if (s > 8 && s < t.length - 8) add(t.dirt ? 'trail' : 'board', s, side)
      }
    if (t.dirt) {
      for (let s = 55; s < t.length - 20; s += 84) {
        const r = world.frame(s, t)
        const side = r.curve > 0 ? -1 : 1
        add(Math.abs(r.curve) > 0.006 ? 'rail' : hash(s + t.index) > 0.36 ? 'trail' : 'works', s, side)
      }
      // Reflective guideposts lead across open trails. On a sharp bend
      // replace the outer one with a two-sided inward pointing chevron.
      for (let s = 23; s < t.length - 14; s += 36) {
        const r = world.frame(s, t),
          outside = r.curve > 0 ? -1 : 1
        const sharp = Math.abs(r.curve) > 0.006
        if (!add(sharp ? 'chevron' : 'guide', s, outside)) add('guide', s, -outside)
      }
      continue
    }
    let previous: Fixture | undefined
    for (let i = 0, s = 19; s < t.length - 10; i++, s += 42) {
      const r = world.frame(s, t),
        outside = r.curve > 0 ? -1 : 1
      const livedIn = plots.some(l => Math.abs(l.frame.s - s) < 66)
      const lighting = livedIn || near(s, 58)
      const side = r.region.coast > 0.55 ? 1 : -1
      if (lighting) add('lamp', s, side)
      // Thin telephone lines follow settled streets in runs, breaking at
      // crossings and open stretches of the canyon.
      if (r.region.canyon < 0.7 && !near(s, 15)) {
        const post = add('pole', s + 6, -side) ?? add('pole', s + 10, -side)
        if (post) {
          if (
            previous &&
            post.s - previous.s < 90 &&
            previous.side === post.side &&
            Math.abs(previous.y - post.y) < 6 &&
            !junctions.some(j => j.s > previous!.s && j.s < post.s) &&
            clearsCrest(world, previous, post)
          )
            previous.next = post
          previous = post
        }
      } else previous = undefined
      const at = s + 20
      if (at >= t.length - 8) continue
      const roll = hash(i + 1301 * t.index + 3254)
      if (livedIn && i % 7 === 1) add('shelter', at, i % 2 ? -1 : 1)
      else if ((r.region.coast > 0.4 && i % 4 === 2) || (!livedIn && r.region.canyon > 0.58 && i % 9 === 4)) {
        if (!add('lookout', at, -1)) add('lookout', at, 1)
      } else if (Math.abs(r.curve) > 0.005 || r.region.coast > 0.64) {
        add('rail', at, outside)
      } else if (i % 5 === 0) add('limit', at, i % 2 ? 1 : -1)
      else if (roll < 0.11) add('works', at, side)
      else if (roll < 0.35 && !livedIn) add('lookout', at, outside)
      else if (roll < 0.57 && !livedIn) add('rail', at, outside)
    }
    // Keep sight distances readable on long, unsheltered straights.
    for (let s = 48; s < t.length - 24; s += 48) {
      if (result.some(f => f.track === t.index && Math.abs(f.s - s) < 47)) continue
      const r = world.frame(s, t),
        outside = r.curve > 0 ? -1 : 1
      if (!add(Math.abs(r.curve) > 0.004 ? 'chevron' : 'guide', s + 4, outside)) add('guide', s - 5, -outside)
    }
  }
  return result
}

// The endless routes share the same objects. Keep one address per 32 m
// section so the renderer and collision query agree across origin shifts.
const recent = new Map<string, Fixture | null>()
export function roadsideAt(start: number, route: Route) {
  const key = route + start
  if (recent.has(key)) return recent.get(key)
  const i = start / SEG,
    seed = 8399 + i * 97
  const s = start + 15,
    r = road(s, route)
  const side = r.region.coast > 0.45 ? 1 : hash(seed) > 0.5 ? 1 : -1
  const roll = hash(seed + 1)
  const bend = Math.abs(r.curve) > 0.005 && r.curve * side < 0
  const kind: FixtureKind =
    i % 6 === 0
      ? 'lamp'
      : roll < 0.22
        ? 'limit'
        : roll < 0.32
          ? 'works'
          : roll < 0.45
            ? 'shelter'
            : roll < 0.66
              ? bend
                ? 'chevron'
                : 'guide'
              : 'lamp'
  let obj: Fixture | null = null
  if (
    !frontage(s, side, route) &&
    Math.abs(s - signStation(s)) > 7 &&
    Math.abs(s - crossing(s).s + WARNING_DISTANCE) > 8 &&
    !((kind === 'works' || kind === 'shelter') && guardrail(s, side, route)) &&
    !(r.region.coast > 0.48 && (kind === 'shelter' || kind === 'works')) &&
    (roll < 0.78 || i % 6 === 0)
  ) {
    const f = fixture(r, side, kind, seed)
    if (kind === 'limit') f.limit = Math.abs(r.curve) > 0.006 || r.region.forest > 0.6 ? 50 : 80
    const d = side * f.d
    f.y = garden(r, d, ground(s, d, route)).p.y
    obj = f
  }
  if (recent.size > 80) recent.clear()
  recent.set(key, obj)
  return obj
}
