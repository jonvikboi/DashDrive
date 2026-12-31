import type { Arrival } from './oncoming'
import { coastWreck, travelSpeed } from './impact'
import { giveWay, leaderOf } from './priority'
import { CAR_LENGTH, clearance, fleet, TrafficMix, separation, isResponder } from './fleet'
import { rampSpeed } from './pavement'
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
export { CAR_LENGTH, CAR_WIDTH } from './fleet'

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
  return Math.min(Math.sqrt(limit), rampSpeed(car.s, 1, braking, fleet[car.shape].length))
}

export class Outbound {
  cars: Driver[] = []
  overtakes = 0
  private frequency = 2
  private mix = new TrafficMix()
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
  reset(route: Route, speed: number, rain: number, station = 0) {
    this.cars.length = 0
    this.untilNext = 0
    if (!this.frequency) return
    // A road change is the only time a new vehicle can start inside view.
    // Leave extra room when switching roads with the accelerator down.
    const distance = Math.min(ENTRY, 24 + 12 * this.rng() + Math.max(0, speed - 12) * 3.5)
    this.spawn(station + distance, rain, route)
    this.untilNext = Math.max(0, this.untilNext - (ENTRY - distance))
  }
  private spawn(s: number, rain: number, route: Route) {
    const lane = LANE - 0.18 + this.rng() * 0.31
    const pace = 19.8 + 6.8 * this.rng()
    const cornerGrip = 2.85 + 0.8 * this.rng()
    const shape = this.mix.pick(this.rng())
    const freeSpeed = isResponder(shape) ? pace * 1.26 : pace * (fleet[shape].heavy ? 0.84 : 1)
    const car: Driver = {
      s,
      lane,
      lateral: lane,
      freeSpeed,
      speed: freeSpeed,
      target: freeSpeed,
      cornerGrip: cornerGrip * (fleet[shape].heavy ? 0.8 : 1),
      shape,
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
  step(
    dt: number,
    s: number,
    lateral: number,
    speed: number,
    rain: number,
    route: Route,
    wet = rain,
    opposite?: Arrival[],
  ) {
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
      if (car.crashAge !== undefined) {
        coastWreck(car, dt, route, wet, false, cars[i + Math.sign(car.impactVelocity ?? 0)])
        car.braking = car.speed > 0
        car.brake = damp(car.brake, +car.braking, 16, dt)
        continue
      }
      const cap = giveWay(car, cars, opposite, false, dt)
      const r = road(car.s, route)
      const scale = r.len * (1 - car.lateral * r.curve)
      const playerGap = (s - car.s) * scale
      const span = separation(car.shape)
      if (!car.passed && playerGap > span) {
        car.passed = true
        if (car.clean) this.overtakes++
      }
      car.nextPlan -= dt
      if (car.nextPlan <= 0) {
        car.target = cornerSpeed(car, rain, route)
        car.nextPlan = 0.1
      }
      // Cars behind also yield if the player cuts back in and brakes.
      const leader = leaderOf(cars, i, 1)
      // Express all gaps as equivalent passenger-car gaps for followSpeed.
      let gap = leader
        ? (leader.s - car.s) * scale - separation(car.shape, leader.shape) + CAR_LENGTH
        : Infinity
      let ahead = leader ? Math.max(0, travelSpeed(leader, false)) : 0
      const room = playerGap - span + CAR_LENGTH
      if (playerGap > 0 && room < gap && Math.abs(lateral - car.lateral) < clearance(car.shape)) {
        gap = room
        ahead = Math.max(0, speed)
      }
      const target = Math.min(car.target, cap * car.freeSpeed, followSpeed(gap, ahead, 3.55))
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
    if (cars.length > 1) cars.sort((a, b) => a.s - b.s)
  }
}
