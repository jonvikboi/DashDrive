import { clamp, hash, mix, smooth, type Frame } from './route'

// All dimensions in metres. Stud centres and bump crests are shared by
// streamed meshes, the tyre sweeps and the traffic speed planner.
export const STUD = { step: 12, inner: 0.23, outer: 3.93, width: 0.154, length: 0.126, height: 0.029 }
export const TRACK = 1.59
export const WHEELBASE = 2.68
export const RAMP_EDGE = 3.64
export const WARNING_DISTANCE = 60

const hump = { kind: 'hump', half: 1.94, height: 0.102, speed: 11 } as const
const bump = { kind: 'bump', half: 0.39, height: 0.066, speed: 7.8 } as const
const spacing = 768
// One placement per sector, half-way between stud rows. Leave room at
// sector boundaries for traffic to see the crossing and slow down.
export function crossing(s: number) {
  const sector = Math.floor((s + 120) / spacing)
  const offset = sector === 0 ? 186 : 114 + 12 * Math.floor(hash(sector + 8241) * 29)
  return { s: sector * spacing + offset, profile: sector % 2 ? bump : hump }
}
type Crossing = ReturnType<typeof crossing>
export function rampHeight(site: Crossing, s: number, d: number) {
  const { height, half } = site.profile
  const t = Math.abs(s - site.s) / half
  if (t >= 1) return 0
  const shoulder = 1 - smooth(RAMP_EDGE - 0.22, RAMP_EDGE, Math.abs(d))
  return height * shoulder * (0.5 + 0.5 * Math.cos(Math.PI * t))
}
export function rampSpeed(s: number, direction: number, braking: number, length: number) {
  const site = crossing(s + direction * 100)
  const distance = (site.s - s) * direction
  if (distance < -site.profile.half - length / 2 || distance > 170) return Infinity
  return Math.sqrt(site.profile.speed ** 2 + 2 * braking * Math.max(0, distance - length / 2 - 6))
}

export type RoadHit = {
  kind: 'stud' | 'bump' | 'hump' | 'cone'
  time: number
  side: number
  axle: number
  force: number
}
const tyreHalf = 0.114
const wheels = [-1, 1] as const
const across = (a: number, b: number, at: number) => (a < at ? b >= at : a > at && b <= at)

// The springs see a continuous road profile at parking speed. A separate
// swept contact catches features narrower than a physics step at 290 km/h.
export class Suspension {
  lift = 0
  pitch = 0
  roll = 0
  velocity = 0
  private pitchRate = 0
  private rollRate = 0
  hits: RoadHit[] = []
  reset(clearHits = true) {
    this.lift = this.pitch = this.roll = this.velocity = this.pitchRate = this.rollRate = 0
    if (clearHits) this.hits.length = 0
  }
  cone(time: number, side: number, force: number) {
    if (this.hits.length >= 24) this.hits.shift()
    this.hits.push({ kind: 'cone', time, side, axle: 1, force })
  }
  touchdown(time: number, force: number) {
    if (this.hits.length >= 24) this.hits.shift()
    this.hits.push({ kind: 'hump', time, side: 0, axle: -1, force: force * 1.5 })
  }
  private strike(kind: RoadHit['kind'], time: number, side: number, axle: number, force: number) {
    const impulse = force * (kind === 'stud' ? 0.056 : kind === 'bump' ? 0.43 : 0.32)
    this.velocity += impulse
    this.pitchRate += impulse * axle * 0.75
    this.rollRate += impulse * side * 0.82
    // Keep the queue bounded even in a muted or suspended browser tab.
    if (this.hits.length >= 24) this.hits.shift()
    this.hits.push({ kind, time, side, axle, force })
  }
  step(
    dt: number,
    time: number,
    speed: number,
    from: Frame,
    d0: number,
    a0: number,
    to: Frame,
    d1: number,
    a1: number,
  ) {
    const c0 = Math.cos(a0),
      n0 = Math.sin(a0),
      c1 = Math.cos(a1),
      n1 = Math.sin(a1)
    const site = crossing(to.s)
    const intensity = Math.sqrt(clamp(speed / 31))
    let heave = 0,
      pitch = 0,
      roll = 0
    for (const axle of wheels) {
      const x = (axle * WHEELBASE) / 2
      for (const side of wheels) {
        const y = (side * TRACK) / 2
        const beforeD = d0 + y * c0 + x * n0
        const afterD = d1 + y * c1 + x * n1
        const before = from.s + (x * c0 - y * n0) / (from.len * (1 - from.curve * beforeD))
        const after = to.s + (x * c1 - y * n1) / (to.len * (1 - to.curve * afterD))
        const at = Math.round(after / STUD.step) * STUD.step
        const line = Math.abs(afterD) < 2 ? STUD.inner : STUD.outer
        const reach = STUD.width / 2 + tyreHalf
        const along = Math.abs(after - at)
        let h = rampHeight(site, after, afterD)
        if (along < 0.18) {
          const touch = 1 - smooth(reach - 0.08, reach, Math.abs(Math.abs(afterD) - line))
          h += STUD.height * touch * (1 - smooth(0.018, 0.18, along))
        }
        heave += h * 0.25
        pitch += (h * axle) / (2 * WHEELBASE)
        roll += (h * side) / (2 * TRACK)
        if (speed < 0.28) continue
        if (across(before, after, at)) {
          const t = (at - before) / (after - before)
          const miss = Math.abs(Math.abs(mix(beforeD, afterD, t)) - line)
          if (miss < reach)
            this.strike(
              'stud',
              time - (1 - t) * dt,
              side,
              axle,
              intensity * (1 - smooth(reach - 0.07, reach, miss)),
            )
        }
        if (across(before, after, site.s)) {
          const t = (site.s - before) / (after - before)
          const contact = 1 - smooth(RAMP_EDGE - 0.22, RAMP_EDGE, Math.abs(mix(beforeD, afterD, t)))
          if (contact > 0)
            this.strike(site.profile.kind, time - (1 - t) * dt, side, axle, intensity * contact)
        }
      }
    }
    // Damped chassis modes. Use softer pitch than the wheel profile so a
    // short rubber strip never whips the camera through the horizon.
    this.velocity += dt * (282 * (heave - this.lift) - 17 * this.velocity)
    this.pitchRate += dt * (365 * (pitch - this.pitch) - 22 * this.pitchRate)
    this.rollRate += dt * (413 * (roll - this.roll) - 23 * this.rollRate)
    this.lift = clamp(this.lift + dt * this.velocity, -0.036, 0.145)
    this.pitch = clamp(this.pitch + dt * this.pitchRate, -0.04, 0.04)
    this.roll = clamp(this.roll + dt * this.rollRate, -0.035, 0.035)
  }
}
