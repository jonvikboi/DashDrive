import { fleet, SEDAN } from './fleet'
import { island } from './island'
import { TRACK, WHEELBASE } from './pavement'
import { clamp, type Frame } from './route'

export const GRAVITY = 9.81
const mass = fleet[SEDAN].mass
const halfLength = WHEELBASE / 2,
  halfTrack = TRACK / 2
const pitchInertia = mass * 1.64,
  rollInertia = mass * 0.49
const cg = 0.52
const stiffness = 40500 // N/m per corner, ~1.62 Hz ride frequency
const damping = 4750 // N s/m
const restLoad = (mass * GRAVITY) / 4
const droop = restLoad / stiffness
const axle = [halfLength, halfLength, -halfLength, -halfLength]
const side = [-halfTrack, halfTrack, -halfTrack, halfTrack]

// The planar drivetrain advances x/z and yaw. Four unilateral wheel springs
// integrate the other three degrees of freedom at the same fixed timestep.
// Height is the world-space chassis datum at static ride height, not camera Y.
export class Chassis {
  private height = 0
  private x = 0
  private z = 0
  private previous = new Float64Array(4)
  private pads = new Float64Array(4)
  private pitchSlope = 0
  private rollSlope = 0
  private pitchRate = 0
  private rollRate = 0
  ready = false
  offset = 0
  velocity = 0
  load = 1
  airborne = false
  get pitch() {
    return Math.atan(this.pitchSlope)
  }
  get roll() {
    return Math.atan(this.rollSlope)
  }
  get pitchSpeed() {
    return this.pitchRate / (1 + this.pitchSlope * this.pitchSlope)
  }
  get rollSpeed() {
    return this.rollRate / (1 + this.rollSlope * this.rollSlope)
  }
  get traction() {
    return this.airborne ? 0 : clamp(this.load / 0.8)
  }
  reset() {
    this.ready = this.airborne = false
    this.height = this.velocity = this.offset = 0
    this.pitchSlope = this.rollSlope = this.pitchRate = this.rollRate = 0
    this.load = 1
  }

  private sample(p: { x: number; y: number; z: number }, r: Frame, heading: number) {
    if (r.route === 'island') {
      const w = island(),
        yaw = r.yaw + heading
      const sin = Math.sin(yaw),
        cos = Math.cos(yaw)
      for (let i = 0; i < 4; i++)
        this.pads[i] = w.height({
          x: p.x + sin * axle[i] + cos * side[i],
          z: p.z - cos * axle[i] + sin * side[i],
        })
    } else {
      // Endless routes already supply the tangent plane and bank at the car.
      const sin = Math.sin(heading),
        cos = Math.cos(heading)
      for (let i = 0; i < 4; i++)
        this.pads[i] =
          p.y + (r.grade * cos + r.bank * sin) * axle[i] + (r.bank * cos - r.grade * sin) * side[i]
    }
  }
  // Returns closing speed on touchdown, for impact sound and suspension kick.
  step(
    dt: number,
    p: { x: number; y: number; z: number },
    r: Frame,
    heading: number,
    speed: number,
    accel: number,
    sideG: number,
  ) {
    // Discard the previous wheel samples after a discontinuous relocation.
    if ((p.x - this.x) ** 2 + (p.z - this.z) ** 2 > (Math.abs(speed) * dt + 2) ** 2) this.reset()
    this.x = p.x
    this.z = p.z
    this.sample(p, r, heading)
    const h = this.pads
    // A sleeping car stays exactly at its parked pose during map flights.
    if (
      !this.ready ||
      (!speed && !this.airborne && !this.offset && !this.velocity && !this.pitchRate && !this.rollRate)
    ) {
      this.ready = true
      this.height = p.y
      this.pitchSlope = (h[0] + h[1] - h[2] - h[3]) / (2 * WHEELBASE)
      this.rollSlope = (h[1] + h[3] - h[0] - h[2]) / (2 * TRACK)
      this.velocity = speed * this.pitchSlope
      this.previous.set(h)
      return 0
    }
    let support = 0,
      pitchTorque = 0,
      rollTorque = 0,
      closing = 0,
      groundSpeed = 0,
      extended = 0
    for (let i = 0; i < 4; i++) {
      // Evaluate spring and damper at the start of the step. Negative
      // compression is rebound travel. A wheel can push but never pull.
      const compression =
        this.previous[i] - this.height - axle[i] * this.pitchSlope - side[i] * this.rollSlope
      const wheelSpeed = (h[i] - this.previous[i]) / dt
      groundSpeed += wheelSpeed * 0.25
      const rate = wheelSpeed - this.velocity - axle[i] * this.pitchRate - side[i] * this.rollRate
      this.previous[i] = h[i]
      if (compression <= -droop) {
        extended++
        continue
      }
      const stop = Math.max(0, compression - 0.085)
      const normal = Math.max(0, restLoad + stiffness * compression + damping * rate + 1600000 * stop * stop)
      if (normal <= 0) continue
      support += normal
      pitchTorque += normal * axle[i]
      rollTorque += normal * side[i]
      closing = Math.max(closing, rate)
    }
    const wasFlying = this.airborne
    this.load = support / (mass * GRAVITY)
    // A lightly loaded wheel on a ripple still travels with the road.
    // Require full extension at all four corners before free flight.
    this.airborne = !support && (wasFlying || extended === 4)
    const transfer = mass * cg * this.traction
    pitchTorque += transfer * accel
    rollTorque += transfer * GRAVITY * sideG
    if (this.airborne) {
      // Angular momentum persists over a crest. Aerodynamic damping is
      // intentionally light and never looks at the ground while in flight.
      this.pitchRate *= Math.exp(-1.4 * dt)
      this.rollRate *= Math.exp(-1.8 * dt)
    }
    this.pitchRate = clamp(this.pitchRate + (pitchTorque * dt) / pitchInertia, -2.4, 2.4)
    this.rollRate = clamp(this.rollRate + (rollTorque * dt) / rollInertia, -2.6, 2.6)
    this.pitchSlope = clamp(this.pitchSlope + this.pitchRate * dt, -1, 1)
    this.rollSlope = clamp(this.rollSlope + this.rollRate * dt, -0.88, 0.88)
    const dv = (support / mass - GRAVITY) * dt
    this.height += (this.velocity + dv * 0.5) * dt
    this.velocity += dv
    // End of compression travel. Dissipate the remaining normal velocity
    // on a hard landing, without teleporting to ground on the downhill side.
    if (this.height < p.y - 0.145) {
      this.height = p.y - 0.145
      this.velocity = Math.max(this.velocity, groundSpeed)
    }
    this.offset = this.height - p.y
    return wasFlying && support > 0 ? closing : 0
  }
}
