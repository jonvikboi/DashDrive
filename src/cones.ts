import { GRAVITY } from './chassis'
import { GROUND_INSET, island, roadHalfWidth, roadInset } from './island'
import { garden } from './plots'
import { clamp, ground, road, SEG, type Route } from './route'
import { roadsideAt, type Fixture } from './roadside'
import type { Simulation } from './sim'

const centre = 0.21 // centre of mass above the heavy rubber foot
const restingAngle = Math.PI / 2 + Math.atan2(0.23 - 0.034, 0.685)
export const CONE_CAPACITY = 96

// Follow the shoulder surface even when the cone crosses the painted line.
function floor(route: Route, x: number, z: number) {
  if (route === 'island') {
    const world = island()
    const p = { x, z }
    const hit = world.nearest(p)
    const inset = hit.distance <= roadHalfWidth(hit.track) ? roadInset(hit.track) : GROUND_INSET
    return world.height(p) - inset
  }
  const guess = road(-z, route)
  const frame = road(-z + ((x - guess.x) * guess.sin) / guess.len, route)
  const d = (x - frame.x) * frame.cos + (z - frame.z) * frame.sin
  return Math.abs(d) < 4.31 ? frame.y + frame.bank * d : garden(frame, d, ground(frame.s, d, route)).p.y
}

class Cone {
  x: number
  z: number
  y: number
  yaw = 0
  tilt = 0
  private vx = 0
  private vy = 0
  private vz = 0
  private spin = 0
  private time = 0
  moving = false
  constructor(
    readonly site: Fixture,
    u: number,
    route: Route,
  ) {
    const across = site.side * (Math.abs(u) > 3 ? -0.47 : -0.18)
    this.x = site.x + u * site.sin + across * site.cos
    this.z = site.z - u * site.cos + across * site.sin
    this.y = floor(route, this.x, this.z) + 0.008
    this.yaw = Math.atan2(-site.sin, site.cos)
  }
  launch(speed: number, bearing: number, offset: number) {
    this.yaw = Math.PI - bearing - (offset || 0.1) * 0.6
    const kick = clamp(speed * 0.63, 1.6, 13)
    this.vx = kick * Math.sin(this.yaw)
    this.vz = kick * Math.cos(this.yaw)
    this.vy = clamp(0.58 + speed * 0.094, 0.65, 4.5)
    this.spin = clamp(4 + speed * 0.23, 4, 16)
    this.time = 0
    this.moving = true
  }
  step(dt: number, route: Route) {
    this.time += dt
    this.x += this.vx * dt
    this.z += this.vz * dt
    // Integrate the mass centre, then recover the origin at the foot.
    const com = this.y + centre * Math.cos(this.tilt) + (this.vy - GRAVITY * dt * 0.5) * dt
    this.vy -= GRAVITY * dt
    this.tilt += this.spin * dt
    const flat = Math.abs(this.spin) < 0.8
    if (flat) {
      const delta = restingAngle - this.tilt
      this.tilt += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-12 * dt))
    }
    const sin = Math.abs(Math.sin(this.tilt)),
      cos = Math.cos(this.tilt)
    this.y = com - centre * cos
    const surface = floor(route, this.x, this.z)
    const bottom = surface + Math.max(0.23 * sin - Math.min(0, 0.076 * cos), 0.034 * sin - 0.685 * cos)
    if (this.y <= bottom) {
      this.y = bottom
      this.vy = this.vy < -0.9 ? -this.vy * 0.29 : 0
      const friction = this.vy ? 0.64 : Math.exp(-6.2 * dt)
      this.vx *= friction
      this.vz *= friction
      this.spin *= this.vy ? 0.54 : Math.exp(-13 * dt)
    }
    if ((flat && this.time > 1.3 && Math.hypot(this.vx, this.vy, this.vz) < 0.08) || this.time > 4) {
      this.tilt = restingAngle
      this.y = surface + 0.23 * Math.sin(restingAngle) - 0.076 * Math.cos(restingAngle)
      this.moving = false
    }
  }
}

export class Cones {
  items: Cone[] = []
  private route?: Route
  private section = NaN
  private populate(f: Fixture, route: Route) {
    for (const u of [-4.5, -2.64, 2.64, 4.5]) this.items.push(new Cone(f, u, route))
  }
  sync(route: Route, s: number) {
    if (route !== this.route) {
      this.items.length = 0
      this.section = NaN
      this.route = route
      if (route === 'island')
        for (const f of island().fixtures) if (f.kind === 'works') this.populate(f, route)
    }
    if (route === 'island') return
    const section = Math.floor(s / SEG)
    if (section === this.section) return
    this.section = section
    this.items = this.items.filter(c => Math.abs(Math.floor(c.site.s / SEG) - section) <= 8)
    for (let i = section - 8; i <= section + 8; i++) {
      const f = roadsideAt(i * SEG, route)
      if (f?.kind === 'works' && !this.items.some(c => c.site.s === f.s)) this.populate(f, route)
    }
  }
  step(dt: number, s: Simulation) {
    this.sync(s.route, s.s)
    if (!this.items.length) return
    const p = s.pos,
      speed = Math.abs(s.speed),
      yaw = s.bearing
    const cos = Math.cos(yaw),
      sin = Math.sin(yaw)
    for (const c of this.items) {
      if (c.moving) {
        c.step(dt, s.route)
        continue
      }
      const x = c.x - p.x,
        z = c.z - p.z
      if (speed < 0.45 || Math.abs(x) > 3 || Math.abs(z) > 3) continue
      const along = x * sin - z * cos,
        across = x * cos + z * sin
      if (Math.abs(along) > 2.38 || Math.abs(across) > 1.12 || along * s.speed < 0) continue
      if (p.y > c.y + (c.tilt ? 0.32 : 0.64)) continue
      c.launch(speed, yaw - s.slip + (s.speed < 0 ? Math.PI : 0), across)
      // A flexible cone makes a hollow knock, without triggering the
      // crash brake or taking control from the driver.
      const force = clamp(0.16 + speed * 0.019)
      s.speed *= 0.9985
      s.shake = Math.max(s.shake, 0.078 * force)
      s.suspension.cone(s.time, Math.sign(across), force)
    }
  }
}
