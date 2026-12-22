import { biome, clamp, ground, landPoint, random, road, type Route } from './route'
import { INSHORE, OUTER, SHIPPING } from './navigation'
// Resolve the intersection of the actual cliff profile with sea level, taking
// account of the longitudinal shift from the shoulder on a bend.
export function shoreline(s: number, route: Route) {
  const r = road(s - 10 * road(s, route).sin, route)
  let a = 6,
    b = 38
  for (let j = 0; j < 6; j++) {
    const d = -(a + b) * 0.5
    if (landPoint(r, d, ground(r.s, d, route)).y > 0) a = -d
    else b = -d
  }
  return landPoint(r, -(a + b) * 0.5, 0).x
}
export function skerries(base: number, route: Route) {
  const rand = random(19283 ^ Math.imul(base / 64, 9757))
  const stones: { x: number; s: number; size: number; height: number; rot: number }[] = []
  const count = 2 + Math.floor(rand() * 3)
  for (let i = 0; i < count; i++) {
    const s = base + rand() * 64
    if (biome(s, route).coast < 0.65) continue
    const far = rand() < 0.24
    const x = shoreline(s, route) - (far ? 19 + rand() * 42 : rand() * 15)
    const w = (far ? 2.7 : 1.1) + rand() * 3.15
    const n = 5 + Math.floor(rand() * 8)
    for (let j = 0; j < n; j++) {
      const size = j === 0 ? w : w * (0.14 + 0.53 * rand())
      const extent = j === 0 ? 0 : w * 2.4
      const center = x + (rand() - 0.5) * extent * 1.27
      const at = s + (rand() - 0.5) * extent * 2.2
      stones.push({
        x: Math.max(center, road(at, route).x - INSHORE + 10 + size),
        s: at,
        size,
        height: size * (0.42 + rand() * 0.79),
        rot: 6.283 * rand(),
      })
    }
  }
  return stones
}

// The same coordinates drive the rock mesh and the shallow-water map.
// Bring a few larger stacks into view across the surf, then leave a bay
// of uninterrupted ocean around the next bend.
export function stacks(base: number, route: Route) {
  const rand = random(48361 + Math.imul(base / 512, 25253))
  const group: { x: number; s: number; size: number; height: number }[] = []
  for (let j = 0; j < 5; j++) {
    const s = base + 58 + j * 97 + rand() * 52
    if (biome(s, route).coast < 0.78 || (j > 0 && rand() > 0.42)) continue
    const h = j === 0 ? 6.8 : 3 + rand() * 9
    let coast = Infinity
    for (let v = s - 32; v <= s + 40; v += 8) coast = Math.min(coast, road(v, route).x)
    const offshore = Math.max(OUTER + 13 + h * 1.43, j === 0 ? 99 : 77 + rand() * 67)
    const x = Math.max(-SHIPPING + 29 + h * 1.62, coast - offshore)
    group.push({ s, x, size: h * 1.21, height: h })
    for (let k = 0; k < 3; k++) {
      const size = h * (0.19 + rand() * 0.46)
      group.push({
        x: x + (rand() - 0.44) * h * 3.3,
        s: s + (rand() - 0.48) * h * 4,
        size,
        height: size * (0.47 + rand() * 0.81),
      })
    }
  }
  return group
}

// A metre-scale, camera-local depth field. Its boundary and the rock
// positions are shared with the visible shoreline. Refresh only on rebase.
export function bathymetry(data: Uint8Array, origin: number, route: Route) {
  let a = shoreline(origin - 256, route)
  for (let z = 0; z < 1024; z += 4) {
    const b = shoreline(origin + z - 252, route)
    for (let r = 0; r < 4; r++) {
      const x0 = 320 + a + (b - a) * (0.125 + 0.25 * r)
      const row = (z + r) * 512
      const start = clamp(Math.floor(x0 - 64), 0, 512),
        end = clamp(Math.ceil(x0), 0, 512)
      data.fill(255, row, row + start)
      for (let x = start; x < end; x++) data[row + x] = clamp((x0 - x - 0.5) * 4, 0, 255)
      data.fill(0, row + end, row + 512)
    }
    a = b
  }
  const rocks = []
  for (let base = origin - 320; base < origin + 832; base += 64) rocks.push(...skerries(base, route))
  for (let base = Math.floor((origin - 360) / 512) * 512; base <= origin + 860; base += 512)
    rocks.push(...stacks(base, route))
  for (const stone of rocks) {
    const cx = 320 + stone.x - 0.5,
      cz = 256 + stone.s - origin - 0.5
    const radius = stone.size * 0.85
    const width = radius + 15
    for (let z = Math.max(0, Math.floor(cz - width)); z <= Math.min(1023, cz + width); z++) {
      for (let x = Math.max(0, Math.floor(cx - width)); x <= Math.min(511, cx + width); x++) {
        const d = Math.sqrt((x - cx) ** 2 + (z - cz) ** 2) - radius
        const i = z * 512 + x
        data[i] = Math.min(data[i], Math.max(0, 4.25 * d + 0.98 * Math.max(0, d) ** 2))
      }
    }
  }
}
