import { BAY_END, bayOffset, clamp, hash, road, smooth, type Route } from './route'

// wavelength (m), amplitude (m), direction off the shore normal, phase.
// Short, crossing wind waves travel more slowly than the long Pacific swell.
export const spectrum = [
  [44, 0.58, 0.23, 0.52],
  [26, 0.375, -0.46, 2.3],
  [17, 0.23, 0.62, 3.7],
  [11.4, 0.17, -0.12, 4.7],
  [7.5, 0.11, -0.91, 1.12],
  [5.3, 0.081, 0.38, 2.45],
  [3.6, 0.052, 1.08, 5.03],
].map(([length, amp, angle, phase]) => {
  const k = (2 * Math.PI) / length
  return { kx: k * Math.cos(angle), kz: k * Math.sin(angle), omega: Math.sqrt(9.81 * k), amp, phase }
})

// Deep water limit of ocean.vert. Sample at separated points on the hull
// so long vessels bridge the short wind waves. Absolute road distance
// supplies the same phase on either side of a floating-origin change.
export function swell(x: number, s: number, time: number, rain: number, range: number) {
  let y = 0
  for (const w of spectrum) {
    const weight = 1 - smooth(98, 344, range * Math.hypot(w.kx, w.kz))
    y += w.amp * weight * Math.sin(w.kx * x - w.kz * s + w.phase - time * w.omega)
  }
  return y * 0.88 * (1 + 0.36 * rain)
}

// Keep the rocks and offshore islands out of the sailing lanes.
export const INSHORE = 55
export const OUTER = 74
export const SHIPPING = 211
export const tracks = [
  { offset: 103, spacing: 533, speed: 16.8, lane: INSHORE },
  { offset: 428, spacing: 623, speed: -14.6, lane: OUTER },
  { offset: 266, spacing: 1054, speed: -7.6, lane: SHIPPING },
]

export type VesselKind = 'runabout' | 'sport' | 'freighter' | 'ferry'
export const dimensions: Record<VesselKind, [number, number]> = {
  runabout: [10.9, 3.25],
  sport: [13.2, 3.8],
  freighter: [82, 14.7],
  ferry: [69, 15.1],
}

export function course(s: number, lane: number, route: Route) {
  if (lane === SHIPPING) {
    const phase = s * 0.0063
    return { x: -SHIPPING + 6 * Math.sin(phase), slope: 6 * 0.0063 * Math.cos(phase), curve: 0 }
  }
  const r = road(s, route)
  return { x: r.x - lane, slope: r.sin / r.cos, curve: r.curve }
}

// The trip leaves solid land around either end of a bay. Fade the
// vessels and wakes together before the water descends below the hills.
export function seaVisibility(route: Route, s: number) {
  if (route === 'coast') return 1
  if (route !== 'trip') return 0
  return 1 - smooth(BAY_END - 291, BAY_END - 142, Math.abs(bayOffset(s)))
}

export function floatHull(
  kind: VesselKind,
  x: number,
  s: number,
  dx: number,
  dz: number,
  curve: number,
  time: number,
  rain: number,
  range: number,
) {
  const [length, beam] = dimensions[kind]
  const small = length < 20
  const sample = (along: number, across: number) =>
    swell(x + dx * along + dz * across, s - dz * along + dx * across, time, rain, range)
  const half = length * 0.365
  const bow = sample(half, 0),
    stern = sample(-half, 0)
  const left = sample(0, -beam * 0.38),
    right = sample(0, beam * 0.38)
  const center = sample(0, 0)
  const y = (bow + stern) * 0.21 + (left + right) * 0.16 + center * 0.26
  const pitch = Math.atan2(bow - stern, half * 2) * (small ? 0.84 : 0.46)
  const roll = Math.atan2(right - left, beam * 0.76) * (small ? 0.65 : 0.34)
  return {
    y: y * (small ? 1 : 0.65),
    pitch: pitch + (small ? 0.041 : 0),
    roll: roll + (small ? clamp(curve * 6, -0.09, 0.09) : 0),
  }
}

// The island has four exposed coasts. Keep the shipping lanes outside
// the headlands, with inshore launches and deeper water for cargo ships.
export function islandShipping(p: { x: number; z: number }, time: number, rain: number, horizon: number) {
  const vessels = []
  for (const [horizontal, edge] of [
    [true, -755],
    [true, 790],
    [false, -953],
    [false, 967],
  ] as const) {
    for (const { lane, spacing, speed, offset } of tracks) {
      const cross = edge + Math.sign(edge) * (lane - INSHORE)
      const along = horizontal ? p.x : p.z
      const phase = offset + speed * time
      const first = Math.round((along - phase) / spacing)
      for (let i = first - 1; i <= first + 1; i++) {
        const at = i * spacing + phase
        const x = horizontal ? at : cross,
          z = horizontal ? cross : at
        const range = Math.hypot(x - p.x, z - p.z)
        if (range >= horizon) continue
        const kind: VesselKind =
          lane === SHIPPING ? (i % 2 ? 'ferry' : 'freighter') : lane === INSHORE ? 'sport' : 'runabout'
        const dx = horizontal ? Math.sign(speed) : 0,
          dz = horizontal ? 0 : Math.sign(speed)
        const fade = 1 - smooth(horizon * 0.64, horizon * 0.96, range)
        const pose = floatHull(kind, x, -z, dx, dz, 0, time, rain, range)
        vessels.push({ x, s: -z, kind, dx, dz, fade, curve: 0, ...pose })
      }
    }
  }
  return vessels
}

export function shipping(s: number, route: Route, time: number, rain: number, horizon: number) {
  if (route !== 'trip' && route !== 'coast') return []
  const vessels = []
  const cameraX = road(s, route).x
  for (const { offset, spacing, speed, lane } of tracks) {
    const large = lane === SHIPPING
    const phase = offset + speed * time
    const first = Math.floor((s - phase) / spacing)
    for (let i = first - 1; i <= first + 2; i++) {
      const at = i * spacing + phase + (i === 0 ? 0 : (hash(i * 539 + lane) - 0.5) * spacing * 0.18)
      const delta = at - s
      if (delta < (large ? -432 : -145) || delta > (large ? 943 : 513)) continue
      const visible = seaVisibility(route, at)
      if (!visible) continue
      const { x, slope, curve } = course(at, lane, route)
      const range = Math.hypot(delta, x - cameraX)
      const far = Math.min(horizon * 0.95, large ? 890 : 433)
      const fade =
        visible *
        (1 - smooth(far * 0.73, far, range)) *
        (1 - smooth(large ? 293 : 96, large ? 425 : 142, -delta))
      if (fade <= 0) continue
      const kind: VesselKind = large
        ? i % 2
          ? 'ferry'
          : 'freighter'
        : (i + (speed < 0 ? 1 : 0)) % 2
          ? 'sport'
          : 'runabout'
      const dir = Math.sign(speed) / Math.hypot(1, slope)
      const dx = slope * dir,
        dz = -dir
      const pose = floatHull(kind, x, at, dx, dz, curve, time, rain, range)
      vessels.push({ x, s: at, kind, dx, dz, fade, curve, ...pose })
    }
  }
  return vessels
}
