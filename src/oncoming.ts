import { road, smooth, type Route } from './route'

export type Arrival = {
  s: number
  lateral: number
  lane: number
  speed: number
  shape: number
  paint: number
  tint: number
}

// Oncoming traffic has its own clock. A shower, a fog bank, or a recovery
// vehicle on the shoulder can coincide with a pass. Cars enter beyond the fog.
export class Oncoming {
  cars: Arrival[] = []
  next: number
  passes = 0
  private frequency = 2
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
      speed,
      lane,
      lateral: lane,
      shape,
      paint: Math.floor(this.rng() * 7),
      tint: this.rng(),
    })
  }
  step(dt: number, s: number, rain: number, stoppedAt: number | null, route: Route = 'trip') {
    if (!this.frequency) return
    if (!this.cars.length) {
      this.next -= dt
      if (this.next > 0) return
      const head = s + 218 + this.rng() * 19
      const speed = 18 + this.rng() * 10
      const shape = Math.floor(this.rng() * 3)
      this.spawn(head, speed, shape)
      if (this.rng() < [0, 0.09, 0.24, 0.42][this.frequency])
        this.spawn(head + 39 + this.rng() * 36, speed * (0.94 + this.rng() * 0.06), (shape + 1) % 3)
      this.next = [0, 21, 5, 0.4][this.frequency] + [0, 23, 13, 4][this.frequency] * this.rng()
    }
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const car = this.cars[i]
      const r = road(car.s, route)
      const around = stoppedAt === null ? 0 : 1 - smooth(5, 32, Math.abs(car.s - stoppedAt))
      car.lateral = car.lane + (1.05 - car.lane) * around
      const pace = car.speed * (1 - 0.16 * rain) * (1 - 0.23 * around)
      car.s -= (pace * dt) / (r.len * (1 - car.lateral * r.curve))
      if (car.s < s - 24) {
        this.cars.splice(i, 1)
        this.passes++
      }
    }
  }
}
