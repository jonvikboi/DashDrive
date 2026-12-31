import { AMBULANCE, BUS, fleet, isResponder } from './fleet'
import { travelSpeed } from './impact'
import type { RoadHit } from './pavement'
import { clamp, smooth } from './route'
import type { Simulation } from './sim'

type Strike = RoadHit['kind'] | 'crash'
export const durations = { stud: 0.106, bump: 0.28, hump: 0.37, cone: 0.235, crash: 0.79 }

// Synthesize a short tyre carcass and suspension response once per surface.
// A stud has a hard leading tick, a hump loads the springs more gradually.
// The collision combines a low chassis impulse with several panel buckles.
export function strikeWave(kind: Strike, samples: Float32Array, rate: number, rng = Math.random) {
  const crash = kind === 'crash',
    stud = kind === 'stud',
    rubber = kind === 'bump'
  const bass = kind === 'cone' ? 232 : stud ? 172 : rubber ? 84 : crash ? 58 : 64
  const decay = stud ? 62 : rubber ? 22 : crash ? 14 : 17
  let low = 0,
    mid = 0,
    high = 0,
    phase = 0
  const freq = (2 * Math.PI) / rate
  const a = 1 - Math.exp(-freq * 220),
    b = 1 - Math.exp(-freq * 1290)
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate
    const noise = rng() * 2 - 1
    low += a * (noise - low)
    mid += b * (noise - mid)
    high += 0.64 * (noise - high)
    const hit = Math.exp(-t * decay)
    const edge = Math.exp(-t * (stud ? 344 : rubber ? 134 : crash ? 78 : 57))
    phase += freq * bass * (1 + 0.62 * edge)
    const body = 0.46 * Math.sin(phase) + 0.185 * Math.sin(1.71 * phase + 0.4) + 1.15 * low
    const tread = (mid - low) * 0.73 + (high - mid) * (stud ? 0.69 : 0.19)
    const attack = 1 - Math.exp(-t * (stud ? 6900 : crash ? 4100 : rubber ? 1000 : 247))
    let v = hit * body + edge * tread
    if (stud) v += 0.25 * Math.sin(phase * 4.82) * Math.exp(-t * 123)
    if (rubber) v += 0.17 * Math.sin(phase * 3.26) * Math.exp(-t * 37)
    if (kind === 'cone') {
      const shell = Math.exp(-26 * t) * (0.58 * Math.sin(phase) + 0.37 * Math.sin(phase * 1.86) + 0.24 * mid)
      const foot =
        t > 0.034 ? Math.exp(-53 * (t - 0.034)) * (0.43 * (high - mid) + 0.28 * Math.sin(phase * 0.48)) : 0
      v = shell + foot
    }
    if (crash) {
      const crunch = Math.exp(-7.8 * t) * (0.44 + 0.56 * Math.sin(128 * t) ** 2)
      const buckle = Math.exp(-Math.abs(t - 0.063) * 66) + 0.62 * Math.exp(-Math.abs(t - 0.152) * 51)
      const rattle =
        0.156 * Math.sin(3.44 * phase) + 0.113 * Math.sin(6.82 * phase) + 0.085 * Math.sin(15.61 * phase)
      v += crunch * (0.89 * low + 0.58 * mid + 0.21 * high) + buckle * (0.66 * tread + rattle + 0.84 * low)
      v += Math.exp(-5.7 * t) * (0.106 * Math.sin(0.71 * phase) + low * 0.33)
    }
    samples[i] = Math.tanh(1.43 * v * attack) * (1 - smooth(0.85, 1, i / samples.length))
  }
}

// Keep oscillator phases attached to the vehicle when two drivers swap order.
const ids = new WeakMap<object, number>()
let nextId = 0
export type Motorist = {
  id: number
  siren: number
  ambulance: boolean
  doppler: number
  clarity: number
  tone: number
  power: number
  horn: number
  hz: number
  pan: number
  air: number
  diesel: boolean
}

// Preserve separate voices through an overtake. Travel toward the listener
// shortens the wavefront spacing; projection changes sign as a vehicle passes.
export function trafficAudio(s: Simulation) {
  const voices: Motorist[] = []
  const cos = Math.cos(s.heading),
    sin = Math.sin(s.heading)
  for (const flow of [s.traffic.cars, s.outbound.cars]) {
    const incoming = flow === s.traffic.cars
    for (const car of flow) {
      const damaged = car.crashAge !== undefined
      if (damaged && !car.impactVelocity) continue
      const spec = fleet[car.shape]
      const diesel = spec.heavy
      const x = car.lateral - s.lateral
      const z = (car.s - s.s) * s.frame.len
      if (Math.abs(z) > 150) continue
      const distance = Math.hypot(z, x, 1.5)
      const side = (x * cos - z * sin) / distance
      const forward = (z * cos + x * sin) / distance
      const relative = travelSpeed(car, incoming) - s.speed * Math.cos(s.heading - s.slip)
      // Project source and listener velocities separately onto the sound ray.
      const bearing = s.heading - s.slip
      const observer = (s.speed * (z * Math.cos(bearing) + x * Math.sin(bearing))) / distance
      const source = (travelSpeed(car, incoming) * z + (car.laneSpeed ?? 0) * x) / distance
      const doppler = clamp((343 + observer) / (343 + source), 0.74, 1.39)
      const pan = clamp(side * 1.21, -1, 1)
      const across = Math.max(0, Math.abs(z) - spec.length * 0.37)
      const gain =
        ((1 - smooth(58, 122, distance)) * (1 - 0.28 * smooth(0, 1, -forward))) /
        (1 + 0.017 * across * across + 0.036 * x * x)
      const roll = clamp(car.speed / 20)
      const pitch = diesel ? 36 + roll * 34 : 48 + roll * 59
      const power = damaged ? 0 : gain * (diesel ? 0.37 : 0.244) * (0.52 + 0.48 * roll)
      const air =
        gain *
        (damaged ? roll * 0.89 : clamp((Math.abs(relative) * 0.78 + car.speed * 0.49) / 40)) *
        (diesel ? 1.14 : 0.82) *
        (1 + 0.51 * s.events.rain)
      const horn = (car.horn ?? 0) * (0.19 + 0.69 / (1 + distance * 0.026)) * (1 - smooth(119, 150, distance))
      const hz = (car.shape === BUS ? 284 : diesel ? 165 : 382) * (1 + car.tint * 0.084) * doppler
      // Sirens carry further than rolling noise. A rear window and the cabin
      // soften the upper harmonics as the speaker turns away from the listener.
      const facing = ((incoming ? 1 : -1) * z) / distance
      const clarity = (0.42 + 0.58 * smooth(-0.85, 0.6, facing)) / (1 + distance * 0.014)
      const siren =
        !damaged && isResponder(car.shape)
          ? ((1 - smooth(95, 150, distance)) * (0.63 + 0.37 * clarity)) / Math.hypot(1, distance / 17)
          : 0
      let id = ids.get(car)
      if (id === undefined) {
        id = ++nextId
        ids.set(car, id)
      }
      voices.push({
        id,
        siren,
        ambulance: car.shape === AMBULANCE,
        doppler,
        clarity,
        tone: pitch * (1 + car.tint * 0.157) * doppler,
        power,
        horn,
        hz,
        pan,
        air,
        diesel,
      })
    }
  }
  return voices
}
