import type { Arrival } from './oncoming'
import { clamp, damp, LANE, road, type Route } from './route'

export type Driver = Arrival & {
  freeSpeed: number
  cornerGrip: number
  target: number
  brake: number
  braking: boolean
  lampHold: number
  nextPlan: number
  clean: boolean
  passed: boolean
}

// Even a busy road only needs a few cars between the camera and the mist.
// Cars are ordered from back to front, including during an overtake.
export const MAX_OUTBOUND = 4
const ENTRY = 244
export const CAR_LENGTH = 4.52
export const CAR_WIDTH = 1.86

// Match the leader within a time gap. Limit closing speed to what the
// available braking distance allows, even after a very fast approach.
export function followSpeed(gap: number, leader: number, braking: number) {
  const room = gap - CAR_LENGTH - 3.4 - leader * 1.07
  const closing = Math.min(room * 0.69, Math.sqrt(2 * braking * Math.max(0, room)))
  return Math.max(0, leader + closing)
}

// Work back from the apex to a comfortable braking point. Each motorist
// has a different touring speed and tolerance for lateral acceleration.
function cornerSpeed(car: Driver, rain: number, route: Route) {
  const pace = car.freeSpeed * (1 - 0.135 * rain)
  const grip = car.cornerGrip * (1 - 0.25 * rain)
  const braking = 3.15 - 0.55 * rain
  let limit = pace * pace
  const sight = 10 + car.speed ** 2 / (2 * braking)
  for (let d = 0; d < sight; d += 5) {
    const curve = road(car.s + d, route).curve
    const bend = Math.abs(curve / (1 - car.lateral * curve))
    const apex = grip / (0.00155 + bend)
    limit = Math.min(limit, apex + 2 * braking * Math.max(0, d - car.speed * 0.44))
  }
  return Math.sqrt(limit)
}

export class Outbound {
  cars: Driver[] = []
  overtakes = 0
  private frequency = 2
  private untilNext = 0
  constructor(private rng = Math.random) {
    this.reset('trip', 0, 0)
  }
  get density() {
    return this.frequency
  }
  set density(value: number) {
    if (this.frequency === value) return
    this.frequency = value
    this.untilNext = 0
    if (!value) this.cars.length = 0
  }
  reset(route: Route, speed: number, rain: number) {
    this.cars.length = 0
    this.untilNext = 0
    if (!this.frequency) return
    // A road change is the only time a new vehicle can start inside view.
    // Leave extra room when switching roads with the accelerator down.
    const distance = Math.min(ENTRY, 24 + 12 * this.rng() + Math.max(0, speed - 12) * 3.5)
    this.spawn(distance, rain, route)
    this.untilNext = Math.max(0, this.untilNext - (ENTRY - distance))
  }
  private spawn(s: number, rain: number, route: Route) {
    const lane = LANE - 0.18 + this.rng() * 0.31
    const freeSpeed = 19.8 + 6.8 * this.rng()
    const car: Driver = {
      s,
      lane,
      lateral: lane,
      freeSpeed,
      speed: freeSpeed,
      target: freeSpeed,
      cornerGrip: 2.85 + 0.8 * this.rng(),
      shape: Math.floor(this.rng() * 3),
      paint: Math.floor(this.rng() * 7),
      tint: this.rng(),
      brake: 0,
      braking: false,
      lampHold: 0,
      nextPlan: 0,
      clean: true,
      passed: false,
    }
    car.speed = car.target = cornerSpeed(car, rain, route)
    this.cars.push(car)
    this.untilNext = [0, 435, 175, 78][this.frequency] + [0, 360, 173, 76][this.frequency] * this.rng()
  }
  step(dt: number, s: number, lateral: number, speed: number, rain: number, route: Route) {
    if (!this.frequency) return
    const cars = this.cars
    const pace = 17 * (1 - 0.14 * rain)
    this.untilNext -= dt * Math.max(0, speed - pace)
    if (
      cars.length < MAX_OUTBOUND &&
      this.untilNext <= 0 &&
      speed > 10 &&
      (!cars.length || cars[cars.length - 1].s < s + ENTRY - 67)
    ) {
      this.spawn(s + ENTRY, rain, route)
    }
    for (let i = cars.length - 1; i >= 0; i--) {
      const car = cars[i]
      if (car.s > s + ENTRY + 24 || car.s < s - 34) {
        cars.splice(i, 1)
        if (!cars.length && car.s > s) this.untilNext = 0
        continue
      }
      const r = road(car.s, route)
      const scale = r.len * (1 - car.lateral * r.curve)
      const playerGap = (s - car.s) * scale
      if (!car.passed && playerGap > CAR_LENGTH) {
        car.passed = true
        if (car.clean) this.overtakes++
      }
      car.nextPlan -= dt
      if (car.nextPlan <= 0) {
        car.target = cornerSpeed(car, rain, route)
        car.nextPlan = 0.1
      }
      // Cars behind also yield if the player cuts back in and brakes.
      const leader = cars[i + 1]
      let gap = leader ? (leader.s - car.s) * scale : Infinity
      let ahead = leader?.speed ?? 0
      if (playerGap > 0 && playerGap < gap && Math.abs(lateral - car.lateral) < CAR_WIDTH) {
        gap = playerGap
        ahead = Math.max(0, speed)
      }
      const target = Math.min(car.target, followSpeed(gap, ahead, 3.55))
      const decel = gap < CAR_LENGTH + 4 + car.speed ? 8.9 : 4.05
      const a = clamp((target - car.speed) * 3.4, -decel, 2.35)
      car.speed = Math.max(0, car.speed + dt * a)
      car.speed = Math.min(car.speed, Math.max(0, (gap - CAR_LENGTH) / dt + ahead))
      const braking = a < (car.braking ? -0.16 : -0.6) || (car.speed < 0.2 && target < 0.2)
      // A driver keeps a foot on the pedal across short changes in the
      // corner plan. Light immediately, then keep one continuous signal.
      if (braking && !car.braking) car.lampHold = 0.28
      car.braking = braking
      const lit = braking || car.lampHold > 0
      car.lampHold = Math.max(0, car.lampHold - dt)
      car.brake = damp(car.brake, +lit, lit ? 34 : 17, dt)
      if (car.brake < 0.001) car.brake = 0
      car.s += (dt * car.speed) / scale
    }
  }
}
