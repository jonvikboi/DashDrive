import {
  type Frame,
  type Route,
  SEG,
  currentBiome,
  guardrail as rail,
  hash,
  landPoint,
  mix,
  point,
  road,
  smooth,
  terrain,
} from './route'
import { crossing, WARNING_DISTANCE } from './pavement'
import { roadsideSign } from './signs'

// A block owns a single possible address per side, including any pieces
// of the garden in neighbouring road sections. No generation order state.
export const BLOCK = 112
export type Plot = {
  frame: Frame
  seed: number
  side: number
  y: number
  width: number
  drive: number
  driveS: number
  driveWidth: number
  coastal: boolean
  pool: boolean
  front: number
}

function plan(block: number, side: number, route: Route): Plot | null {
  const address = Math.imul(block, 359773) ^ (side === 1 ? 17913 : 86777)
  const s = block * BLOCK + (block === 0 ? 56 + 8 * side : 44 + Math.floor(25 * hash(address)))
  const r = road(s, route)
  const biome = currentBiome(r.region)
  const coastal = biome === 'coast'
  const seed = address ^ (coastal ? 581 : biome === 'canyon' ? 17003 : 0)
  // Don't put a garden on the transitional cliffs as the ocean opens.
  if (side < 0 && r.region.coast > 0.015) return null
  if (Math.abs(r.grade) > 0.153 || Math.abs(r.curve) > 0.021) return null
  // Small clusters of homes alternate with long stretches of open scenery.
  const density = (coastal ? 0.65 : 0.55) + 0.37 * terrain(block / 2.8, 77181)
  if (block !== 0 && hash(seed + 2) > density) return null
  const width = 11.1 + hash(seed + 3) * 1.75
  const garage = (coastal ? 5.38 : 4.55) + hash(seed + 4) * 0.88
  let drive = (block === 0 ? side : hash(seed + 9) < 0.5 ? -1 : 1) * garage
  // Reserve space for fixed odd signs and speed hump warnings.
  const sign = roadsideSign(s, route)
  const warning = crossing(s).s - WARNING_DISTANCE
  const scale = r.len * (1 - side * 4.3 * r.curve)
  const blocked = (x: number) => {
    const mouth = s + x / scale
    return (
      (side === sign.side && Math.abs(sign.s - mouth) < 5.2) || (side < 0 && Math.abs(warning - mouth) < 5.2)
    )
  }
  if (blocked(drive)) drive *= -1
  if (blocked(drive)) return null
  const driveS = s + drive / scale
  const curb = point(road(driveS, route), side * 4.3)
  const front = (coastal ? 15.85 : 13.9) + 1.65 * hash(seed + 71)
  return {
    frame: r,
    seed,
    side,
    width,
    drive,
    driveS,
    front,
    coastal,
    y: curb.y + (coastal ? -0.075 : 0.115),
    driveWidth: coastal ? 3.96 : 3.25 + hash(seed + 8) * 1.12,
    pool: coastal && (block === 0 || hash(seed + 15) < 0.46),
  }
}

// Bounded cache shared by the collision, fixture and landscape queries.
// Each worker maintains its own copy, derived from the same integer keys.
const plans = new Map<number, Plot | null>()
export function plotAt(s: number, side: number, route: Route) {
  if (!side) return null
  const block = Math.floor(s / BLOCK)
  const key =
    block * 8 +
    (side > 0 ? 1 : 0) +
    (route === 'trip' ? 0 : route === 'forest' ? 2 : route === 'coast' ? 4 : 6)
  let plot = plans.get(key)
  if (plot === undefined) {
    plot = plan(block, side, route)
    if (plans.size >= 96) plans.delete(plans.keys().next().value!)
    plans.set(key, plot)
  }
  return plot
}

export function lotsInSection(start: number, route: Route) {
  const result: Plot[] = []
  for (const side of [-1, 1]) {
    for (let s = Math.floor(start / BLOCK) * BLOCK; s < start + SEG; s += BLOCK) {
      const lot = plotAt(s, side, route)
      if (lot && lot.frame.s >= start && lot.frame.s < start + SEG) result.push(lot)
    }
  }
  return result
}

export function frontage(s: number, side: number, route: Route) {
  const plot = plotAt(s, side, route)
  return !!plot && Math.abs(s - plot.frame.s) < plot.width + 4
}

export function guardrail(s: number, side: number, route: Route) {
  return rail(s, side, route) && !frontage(s, side, route)
}

export function garden(r: Frame, d: number, height: number) {
  const side = Math.sign(d)
  const lot = plotAt(r.s, side, r.route)
  // Keep both terrain resolutions on the same grade across the wider
  // open shoulder. A protected cliff can still drop away just past a rail.
  const distance = Math.abs(d)
  if (distance < 14 && distance > 4.31 && !guardrail(r.s, side, r.route)) {
    const flat = -0.071 - 0.12 * smooth(4.32, 7.4, distance)
    height = mix(flat, height, smooth(7.85, 13.6, distance))
  }
  const p = landPoint(r, d, height)
  if (!lot || Math.abs(d) > 46 || Math.abs(d) < 4.31) return { p, lawn: 0, clear: false }
  const f = lot.frame
  // Measure in the tangent plane of the building. A curve or change of
  // grade shouldn't bend a house or send trees through the side walls.
  const localX = (p.x - f.x) * f.sin - (p.z + f.s) * f.cos
  const along = Math.abs(localX)
  const depth = side * ((p.x - f.x) * f.cos + (p.z + f.s) * f.sin)
  const end = Math.abs(r.s - f.s)
  const cut =
    (1 - smooth(lot.width + 4, lot.width + 13, along)) *
    (1 - smooth(29, 45, depth)) *
    (1 - smooth(34, 43, end))
  const verge = smooth(4.32, 7.88, Math.abs(d))
  const curb = r.y + d * r.bank - 0.084
  let bench = mix(curb, lot.y - 0.022, verge)
  // Keep the banked shoulder below the straight paved apron, including
  // its two corners on a steep grade.
  if (Math.abs(localX - lot.drive) < lot.driveWidth * 0.5 + 1.13 && depth < 8.9) {
    const apron = mix(curb, lot.y - 0.034, (depth - 4.25) / 4.65)
    bench = Math.min(bench, apron)
  }
  p.y = mix(p.y, bench, cut * smooth(4.31, 4.99, Math.abs(d)))
  const lawn =
    (1 - smooth(lot.width - 0.4, lot.width + 1.6, along)) *
    (1 - smooth(23.5, 27, depth)) *
    smooth(4.55, 6, Math.abs(d))
  return {
    p,
    lawn,
    clear: along < lot.width + 1.9 && depth < 28,
    yard: [localX * Math.sign(lot.drive), depth, lot.width, Math.abs(lot.drive)],
  }
}
