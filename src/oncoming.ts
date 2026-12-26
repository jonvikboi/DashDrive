import { clamp, damp, road, smooth, type Route } from './route'
import { giveWay, leaderOf } from './priority'
import { clearance, fleet, PATROL_OFFSET, POLICE, TrafficMix, separation, isResponder } from './fleet'
import { rampSpeed } from './pavement'
import { coastWreck, emergencyBrake, travelSpeed } from './impact'

type Warning = {
  age: number
  count: number
  pulse: number
  wait: number
  hornAt: number
  duration: number
  safeFor: number
}

export type Arrival = {
  s: number
  lateral: number
  lane: number
  speed: number
  shape: number
  paint: number
  tint: number
  freeSpeed?: number
  laneSpeed?: number
  warning?: Warning
  flash?: number
  horn?: number
  crashAge?: number
  impactVelocity?: number
}

export function hazards(v: Arrival) {
  if (v.crashAge === undefined) return 0
  const phase = v.crashAge % 0.76
  return smooth(0, 0.045, phase) * (1 - smooth(0.334, 0.409, phase))
}

// Oncoming traffic has its own clock. A shower, a fog bank, or a recovery
// vehicle on the shoulder can coincide with a pass. Cars enter beyond the fog.
export class Oncoming {
  cars: Arrival[] = []
  next: number
  passes = 0
  private frequency = 2
  private mix = new TrafficMix()
  constructor(private rng = Math.random) {
    this.next = 0.5 + this.rng() * 1.9
  }
  get density() {
    return this.frequency
  }
  set density(value: number) {
    const old = this.frequency
    this.frequency = value
    if (!value) this.cars.length = 0
    if (old !== value) this.next = Math.min(this.next, value ? 0.75 : 0)
  }
  private spawn(s: number, speed: number, shape: number) {
    const lane = 1.83 + this.rng() * 0.34
    this.cars.push({
      s,
      speed: isResponder(shape) ? Math.max(27, speed * 1.15) : speed * (fleet[shape].heavy ? 0.84 : 1),
      lane,
      lateral: lane,
      shape,
      paint: Math.floor(this.rng() * 7),
      tint: this.rng(),
    })
  }
  private react(car: Arrival, dt: number, risk: boolean, ttc: number) {
    // A finite burst per encounter. Short gaps in a lane change cannot
    // restart the horn, and the driver needs a clear road to re-arm.
    if (risk && !car.warning) {
      car.warning = {
        age: 0,
        count: 2 + Math.floor(this.rng() * 2),
        pulse: 0,
        wait: 0,
        hornAt: ttc < 0.78 ? 0 : 0.13 + this.rng() * 0.26,
        duration: 0.37 + this.rng() * 0.55,
        safeFor: 0,
      }
    }
    const w = car.warning
    if (!w) return
    w.age += dt
    w.safeFor = risk ? 0 : w.safeFor + dt
    w.wait -= dt
    if (risk && w.count && w.wait <= 0) {
      w.count--
      w.pulse = 0.119 + this.rng() * 0.16
      w.wait = w.pulse + 0.181 + this.rng() * 0.185
    }
    w.pulse -= dt
    car.flash = damp(car.flash ?? 0, +(w.pulse > 0 && w.safeFor < 0.12), 40, dt)
    car.horn = +(w.age >= w.hornAt && w.age < w.hornAt + w.duration && w.safeFor < 0.14)
    if (w.safeFor > 0.65) {
      car.warning = undefined
      car.flash = car.horn = 0
    }
  }
  step(
    dt: number,
    s: number,
    rain: number,
    stoppedAt: number | null,
    route: Route = 'trip',
    lateral = -1.88,
    speed = 0,
    wet = rain,
    opposite?: Arrival[],
  ) {
    if (!this.frequency) return
    if (!this.cars.length) {
      this.next -= dt
      if (this.next > 0) return
      const head = s + 218 + this.rng() * 19
      const speed = 18 + this.rng() * 10
      const shape = this.mix.pick(this.rng())
      if (
        this.rng() < [0, 0.09, 0.24, 0.42][this.frequency] ||
        (isResponder(shape) && this.frequency >= 2 && this.rng() < 0.45)
      ) {
        const second = this.mix.pick(this.rng())
        // Give the responding unit a civilian to catch, with time to pull over.
        const trailing = isResponder(shape) ? shape : second
        this.spawn(head, speed, isResponder(shape) ? second : shape)
        const gap = isResponder(trailing) ? 34 + this.rng() * 14 : 39 + this.rng() * 36
        this.spawn(head + gap, speed * (0.94 + this.rng() * 0.06), trailing)
      } else this.spawn(head, speed, shape)
      this.next = [0, 21, 5, 0.4][this.frequency] + [0, 23, 13, 4][this.frequency] * this.rng()
    }
    // Update the leading vehicle first. A second driver can brake for a
    // hazard ahead, including the first vehicle after an impact.
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i]
      if (car.s < s - (isResponder(car.shape) ? 96 : 24) || car.s > s + 350) {
        this.cars.splice(i--, 1)
        if (car.crashAge === undefined && car.s < s) this.passes++
        continue
      }
      if (car.crashAge !== undefined) {
        coastWreck(car, dt, route, wet, true, this.cars[i + Math.sign(car.impactVelocity ?? 0)])
        continue
      }
      const spec = fleet[car.shape]
      const r = road(car.s, route)
      const scale = r.len * (1 - car.lateral * r.curve)
      // Stay clear until the entire trailer has passed the parked patrol car.
      const gapToPatrol =
        stoppedAt === null ? Infinity : Math.abs(car.s - stoppedAt) * scale - separation(car.shape, POLICE)
      const around = 1 - smooth(1, 28, gapToPatrol)
      const bypass = Math.min(1.15, PATROL_OFFSET - clearance(car.shape, POLICE) - 0.24)
      const lane = car.lane + (bypass - car.lane) * around
      const gap = (car.s - s) * scale - separation(car.shape)
      const closing = car.speed + speed
      const ttc = gap / Math.max(1, closing)
      const leader = leaderOf(this.cars, i, -1)
      const risk =
        gap > 0 &&
        gap < 140 &&
        closing > 1 &&
        gap < Math.max(30, closing * 2.35) &&
        lateral > 0.025 &&
        Math.abs(lateral - lane) < clearance(car.shape) + 0.29 &&
        (!leader || leader.s < s)
      this.react(car, dt, risk, ttc)
      const dodge = risk ? (0.26 + 0.35 * (1 - smooth(0.5, 1.95, ttc))) * (1 - around) : 0
      const cap = giveWay(car, this.cars, opposite, true, dt, lane + dodge, around)
      if (around > 0) {
        // Match the fixed bypass even when the incident spawns beside a car.
        car.lateral = Math.min(car.lateral, lane)
        car.laneSpeed = 0
      }
      car.freeSpeed ??= car.speed
      let target = Math.min(
        cap * car.freeSpeed * (1 - 0.16 * rain) * (1 - 0.23 * around),
        rampSpeed(car.s, -1, 3.4, spec.length),
      )
      let room = Infinity
      if (leader) {
        room = (car.s - leader.s) * scale - separation(car.shape, leader.shape)
        const leadSpeed = Math.max(0, -travelSpeed(leader, true))
        target = Math.min(target, leadSpeed + Math.max(0, (room - 4 - leadSpeed * 0.92) * 0.64))
      }
      if (risk && ttc < 1.52) target = Math.min(target, Math.max(0, (ttc - 0.23) * 0.58 * car.freeSpeed))
      let decel = risk || room < car.speed + 6 ? 8.1 : 4.15
      if (leader?.crashAge !== undefined && (leader.impactVelocity ?? 0) > 0) {
        target = 0
        decel = Math.max(decel, emergencyBrake(car.speed, leader.speed, room))
      }
      car.speed = Math.max(0, car.speed + clamp(target - car.speed, -decel * dt, 2.38 * dt))
      car.speed = Math.min(car.speed, Math.max(0, (room - 0.35) / dt))
      car.s -= (car.speed * dt) / scale
    }
    if (this.cars.length > 1 && this.cars[0].s > this.cars[1].s) this.cars.reverse()
  }
}
