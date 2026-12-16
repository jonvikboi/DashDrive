import { smooth } from './route'

export const patterns = ['Alternate', 'Double pulse'] as const

export class Lightbar {
  active = false
  siren = false
  pattern = 0
  red = 0
  blue = 0
  private clock = 0
  get name() {
    return patterns[this.pattern]
  }
  toggle() {
    this.active = !this.active
    this.clock = 0
    if (!this.active) this.siren = false
    this.step(0)
  }
  cycle() {
    this.pattern = (this.pattern + 1) % patterns.length
    this.clock = 0
    this.step(0)
  }
  toggleSiren() {
    if (this.active) this.siren = !this.siren
  }
  step(dt: number) {
    if (!this.active) {
      this.red = this.blue = 0
      return
    }
    const half = this.pattern === 1 ? 0.68 : 0.49
    this.clock = (this.clock + dt * 1.19) % (2 * half)
    const t = this.clock % half
    // Soft ramps keep changes readable even when a frame lands between pulses.
    const pulse = (at: number, length: number) =>
      smooth(at, at + 0.041, t) * (1 - smooth(at + length - 0.064, at + length, t))
    const value = this.pattern === 1 ? pulse(0, 0.229) + pulse(0.298, 0.229) : pulse(0, 0.477)
    this.red = this.clock < half ? value : 0
    this.blue = this.clock >= half ? value : 0
  }
}
