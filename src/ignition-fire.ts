// A small advected noise field supplies the fire. Simulate only the left
// part of the frame at 30 Hz and composite at display resolution. No second
// WebGL context competes with the world while its shaders are warming up.
export type Ink = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
export function surface() {
  return typeof document === 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas')
}

export class Exhaust {
  private field = surface()
  private ctx = this.field.getContext('2d', { alpha: false })!
  private pixels: ImageData
  private lut = new Float32Array(256 * 256)
  private colors = new Uint8ClampedArray(256 * 3)
  private last = -1
  private sparks: number[][] = []
  constructor() {
    this.field.width = 206
    this.field.height = 320
    this.pixels = this.ctx.createImageData(this.field.width, this.field.height)
    let seed = 27190
    const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
    for (let j = 0; j < this.lut.length; j++) this.lut[j] = rand() - 0.5
    for (let j = 0; j < 189; j++) this.sparks.push([rand(), rand(), rand(), rand(), rand()])
    const stops = [
      [0, 0, 0, 0],
      [0.07, 13, 2, 0],
      [0.19, 67, 7, 0],
      [0.36, 170, 18, 0],
      [0.47, 245, 42, 1],
      [0.62, 255, 94, 5],
      [0.74, 255, 145, 17],
      [0.9, 255, 204, 68],
      [1, 255, 246, 188],
    ]
    let k = 0
    for (let j = 0; j < 256; j++) {
      const heat = j / 255
      if (heat > stops[k + 1][0]) k++
      const a = stops[k],
        b = stops[k + 1],
        f = (heat - a[0]) / (b[0] - a[0])
      for (let c = 0; c < 3; c++) this.colors[j * 3 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * f
    }
  }
  private n(x: number, y: number) {
    const a = Math.floor(x),
      b = Math.floor(y)
    let u = x - a,
      v = y - b
    u = u * u * (3 - 2 * u)
    v = v * v * (3 - 2 * v)
    const left = a & 255,
      right = (a + 1) & 255,
      row = (b & 255) << 8,
      next = ((b + 1) & 255) << 8
    const lo = this.lut[row + left] * (1 - u) + this.lut[row + right] * u
    const hi = this.lut[next + left] * (1 - u) + this.lut[next + right] * u
    return lo + (hi - lo) * v
  }
  private burn(t: number, power: number) {
    const { width: w, height: h, data } = this.pixels
    let i = 0
    for (let j = 0; j < h; j++) {
      const y = j / h
      const yy = y * 3.94 + t * 2.18
      const curl = this.n(17, yy * 0.79) * 0.43
      const base = 0.17 + 0.48 * y + 0.137 * power
      for (let k = 0; k < w; k++) {
        const x = k / w
        const x0 = x * (4.2 - power * 0.73) + y * 0.907 - t * 0.52
        const a = this.n(x0, yy + curl)
        const b = this.n(x0 * 2.3 + a * 1.8, yy * 1.73 + 0.8 * t)
        const xo = x0 + a * 0.94 + b * 0.51,
          yo = yy + x * 0.6 - b * 0.293
        const detail = this.n(xo * 5.4, yo * 2.8) + 0.58 * this.n(xo * 12.3, yo * 6.6 + t)
        // Fine tongues rise faster than the broad glow. Distorting the
        // narrow ridges with the same flow keeps the tips connected.
        const streak = this.n(xo * 9.2 + detail * 0.55, yo * 1.55 + t * 0.26)
        const plume = base - 1.69 * x + curl + 0.89 * a + 0.51 * b + 0.375 * detail + 0.37 * streak
        const edge = 1 - Math.min(1, Math.abs(plume - 0.29) * 6)
        const core =
          1.054 - y * (0.22 - 0.24 * power) - 1.94 * (1 - y) - 2.38 * x + 0.217 * detail + 0.327 * streak
        const heat = Math.max(
          core,
          (plume + 0.115 * edge + 0.055 * this.n(xo * 34, yo * 21)) * (0.296 + 0.826 * y),
        )
        const q = 3 * Math.min(255, Math.max(0, Math.round(heat * 255)))
        data[i++] = this.colors[q]
        data[i++] = this.colors[q + 1]
        data[i++] = this.colors[q + 2]
        data[i++] = 255
      }
    }
    this.ctx.putImageData(this.pixels, 0, 0)
  }
  draw(ctx: Ink, w: number, h: number, t: number, power: number) {
    if (t < this.last || t - this.last >= 1 / 30 - 0.001) {
      this.burn(t, power)
      this.last = t
    }
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    const width = Math.min(0.79 * w, h * 0.862)
    ctx.drawImage(this.field, 0, 0, width, h)
    // Thin curving streaks have independent trajectories, brightness and
    // lifetimes. This also keeps the near edge sharp on large displays.
    for (const [phase, strength, velocity, angle, life] of this.sparks) {
      const age = (phase + t * (0.16 + velocity * 0.64)) % 1
      const x = width * (age * (0.37 + 0.56 * angle) - 0.08)
      const y =
        h * (0.34 + 0.83 * life - age * (0.45 + 0.29 * velocity) + 0.034 * Math.sin(age * 7 + angle * 17))
      const len = (0.004 + strength ** 5 * 0.039) * h
      ctx.globalAlpha = (1 - age ** 3) * (0.41 + 0.53 * strength)
      ctx.strokeStyle = angle > 0.5 ? '#ff7931' : '#ffbe65'
      ctx.lineWidth = Math.max(0.7, h * 0.0021 * strength)
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + len, y - len * (0.69 + velocity))
      ctx.stroke()
    }
    ctx.restore()
  }
}
