import type { Arrival } from './oncoming'
import { fleet, separation } from './fleet'
import { clamp, road, type Route } from './route'

// Forward along the road is positive, even when an oncoming car gets
// pushed backwards. Normal traffic and wheel speed use magnitudes.
export const travelSpeed = (car: Arrival, opposing: boolean) =>
  car.impactVelocity ?? (opposing ? -car.speed : car.speed)

// Tyre scrub and damaged running gear. Drag falls as the vehicle slows,
// then rolling friction brings it to rest without an exponential tail.
export const impactDrag = (speed: number, wet: number) => (4.3 + 0.29 * Math.abs(speed)) * (1 - 0.21 * wet)

export function strike(car: Arrival, player: number, opposing: boolean, ahead: number, end: boolean) {
  const other = travelSpeed(car, opposing)
  car.crashAge ??= 0
  car.flash = car.horn = 0
  car.warning = undefined

  let residual = player * 0.79
  let roll = other * 0.8
  if (end) {
    // Inelastic bumper impact with a small rebound. A heavy vehicle
    // absorbs less of the player's velocity than a light coupe.
    const ratio = fleet[car.shape].mass / fleet[0].mass
    const closing = Math.max(0, (player - other) * ahead)
    const common = (player + ratio * other) / (1 + ratio)
    const rebound = Math.min(6.8, closing * 0.122)
    residual = common - (ahead * rebound * ratio) / (1 + ratio)
    roll = common + (ahead * rebound) / (1 + ratio)
    // Near equal opposing momenta the springs unload in opposite
    // directions. Avoid pinning one car to the exact impact point.
    if (opposing && closing > 5) {
      const release = Math.min(2.1, 0.061 * closing)
      if (Math.abs(residual) < release) residual = -ahead * release
      if (Math.abs(roll) < release) roll = ahead * release
    }
  }
  car.impactVelocity = clamp(roll, -15, 82)
  car.speed = Math.abs(car.impactVelocity)
  return clamp(residual, -15, 82)
}

// Divide the available stopping distance in proportion to closing speeds
// when a vehicle has been pushed back towards the next driver.
export function emergencyBrake(speed: number, approaching: number, room: number) {
  return Math.min(27, (speed * (speed + Math.max(0, approaching))) / (2 * Math.max(0.2, room - 1.5)))
}

export function coastWreck(
  car: Arrival,
  dt: number,
  route: Route,
  wet: number,
  opposing: boolean,
  neighbor?: Arrival,
) {
  car.crashAge = (car.crashAge ?? 0) + dt
  const v = car.impactVelocity ?? 0
  if (!v) return
  const r = road(car.s, route)
  const scale = r.len * (1 - car.lateral * r.curve)
  let braking = impactDrag(v, wet)
  let room = Infinity
  if (neighbor) {
    room = (neighbor.s - car.s) * Math.sign(v) * scale - separation(car.shape, neighbor.shape)
    const approach = -Math.sign(v) * travelSpeed(neighbor, opposing)
    braking = Math.max(braking, emergencyBrake(Math.abs(v), approach, room))
  }
  car.speed = Math.max(0, Math.min(Math.abs(v) - dt * braking, (room - 0.12) / dt))
  car.impactVelocity = Math.sign(v) * car.speed
  car.s += (car.impactVelocity * dt) / scale
}
