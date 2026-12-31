import {
  type Route,
  currentBiome,
  clamp,
  damp,
  LANE,
  START_LANE,
  mix,
  point,
  RAIL,
  SEG,
  road,
  smooth,
} from './route'
import { island, wrapAngle, type Place } from './island'
import { Cones } from './cones'
import { Chassis, GRAVITY } from './chassis'
import { guardrail } from './plots'
import { overlaps, roadsideAt } from './roadside'
import { Oncoming, type Arrival } from './oncoming'
import { Suspension, WHEELBASE, rampSpeed } from './pavement'
import { Outbound, followSpeed } from './outbound'
import { CAR_LENGTH, PATROL_OFFSET, POLICE, clearance, fleet, separation } from './fleet'
import { Bobble } from './bobble'
import { impactDrag, strike, travelSpeed } from './impact'
import { Lightbar } from './lightbar'
import { hornSign, roadsideSign } from './signs'

export const WEATHER = ['Rain shower', 'Thunderstorm', 'Fog bank', 'Roadside assistance'] as const
export type EventKind = (typeof WEATHER)[number]
export type Input = {
  gas: number
  brake: number
  steer: number
  handbrake: boolean
  nitro: boolean
  horn: boolean
  flash: boolean
}
export const idle = (): Input => ({
  gas: 0,
  brake: 0,
  steer: 0,
  handbrake: false,
  nitro: false,
  horn: false,
  flash: false,
})
export class Encounters {
  next = 0
  kind: EventKind | null = null
  previous: EventKind | null = null
  age = 0
  duration = 0
  position = 0
  rain = 0
  wet = 0.14
  fog = 0
  lightning = 0
  strikes = 0
  private flashAt = 0
  private flashAge = 10
  private intensity = 0
  clear() {
    this.kind = null
    this.rain = this.lightning = this.fog = 0
    this.wet = 0.14
    this.schedule()
  }
  constructor(private rng = Math.random) {
    this.schedule()
  }
  private schedule() {
    this.next = 300 + this.rng() * 300
  }
  start(s: number, kind?: EventKind) {
    const options = WEATHER.filter(e => e !== this.previous)
    this.kind = kind ?? options[Math.floor(this.rng() * options.length)]
    this.previous = this.kind
    this.age = 0
    this.duration =
      this.kind === 'Thunderstorm'
        ? 96 + this.rng() * 26
        : this.kind === 'Rain shower'
          ? 61 + this.rng() * 34
          : this.kind === 'Fog bank'
            ? 61
            : 36
    this.flashAge = 10
    this.flashAt = 7 + this.rng() * 6
    this.intensity = 0.42 + this.rng() * 0.23
    this.position = s + 196
    this.schedule()
  }
  // Start a manually chosen scene with the weather already in progress.
  // Scheduled showers still build up and drain gradually.
  preview(s: number, kind: EventKind) {
    this.start(s, kind)
    this.age = 6
    this.step(0, s, false)
    this.wet = Math.max(this.wet, 0.14 + 0.86 * this.rain)
  }
  step(dt: number, s: number, moving: boolean) {
    if (moving) this.next -= dt
    if (this.next <= 0) this.start(s)
    this.age += dt
    if (this.age >= this.duration || (this.kind === 'Roadside assistance' && this.position < s - 18))
      this.kind = null
    const storm = this.kind === 'Thunderstorm'
    const strength = smooth(0, 6, this.age) * smooth(0, 13, this.duration - this.age)
    this.rain =
      strength *
      (storm
        ? 0.96 + 0.04 * Math.sin(this.age * 0.41)
        : this.kind === 'Rain shower'
          ? this.intensity * (0.82 + 0.18 * Math.sin(this.age * 0.23))
          : 0)
    this.fog = this.kind === 'Fog bank' ? strength : 0
    this.wet = damp(this.wet, 0.14 + 0.86 * this.rain, this.rain ? 0.2 : 0.016, dt)
    this.flashAge += dt
    if (storm && this.age > this.flashAt && strength > 0.68) {
      this.strikes++
      this.flashAge = 0
      this.flashAt = this.age + 10 + this.rng() * 16
    }
    const gap = this.flashAge
    this.lightning = storm ? strength * (Math.exp(-9 * gap) + 0.44 * Math.exp(-17 * Math.abs(gap - 0.22))) : 0
  }
}

export const DAY_SECONDS = 18 * 60
// These four times are positions in the looping sky sequence. The HUD
// continues to use local wall time.
export const CLOCK = [0, 6, 12, 18]
export const PERIOD = ['Midnight', 'Midday', 'Overcast', 'Sunset']
// Distances use the vehicle centre, measured from the centre line. The
// asphalt ends at 4.34 m. A brief excursion onto the verge is recoverable.
export const OUTER_VERGE = 7.35
const VERGE_GRACE = 0.42
const STATIC_TIME = 0.38
const REPOSITION = 0.11
const neutral = idle()

export class Simulation {
  s = 0
  lateral = START_LANE
  speed = 0
  steer = 0
  heading = 0
  yawRate = 0
  slip = 0
  private rearSlide = 0
  private rearPressure = 0
  private crashBrake = 0
  private outsideFor = 0
  private returnTime = 0
  get signalLost() {
    return this.returnTime > 0
  }
  private obstruction?: Arrival
  get skid() {
    return Math.max(this.rearPressure * 0.6, this.rearSlide * 0.65, Math.abs(this.slip) * 3.5)
  }
  private slipRate = 0
  get engineLoad() {
    return this.throttle * (this.changing > 0 ? 0.22 : 1)
  }
  get turnSpeed() {
    return this.yawRate + this.slipRate
  }
  get drifting() {
    return Math.abs(this.slip) > 0.065
  }
  accel = 0
  sideG = 0
  rpm = 880
  gear = 1
  throttle = 0
  ignition = true
  starter = 0
  lights = 2
  indicators = 0 // -1 left, 1 right, 2 hazards
  blinking = false
  leftLamp = 0
  rightLamp = 0
  private blinkTime = 0
  private signalledTurn = false
  private changing = 0
  private stopped = 0
  wipers = 0 // automatic, continuous, off
  wipe = 0
  private stroke = 0
  private hasSwept = false
  parkedFor = 3
  runoff = 0
  get flowRate() {
    // Gravity draws water down a parked screen. Air at speed drives it up.
    return 0.035 - 0.125 * smooth(4, 28, Math.max(0, this.speed))
  }
  get sweepPhase() {
    return this.stroke + Number(this.hasSwept)
  }
  distance = 0
  time = 0
  hour = 0
  cycle = true
  cruise = false
  cruiseKmh = 60
  private targetSpeed = 0
  private nextPlanning = 0
  private accelerator = 0
  private cruisePedal = 0
  sensitivity = 1
  arcade = true
  roughness = 0
  impact = 0
  shake = 0
  peak = 0
  braking = false
  handbrake = false
  nitro = 0
  get boosting() {
    return this.nitro > 0.05
  }
  horn = false
  reply = 0
  private replyTime = -100
  flash = false
  route: Route = 'trip'
  private location = { x: 0, y: 0, z: 0 }
  surface = 'Asphalt'
  get bearing() {
    return this.frame.yaw + this.heading
  }
  frame = road(0)
  get region() {
    return currentBiome(this.frame.region)
  }
  selectRoute(route: Route) {
    if (this.route === route) return
    this.route = route
    this.cones.sync(route, 0)
    this.nitro = 0
    this.outsideFor = this.returnTime = 0
    this.s = 0
    this.frame = road(0, route)
    this.location = point(this.frame, LANE)
    this.surface = 'Asphalt'
    this.lateral = LANE
    this.heading = this.steer = this.crashBrake = 0
    this.obstruction = undefined
    this.clearSlide()
    this.roughness = this.impact = this.shake = this.sideG = 0
    this.nextPlanning = 0
    // A jump to the first bend skips its braking zone. Keep the driver's
    // cruise setting, but enter the new road at an appropriate speed.
    if (this.cruise) {
      const entry = this.cruisePace(this.speed, 1 - 0.24 * this.events.wet)
      this.speed = Math.min(this.speed, entry)
    }
    this.traffic.cars.length = 0
    this.traffic.next = 1.2
    this.outbound.reset(route, this.speed, this.events.rain)
    this.bobble.reset()
    this.suspension.reset()
    this.chassis.reset()
    if (this.events.kind === 'Roadside assistance') this.events.position = 196
  }
  events = new Encounters()
  traffic = new Oncoming()
  outbound = new Outbound()
  bobble = new Bobble()
  suspension = new Suspension()
  chassis = new Chassis()
  cones = new Cones()
  get airborne() {
    return this.chassis.airborne
  }
  get pitch() {
    return this.chassis.ready ? this.chassis.pitch : Math.atan(this.frame.grade)
  }
  get roll() {
    return this.chassis.ready ? this.chassis.roll : Math.atan(this.frame.bank)
  }
  police = new Lightbar()
  holdSpeed() {
    this.cruise = !this.cruise
    if (this.cruise) {
      this.cruiseKmh = this.kmh < 10 ? 60 : this.kmh
      this.cruisePedal = this.accelerator
      this.nextPlanning = 0
    }
  }
  private get ground() {
    return this.route === 'island' ? this.location : point(this.frame, this.lateral)
  }
  get pos() {
    const ground = this.ground
    return { x: ground.x, y: ground.y + this.chassis.offset, z: ground.z }
  }
  get beams() {
    return this.flash ? 2 : this.lights
  }
  get kmh() {
    return Math.round(Math.abs(this.speed) * 3.6)
  }
  get sky() {
    const h = this.hour
    const day = smooth(2, 5.25, h) * (1 - smooth(15.8, 20.1, h))
    const dusk = smooth(15, 17.95, h) * (1 - smooth(18.1, 21.2, h))
    const overcast = smooth(7.45, 11.45, h) * (1 - smooth(13.6, 16.8, h))
    // Dawn is a transition in the automatic clock, never a fifth selectable time.
    const sunrise = smooth(1.72, 2.9, h) * (1 - smooth(3.16, 4.95, h))
    const trafficLights = 1 - smooth(2.85, 3.22, h) + smooth(17.36, 17.97, h)
    const angle = Math.PI * (h < 6 ? h / 6 - 0.5 : h < 18 ? 0.5 + (h - 6) / 24 : 1 + (h - 18) / 12)
    return { angle, day, dusk, sunrise, trafficLights, overcast, elevation: Math.sin(angle) }
  }
  get period() {
    return this.hour < 4.95 ? 0 : Math.floor((this.hour + 3) / 6) % 4
  }
  setPeriod(index: number) {
    this.hour = CLOCK[index]
  }
  skipTime() {
    const next = (this.period + 1) % PERIOD.length
    this.setPeriod(next)
    return PERIOD[next]
  }
  private cruisePace(v: number, grip: number) {
    if (this.time >= this.nextPlanning) {
      this.nextPlanning = this.time + 0.1
      // Keep a margin for corrections and wet grip, then work backwards
      // from the bend's entry speed using a comfortable braking distance.
      const maxSpeed = this.cruiseKmh / 3.6
      const braking = 5.7 * grip
      const lookAhead = 10 + Math.min(v + 0.95 * 9.4, maxSpeed) ** 2 / (2 * braking)
      let cap = maxSpeed * maxSpeed
      for (let d = 0; d < lookAhead; d += 6) {
        const r = d ? road(this.s + d, this.route) : this.frame
        const limit = (6.55 * grip) / Math.max(0.00001, Math.abs(r.curve / (1 - LANE * r.curve)))
        cap = Math.min(cap, limit + 2 * braking * Math.max(0, d - v * 0.55 - 4))
      }
      this.targetSpeed = Math.min(Math.sqrt(cap), rampSpeed(this.s, 1, braking, CAR_LENGTH))
    }
    return this.targetSpeed
  }
  signal(which: number) {
    this.indicators = this.indicators === which ? 0 : which
    this.signalledTurn = false
    this.blinkTime = 0
    this.blinking = !!this.indicators
  }
  ignite() {
    this.ignition = !this.ignition
    this.nitro = 0
    this.starter = this.ignition ? 0.57 : 0
    this.cruise = false
  }
  recover() {
    if (this.route === 'island') {
      const hit = island().nearest(this.pos)
      const frame = island().frame(hit.s, hit.track)
      this.teleport(point(frame, hit.track.dirt ? 0 : LANE))
      return
    }
    this.resetCar()
  }
  teleport(target: Place) {
    if (this.route !== 'island') return false
    const world = island(),
      safe = world.destination(target)
    if (!safe) return false
    this.traffic.cars.length = 0
    this.traffic.next = 1.2
    this.outbound.cars.length = 0
    this.s = world.nearest(safe, true).s
    this.resetCar()
    this.locate(safe, world.nearest(safe).yaw, 0)
    this.outbound.reset(this.route, 0, this.events.rain, this.s)
    if (this.events.kind === 'Roadside assistance') this.events.position = this.s + 196
    return true
  }
  private resetCar() {
    this.outsideFor = this.returnTime = 0
    this.stopped = this.throttle = this.accelerator = this.starter = this.nitro = 0
    // Returning from the passing lane must not place the player inside a car.
    for (let i = this.outbound.cars.length - 1; i >= 0; i--) {
      const car = this.outbound.cars[i]
      const room = separation(car.shape) + 1.6
      if (Math.abs(car.s - this.s) < room) this.s = car.s - room - 0.12
    }
    this.frame = road(this.s, this.route)
    this.bobble.reset()
    this.suspension.reset()
    this.chassis.reset()
    this.lateral = LANE
    this.speed =
      this.heading =
      this.steer =
      this.sideG =
      this.crashBrake =
      this.accel =
      this.impact =
      this.shake =
      this.roughness =
        0
    this.clearSlide()
    this.obstruction = undefined
    this.gear = 1
    this.cruise = false
    this.changing = 0
    this.signal(0)
    this.ignition = true
    this.rpm = 880
  }
  // Position and yaw are integrated in world space. Ring station is only
  // a projection for the traffic simulation, never a steering constraint.
  private locate(p: Place, yaw: number, dt: number) {
    const w = island(),
      surface = w.surface(p)
    const ring = surface.hit.track.index ? w.nearest(p, true) : surface.hit
    const length = ring.track.length
    const next = ring.s + length * Math.round((this.s - ring.s) / length)
    if (Math.abs(next - this.s) > 60) {
      this.traffic.cars.length = this.outbound.cars.length = 0
      this.traffic.next = 0.75
      this.obstruction = undefined
    }
    // Keep bump locations and studs fixed after a complete circuit. Shift
    // the surrounding traffic by the same lap so relative gaps don't jump.
    const lap = next - ring.s
    if (Math.abs(lap) > length / 2) {
      for (const car of this.traffic.cars) car.s -= lap
      for (const car of this.outbound.cars) car.s -= lap
      if (this.events.kind === 'Roadside assistance') this.events.position -= lap
    }
    this.s = ring.s
    const f = road(this.s, 'island')
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw)
    const slope = (x: number, z: number) =>
      (w.height({ x: p.x + x, z: p.z + z }) - w.height({ x: p.x - x, z: p.z - z })) / 4
    const grade = slope(sin * 2, -cos * 2),
      bank = slope(cos * 2, sin * 2)
    f.grade = dt ? damp(this.frame.grade, grade, 12, dt) : grade
    f.bank = dt ? damp(this.frame.bank, bank, 9, dt) : bank
    f.region = w.region(p)
    this.frame = f
    this.lateral = ring.d
    this.heading = wrapAngle(yaw - f.yaw)
    this.location = { x: p.x, z: p.z, y: w.height(p) }
    this.surface = surface.name
    this.roughness = surface.roughness
  }
  private driveIsland(dt: number, travel: number, yaw: number, parked: number | null) {
    const w = island(),
      p = this.location,
      step = this.speed * dt
    let to = { x: p.x + Math.sin(travel) * step, z: p.z - Math.cos(travel) * step }
    const underbody = this.airborne ? p.y + this.chassis.offset : -Infinity
    if (w.blocked(to, 1, underbody, true)) {
      this.nitro = 0
      const speed = Math.abs(this.speed)
      this.cruise = false
      if (speed > 2 && !this.impact) {
        this.shake = clamp(speed * 0.055, 0.18, 1)
        this.impact = 1
      }
      this.clearSlide()
      const side = { x: to.x, z: p.z },
        along = { x: p.x, z: to.z }
      if (!w.blocked(side, 1, underbody, true) && Math.abs(side.x - p.x) > Math.abs(step) * 0.45) to = side
      else if (!w.blocked(along, 1, underbody, true) && Math.abs(along.z - p.z) > Math.abs(step) * 0.45)
        to = along
      else to = p
      this.speed *= to === p ? -0.12 : Math.exp(-dt * 16)
    }
    this.locate(to, yaw, dt)
    if (parked !== null) parked = this.events.position
    if (Math.abs(this.lateral) > 7) return
    const station = this.s,
      offset = this.lateral
    for (const car of this.traffic.cars) this.contact(car, true)
    for (const car of this.outbound.cars) this.contact(car, false)
    if (
      parked !== null &&
      !this.overRoof(POLICE) &&
      Math.abs(this.s - parked) < separation(POLICE) &&
      Math.abs(this.lateral - PATROL_OFFSET) < clearance(POLICE)
    ) {
      this.lateral = PATROL_OFFSET + Math.sign(this.lateral - PATROL_OFFSET || -1) * clearance(POLICE)
      this.speed *= 0.48
      this.impact = 1
      this.cruise = false
    }
    if (station !== this.s || offset !== this.lateral) {
      const out = point(this.frame, this.lateral)
      this.location = { ...out, y: w.height(out) }
    }
  }
  private clearSlide() {
    this.yawRate = this.slip = this.slipRate = this.rearSlide = this.rearPressure = 0
  }
  // Resolve the shallowest overlap once, then let each vehicle coast
  // independently. A moving wreck still has a solid bumper.
  private overRoof(shape: number) {
    return (
      this.airborne &&
      this.chassis.offset - Math.abs(Math.sin(this.pitch)) * CAR_LENGTH * 0.5 > fleet[shape].height
    )
  }
  private contact(car: Arrival, opposing: boolean) {
    const scale = this.frame.len * (1 - this.frame.curve * this.lateral)
    const gap = (car.s - this.s) * scale
    const span = separation(car.shape)
    if (Math.abs(gap) >= span + 0.26) return
    if (this.overRoof(car.shape)) return
    const offset = this.lateral - car.lateral
    const sin = Math.abs(Math.sin(this.heading))
    const width = clearance(car.shape) + Math.min(0.4, sin * 1.5)
    const length = span + Math.min(0.26, sin * 0.7)
    const sideDepth = width - Math.abs(offset)
    const endDepth = length - Math.abs(gap)
    if (sideDepth <= 0 || endDepth <= 0) return
    if ('clean' in car) car.clean = false
    this.cruise = false
    const end = endDepth <= sideDepth || Math.abs(offset) < width * 0.52
    const ahead = gap >= 0 ? 1 : -1
    const travel = this.heading - this.slip
    const forward = this.speed * Math.cos(travel)
    const other = travelSpeed(car, opposing)
    const closing = (forward - other) * ahead
    const lateralSpeed = Math.abs(this.speed * Math.sin(this.heading - this.slip))
    const hitSpeed = end ? closing : Math.hypot(lateralSpeed, closing * 0.34)
    const damaged = car.crashAge !== undefined
    const crash = damaged
      ? end && closing > 9 && !this.impact
      : opposing || (closing >= 8.5 && ahead > 0) || (!end && hitSpeed > 7.5)
    if (crash) {
      // The collision impulse acts along the sloping road as well as in
      // plan view. Avoid converting a downhill rebound into a second jump.
      const incoming = this.speed
      this.speed = strike(car, end ? forward : this.speed, opposing, ahead, end)
      if (!this.airborne) this.chassis.velocity += (this.speed - incoming) * this.frame.grade
      this.crashBrake = 1
      this.obstruction = this.accelerator && end && ahead > 0 ? car : undefined
      this.throttle = this.nitro = 0
      this.heading = travel
      this.clearSlide()
    }
    if (crash || (!this.impact && hitSpeed > 1.3)) {
      this.impact = 1
      this.shake = clamp(hitSpeed * 0.058, crash ? 0.52 : 0.22, 1)
    }
    if (end) {
      this.s = car.s - (ahead * (length + 0.012)) / scale
      this.frame = road(this.s, this.route)
      if (crash || closing <= 0) return
      // A driver keeping the throttle down can follow the moving bumper
      // but cannot drive through it or trigger repeated crash impulses.
      if (damaged) this.speed = other / Math.max(0.8, Math.cos(travel))
      else if (ahead > 0) this.speed = other - Math.min(other * 0.34, closing * 0.24)
      else this.speed = Math.max(0, this.speed)
    } else {
      const side = offset >= 0 ? 1 : -1
      this.lateral = car.lateral + side * (width + 0.012)
      this.heading = travel * side * this.speed < 0 ? side * Math.sign(this.speed) * 0.035 : travel
      if (!crash && !damaged && hitSpeed > 1.3) this.speed *= 0.79
      this.clearSlide()
    }
  }
  step(dt: number, input: Input) {
    this.time += dt
    if (this.returnTime > 0) {
      const next = Math.max(0, this.returnTime - dt)
      // Move the car under the static so the first clear frame is back on the road.
      if (this.returnTime > REPOSITION && next <= REPOSITION) this.recover()
      this.returnTime = next
      if (next > 0) {
        this.cruise = false
        input = neutral
      }
    }
    this.police.step(dt)
    if (this.cycle) this.hour = (this.hour + (dt * 24) / DAY_SECONDS) % 24
    const r = this.frame
    this.events.step(dt, this.s, Math.abs(this.speed) > 1)
    const stoppedAt = this.events.kind === 'Roadside assistance' ? this.events.position : null
    this.traffic.step(
      dt,
      this.s,
      this.events.rain,
      stoppedAt,
      this.route,
      this.lateral,
      this.speed,
      this.events.wet,
      this.outbound.cars,
    )
    this.outbound.step(
      dt,
      this.s,
      this.lateral,
      this.speed,
      this.events.rain,
      this.route,
      this.events.wet,
      this.traffic.cars,
    )
    this.starter = Math.max(0, this.starter - dt)
    this.changing = Math.max(0, this.changing - dt)
    this.impact = Math.max(0, this.impact - dt * 3.3)
    this.shake = damp(this.shake, 0, 7, dt)
    this.handbrake = input.handbrake
    if (input.horn && !this.horn && this.time > this.replyTime + 6) {
      const marker = roadsideSign(this.s, this.route)
      if (marker.index === hornSign && marker.s - this.s < 44 && marker.s - this.s > -21)
        this.replyTime = this.time + 1.23
    }
    this.horn = input.horn
    const since = this.time - this.replyTime
    this.reply =
      since < 0 || since > 1.73
        ? 0
        : smooth(0, 0.06, since) * (1 - smooth(0.29, 0.55, since)) +
          smooth(0.65, 0.72, since) * (1 - smooth(0.99, 1.73, since)) * 0.86
    this.flash = input.flash
    let { gas, brake, steer } = input
    // Both Shift keys and the touch pad are momentary. A boost request
    // includes throttle, but cannot drive against either brake or reverse.
    const boost =
      !!input.nitro && this.ignition && !this.starter && this.speed >= 0 && !brake && !this.handbrake
    if (boost) gas = 1
    const v = Math.abs(this.speed)
    // Capture speed even when C is pressed before the driver lets go of W.
    // A new press or a deliberate increase on an analogue pedal takes over.
    const blocked = this.obstruction
    if (blocked) {
      // Keep a pedal already pinned on impact from powering the car back
      // into the same bumper. A fresh input or a clear path returns control.
      const clear =
        Math.abs(this.lateral - blocked.lateral) > clearance(blocked.shape) + 0.1 ||
        blocked.s < this.s ||
        blocked.s - this.s > separation(blocked.shape) + 32
      if (
        clear ||
        !gas ||
        gas > this.accelerator + 0.045 ||
        !(this.traffic.cars.includes(blocked) || this.outbound.cars.some(c => c === blocked))
      ) {
        this.obstruction = undefined
      }
    }
    this.accelerator = gas
    if (this.obstruction) gas = 0
    this.cruisePedal = Math.min(gas, this.cruisePedal)
    const accelerate = gas > 0 && (!this.cruisePedal || gas > this.cruisePedal + 0.045)
    if (accelerate || boost || brake || steer || this.handbrake || !this.ignition) this.cruise = false
    const arcade = this.arcade && !this.cruise && this.speed >= 0
    const contact = this.chassis.traction
    const grip = (1 - 0.24 * this.events.wet) * (1 - 0.32 * this.roughness)
    if (this.cruise) {
      let target = this.cruisePace(v, grip)
      if (this.route === 'island' && (Math.abs(this.lateral) > 5 || Math.abs(this.heading) > 1.2))
        target = Math.min(this.cruiseKmh / 3.6, this.roughness > 0.2 ? 12 : 19)
      else
        for (const car of this.outbound.cars) {
          if (car.s <= this.s) continue
          // Use route distance as a lower bound. Curves only add to the gap.
          target = Math.min(
            target,
            followSpeed(
              car.s - this.s - separation(car.shape) + CAR_LENGTH,
              Math.max(0, travelSpeed(car, false)),
              6.2 * grip,
            ),
          )
          break
        }
      const error = target - v
      gas = clamp(
        error * 0.48 + (0.25 + 0.00053 * v * v + r.grade * 9.81) / Math.min(9, 277 / Math.max(v, 1)),
      )
      brake = clamp((-error - 0.24) * 0.28)
    }
    this.stopped = v < 0.35 && brake ? this.stopped + dt : 0
    if (this.speed < -0.1 || this.stopped > 0.42) this.gear = -1
    if (this.speed >= -0.1 && (gas || !brake)) this.gear = Math.max(1, this.gear)
    const reverse = this.gear === -1
    const drive = reverse ? brake : gas
    const stop = reverse ? gas : brake
    // Post-impact braking releases progressively under pedal input.
    // Steering remains live, including while rolling back from a head-on hit.
    if (this.crashBrake) {
      if (v < 0.04) this.crashBrake = 0
      else if (drive && !this.impact) this.crashBrake = Math.max(0, this.crashBrake - dt * 2.7)
    }
    this.braking = stop > 0 || this.handbrake || !!this.crashBrake
    const ratios = [0, 13, 8.5, 6, 4.5, 3.65, 3.05, 2.6]
    const motor = this.ignition && this.starter <= 0
    const injecting = boost && !reverse && !this.crashBrake && !this.obstruction && !this.impact
    this.nitro = damp(this.nitro, +injecting, injecting ? 12 : 17, dt)
    if (this.nitro < 0.001) this.nitro = 0
    this.throttle = damp(this.throttle, motor ? drive : 0, arcade ? 17 : 12, dt)
    let wheelRPM = v * 28.5 * (reverse ? 13 : ratios[this.gear])
    if (motor && !reverse && this.changing === 0) {
      const upshift = drive > 0.7 ? 7240 : 4550
      if (wheelRPM > upshift && this.gear < 7) {
        this.gear++
        this.changing = arcade ? 0.115 : 0.18
      } else if (wheelRPM < (drive > 0.65 ? 3500 : 2190) && this.gear > 1) {
        this.gear--
        this.changing = 0.12
      }
    }
    // Rear braking uses up the tyre's friction budget over time. Let the
    // wheel load build with the turn, so a tap or a straight-line stop
    // cannot force the tail out. Load persists as the car changes direction.
    const wet = this.events.wet
    const counter = smooth(0, 0.095, -steer * this.slip)
    const turn = Math.max(Math.abs(this.steer), Math.abs(this.sideG) * 0.78)
    this.rearPressure = damp(this.rearPressure, +this.handbrake, this.handbrake ? 8.4 : 12.8, dt)
    const load = smooth(0.05, 0.82, turn) * smooth(4, 13, this.speed)
    const lockup = this.handbrake ? this.rearPressure * load * contact : 0
    const power = this.throttle * load
    const recovery = (4.3 - 3.55 * power) * (1 - 0.32 * wet) + 4.6 * counter + 3.2 * stop
    const breakaway = (arcade ? 6.4 : 4.6) * (1 + 0.42 * wet)
    this.rearSlide = damp(this.rearSlide, lockup, lockup > this.rearSlide ? breakaway : recovery, dt)
    if (this.rearSlide < 0.0001) this.rearSlide = 0
    const slide = this.rearSlide * smooth(2, 8, this.speed)
    wheelRPM += slide * this.throttle * 1410
    if (this.airborne) wheelRPM = mix(wheelRPM, 880 + this.throttle * 6800, 0.65)
    this.rpm = damp(
      this.rpm,
      motor ? clamp(Math.max(870 + drive * 1410, wheelRPM), 870, 7680) : this.starter ? 360 : 0,
      12,
      dt,
    )
    const output = Math.min(9.4 * grip, 277 / Math.max(12, v)) * (0.9 + 0.14 * Math.sin(this.rpm * 0.00048))
    const force = !motor
      ? 0
      : output *
        this.engineLoad *
        (1 - this.crashBrake) *
        (reverse ? -0.48 : 1) *
        (this.handbrake ? slide * 0.28 : 1 - slide * (arcade ? 0.22 : 0.46))
    const rolling =
      0.25 +
      this.roughness * (1.6 + 0.14 * v) +
      (!drive && motor ? 0.54 : 0) +
      Math.max(stop * 12.9 * grip, this.crashBrake * impactDrag(v, wet)) +
      (this.handbrake ? mix(9.7, 2.5, slide) * grip : 0) +
      (arcade ? 2.48 : 4.4) * Math.abs(Math.sin(this.slip))
    const oldSpeed = this.speed
    // Losing normal load takes away tyre forces, including the brakes.
    // Once detached only aerodynamic drag acts along the flight path.
    const extra = injecting ? this.nitro * grip * (5.1 + 4.3 * smooth(12, 55, v)) : 0
    const resist = 0.00053 * v * v + contact * (rolling + (injecting ? 0 : Math.max(0, v - 82) * 0.15))
    const a = (force + extra) * contact - (this.airborne ? 0 : r.grade * GRAVITY * smooth(0.1, 2, v))
    const coasting = this.speed + a * dt
    // Keep the momentum earned under boost when the button is released.
    const top = injecting ? 104 : Math.max(82, this.speed)
    this.speed = clamp(Math.sign(coasting) * Math.max(0, Math.abs(coasting) - dt * resist), -15, top)
    this.accel = damp(this.accel, (this.speed - oldSpeed) / dt, 7, dt)

    // Driver-operated bicycle model. Releasing the steering straightens the
    // front wheels while preserving the vehicle's direction in world space.
    const direction = this.speed < 0 ? -1 : 1
    // More lateral grip at speed lets the driver carry a faster line.
    // Steering always comes from the driver unless cruise is engaged.
    const fast = smooth(16, 51, v)
    const cornerGrip = arcade ? 1.06 + fast * 0.42 : 1
    const limit = (10.7 * grip * cornerGrip) / Math.max(v, 3)
    const lock = Math.min(0.54, Math.atan((3.27 * limit) / Math.max(v, 1)))
    if (this.cruise) {
      // Follow the left lane with the same limited wheel and tyres as manual
      // driving. Only an explicit cruise command enables lane following.
      const forward = Math.max(v, 4)
      const preview = road(this.s + (v * 0.16) / r.len, this.route)
      const arc = preview.curve / (1 - LANE * preview.curve)
      let targetYaw = arc * v - 2.65 * this.heading - (2.05 * (this.lateral - LANE)) / forward
      if (this.route === 'island' && (Math.abs(this.lateral) > 5 || Math.abs(this.heading) > 1.2)) {
        const h = island().nearest(this.location)
        const dir = Math.cos(this.bearing - h.yaw) >= 0 ? 1 : -1
        const aim = island().sample(h.track, h.s + dir * (5 + v * 0.65))
        targetYaw =
          h.distance > 6
            ? 0
            : 2.6 * wrapAngle(Math.atan2(aim.x - this.location.x, this.location.z - aim.z) - this.bearing)
      }
      steer = clamp(Math.atan((WHEELBASE * targetYaw) / forward) / lock, -1, 1)
    }
    const turnRate = arcade
      ? steer
        ? 12.6 - 2.7 * slide + 5 * counter
        : 24
      : steer
        ? this.cruise
          ? 10
          : 7.9
        : 17
    this.steer = damp(this.steer, steer, turnRate, dt)
    const steering = this.steer * lock * (this.cruise ? 1 : this.sensitivity)
    const desired = (Math.tan(steering) * this.speed) / WHEELBASE
    // Integrate the velocity vector and the chassis independently. Sliding
    // rotates the body into the corner, without instantly redirecting momentum.
    const oldSlip = this.slip
    const traction = limit * (1 - (arcade ? 0.2 : 0.26) * slide)
    const pathTurn = clamp(desired + oldSlip * slide * 0.31, -traction, traction)
    const yawResponse = arcade ? 23 - 16 * slide : 17 - slide * 11
    if (this.airborne) {
      // Preserve body rotation at take-off, but hold the direction of
      // linear momentum fixed until a wheel touches down.
      this.slipRate = clamp(this.turnSpeed, -0.86, 0.86) * Math.exp(-1.6 * dt)
      this.yawRate = 0
    } else this.yawRate = damp(this.yawRate, pathTurn * contact, yawResponse, dt)

    // With less rear grip the front axle generates a yaw moment about
    // the centre of mass. Integrate angular acceleration, not a prescribed
    // drift angle. Restoring torque rises with tyre grip and lateral slip.
    const demand = clamp((0.72 * desired + 0.28 * this.yawRate) / limit, -1, 1)
    const moment = (arcade ? 13.8 : 11.9) * slide * demand * (1 + 0.24 * wet - 0.18 * fast)
    const aligning = (36 - 21 * slide + 140 * oldSlip ** 2) * oldSlip
    const damping = (9.6 - 2.5 * slide + 1.2 * counter) * this.slipRate
    if (!this.airborne) this.slipRate += (moment - aligning - damping) * contact * dt
    this.slip = oldSlip + this.slipRate * dt
    if (!slide && !this.airborne && Math.abs(this.slip) + Math.abs(this.slipRate) < 0.0001)
      this.slip = this.slipRate = 0
    const yaw = r.yaw + this.heading + this.yawRate * dt + this.slip - oldSlip
    this.sideG = damp(this.sideG, (this.yawRate * this.speed) / 9.81, 8, dt)
    const travel = this.heading - oldSlip + this.yawRate * dt * 0.5
    const oldD = this.lateral,
      oldHeading = this.heading
    if (this.route === 'island') {
      this.driveIsland(dt, r.yaw + travel, yaw, stoppedAt)
    } else {
      const ds = (dt * this.speed * Math.cos(travel)) / (r.len * (1 - r.curve * this.lateral))
      this.s += ds
      this.frame = road(this.s, this.route)
      this.lateral += Math.sin(travel - (this.frame.yaw - r.yaw) * 0.5) * this.speed * dt
      this.heading = yaw - this.frame.yaw
      for (const car of this.traffic.cars) this.contact(car, true)
      for (const car of this.outbound.cars) this.contact(car, false)
      // The roadside assistance event is a parked vehicle on the shoulder.
      if (
        stoppedAt !== null &&
        !this.overRoof(POLICE) &&
        Math.abs(stoppedAt - this.s) < separation(POLICE) &&
        this.lateral > PATROL_OFFSET - clearance(POLICE)
      ) {
        this.cruise = false
        if (!this.impact) {
          this.impact = 1
          this.shake = 0.8
          this.speed *= 0.43
        }
        this.lateral = PATROL_OFFSET - clearance(POLICE)
        this.heading = -0.125 * direction
        this.clearSlide()
      }
      if (Math.abs(this.lateral) > 4.1) {
        const item = roadsideAt(Math.floor(this.s / SEG) * SEG, this.route)
        if (item && overlaps(item, this.pos, 0.92, this.pos.y, true)) {
          this.cruise = false
          this.impact = 1
          this.shake = clamp(v * 0.044, 0.14, 0.86)
          this.nitro = 0
          this.lateral = item.side * (item.d - item.depth - 0.95)
          this.speed *= 0.36
          this.heading = -item.side * direction * 0.06
          this.clearSlide()
        }
      }
      const offset = Math.abs(this.lateral),
        side = Math.sign(this.lateral)
      this.roughness = smooth(3.1, 4.48, offset)
      // Keep a rail solid on approach. Entering a rail section from behind
      // the posts shouldn't snap a car several metres across the verge.
      const barrier = RAIL - 0.89
      const rail = Math.abs(oldD) < RAIL && guardrail(this.s, side, this.route)
      if (rail && offset > barrier && this.chassis.offset < 0.86) {
        this.cruise = false
        const hitSpeed = Math.abs(Math.sin(this.heading - this.slip)) * v
        this.lateral = side * (barrier - 0.018)
        if ((this.heading - this.slip) * side * direction > 0) {
          if (hitSpeed > 1.25 && this.impact === 0) {
            this.impact = 1
            this.shake = clamp(hitSpeed * 0.12, 0.22, 1)
            this.speed *= clamp(0.91 - hitSpeed * 0.025, 0.45, 0.91)
          }
          this.heading = -side * direction * Math.min(0.105, Math.abs(this.heading) * 0.32)
          this.clearSlide()
        }
        this.speed *= Math.exp(-dt * 1.2)
      }
      if (!rail && offset > OUTER_VERGE) {
        this.cruise = false
        this.outsideFor += dt
        // Deep grass slows the car and keeps the camera out of walls and
        // trees while the driver still has a chance to steer back.
        this.speed *= Math.exp(-dt * 2.7)
        this.lateral = side * Math.min(offset, OUTER_VERGE + 0.6)
        if (!this.returnTime && this.outsideFor >= VERGE_GRACE) this.returnTime = STATIC_TIME
      } else this.outsideFor = 0
    }
    this.distance += Math.abs(this.speed) * dt
    this.peak = Math.max(this.peak, this.kmh)
    const landing = this.chassis.step(
      dt,
      this.ground,
      this.frame,
      this.heading,
      this.speed,
      this.accel,
      this.sideG,
    )
    if (
      this.airborne ||
      (this.route === 'island' &&
        (Math.abs(this.lateral) > 6 || Math.abs(oldD) > 6 || Math.abs(this.s - r.s) > 4))
    )
      this.suspension.reset(false)
    else
      this.suspension.step(
        dt,
        this.time,
        Math.abs(this.speed),
        r,
        oldD,
        oldHeading,
        this.frame,
        this.lateral,
        this.heading,
      )
    if (landing > 0.8) {
      const severity = clamp((landing - 0.8) / 8)
      this.speed *= 1 - 0.09 * severity * severity
      this.shake = Math.max(this.shake, 0.43 * severity)
      this.suspension.touchdown(this.time, severity)
    }
    this.cones.step(dt, this)
    this.bobble.step(dt, this)

    if (this.indicators !== 2) {
      if (this.indicators * this.steer > 0.66) this.signalledTurn = true
      if (this.signalledTurn && Math.abs(this.steer) < 0.12) this.signal(0)
    }
    this.blinkTime += dt
    this.blinking = this.indicators !== 0 && this.blinkTime % 0.74 < 0.37
    // The relay switches immediately. Each amber bulb has its own heat and cool-down.
    const left = this.blinking && this.indicators !== 1
    const right = this.blinking && this.indicators !== -1
    this.leftLamp = damp(this.leftLamp, +left, left ? 41 : 23, dt)
    this.rightLamp = damp(this.rightLamp, +right, right ? 41 : 23, dt)
    if (this.leftLamp < 0.001) this.leftLamp = 0
    if (this.rightLamp < 0.001) this.rightLamp = 0
    if (this.events.rain > 0.001) this.runoff += dt * this.flowRate
    const wiping = this.wipers === 1 || (this.wipers === 0 && this.events.rain > 0.09)
    if (wiping || this.stroke) {
      this.parkedFor = 0
      this.stroke += dt * (0.85 + 0.45 * this.events.rain)
      if (this.stroke >= 1) {
        this.stroke = wiping ? this.stroke - 1 : 0
        this.hasSwept = true
      }
    } else {
      this.parkedFor = Math.min(3, this.parkedFor + dt)
      if (this.parkedFor > 2) this.hasSwept = false
    }
    this.wipe = 0.5 - 0.5 * Math.cos(this.stroke * Math.PI * 2)
  }
}
