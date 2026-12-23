export type Ink = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
export function surface() {
  return typeof document === 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas')
}

// Curved hot-rod flames, in the same local frame as the first D. The
// narrow tips can stretch and curl independently while the root stays put.
export function flame(c: Ink, t: number, run: number, heat: number) {
  c.save()
  const stretch = 1 + 0.55 * run + 0.045 * heat + 0.024 * Math.sin(7.3 * t)
  c.scale(-1.65 * stretch, 1.56)
  c.translate(-26, -18)
  const point = (x: number, y: number): [number, number] => {
    const tail = Math.max(0, (x - 28) / 122)
    const bend = 5.9 * t - x * 0.077 + y * 0.032
    return [
      x + tail * (2.76 * Math.sin(bend) + 1.64 * Math.cos(bend * 1.77)),
      y + tail * (2.73 * Math.sin(bend * 1.24) + 1.48 * Math.sin(2.17 * bend + t * 2.18)),
    ]
  }
  const start = (x: number, y: number) => {
    c.beginPath()
    c.moveTo(...point(x, y))
  }
  const curve = (a: number, b: number, d: number, e: number, x: number, y: number) => {
    c.bezierCurveTo(...point(a, b), ...point(d, e), ...point(x, y))
  }
  const finish = (color: string | CanvasGradient) => {
    c.closePath()
    c.fillStyle = color
    c.fill()
  }

  // Scarlet lip and long hooked outer tongues. Leave the dark scoops
  // open between them, even when the graphic is small on a phone.
  const rim = c.createLinearGradient(0, 17, 0, 67)
  rim.addColorStop(0, '#ff3024')
  rim.addColorStop(0.52, '#f7200a')
  rim.addColorStop(1, '#ff7004')
  start(16, 55)
  curve(29, 55, 24, 39, 49, 32)
  curve(37, 40, 36, 57, 55, 39)
  curve(65, 29, 66, 26, 81, 26)
  curve(86, 26, 88, 23, 90, 21)
  curve(89, 30, 79, 28, 77, 34)
  curve(75, 40, 87, 36, 93, 25)
  curve(97, 17, 101, 16, 106, 18)
  curve(99, 18, 96, 27, 101, 26)
  curve(107, 26, 103, 21, 114, 21)
  curve(122, 22, 127, 24, 133, 18)
  curve(132, 21, 130, 23, 130, 25)
  curve(138, 23, 146, 23, 151, 31)
  curve(142, 27, 138, 30, 133, 38)
  curve(130, 43, 124, 40, 127, 44)
  curve(129, 46, 130, 48, 130, 51)
  curve(121, 44, 112, 47, 103, 50)
  curve(95, 53, 84, 45, 80, 49)
  curve(78, 53, 90, 50, 93, 60)
  curve(86, 55, 82, 60, 76, 59)
  curve(66, 58, 67, 50, 54, 60)
  curve(41, 70, 24, 69, 16, 62)
  c.shadowColor = '#ff3d0877'
  c.shadowBlur = 11
  finish(rim)
  c.shadowBlur = 0

  const body = c.createLinearGradient(40, 61, 125, 24)
  body.addColorStop(0, '#ff9810')
  body.addColorStop(0.62, '#ff6302')
  body.addColorStop(1, '#ff5000')
  start(17, 56)
  curve(30, 55, 30, 44, 42, 38)
  curve(34, 48, 39, 60, 57, 41)
  curve(65, 33, 69, 29, 80, 28)
  curve(68, 34, 74, 45, 88, 35)
  curve(94, 31, 96, 25, 97, 24)
  curve(96, 32, 105, 28, 109, 25)
  curve(113, 22, 124, 27, 129, 22)
  curve(128, 27, 125, 28, 122, 30)
  curve(134, 28, 139, 23, 146, 28)
  curve(134, 27, 135, 39, 123, 39)
  curve(119, 40, 125, 44, 126, 47)
  curve(114, 41, 104, 52, 96, 48)
  curve(79, 42, 67, 50, 86, 55)
  curve(73, 61, 68, 43, 53, 58)
  curve(42, 67, 24, 68, 17, 60)
  finish(body)

  const core = c.createLinearGradient(26, 59, 111, 32)
  core.addColorStop(0, '#ffe543')
  core.addColorStop(0.44, '#ffbd02')
  core.addColorStop(1, '#ff9711')
  start(18, 57)
  curve(29, 56, 30, 48, 37, 44)
  curve(32, 56, 45, 55, 52, 49)
  curve(60, 43, 63, 34, 73, 32)
  curve(67, 40, 74, 45, 86, 39)
  curve(97, 34, 100, 30, 109, 30)
  curve(102, 36, 108, 37, 126, 32)
  curve(116, 36, 113, 38, 119, 42)
  curve(112, 40, 105, 47, 99, 46)
  curve(85, 40, 68, 41, 74, 52)
  curve(62, 43, 54, 55, 45, 59)
  curve(35, 64, 25, 61, 18, 59)
  finish(core)
  start(19, 58)
  curve(28, 58, 29, 54, 31, 53)
  curve(32, 58, 42, 57, 52, 52)
  curve(45, 60, 30, 61, 19, 58)
  finish('#fff480')

  // Small detached licks lift off the main ribbon.
  start(48, 38)
  curve(55, 32, 50, 25, 59, 24)
  curve(65, 23, 66, 22, 68, 19)
  curve(68, 27, 58, 24, 55, 32)
  curve(53, 35, 50, 37, 48, 38)
  finish(rim)
  start(49, 65)
  curve(60, 63, 56, 55, 68, 61)
  curve(70, 62, 72, 63, 75, 62)
  curve(68, 67, 65, 60, 61, 62)
  curve(57, 63, 54, 66, 49, 65)
  finish(rim)
  start(96, 54)
  curve(104, 58, 108, 47, 116, 51)
  curve(109, 51, 107, 61, 96, 54)
  finish(rim)
  start(108, 21)
  curve(110, 12, 117, 19, 122, 15)
  curve(120, 21, 113, 16, 108, 21)
  finish(rim)
  start(130, 44)
  curve(138, 45, 134, 38, 140, 35)
  curve(138, 41, 146, 45, 130, 44)
  finish(rim)
  c.restore()
}
