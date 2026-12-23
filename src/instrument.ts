import { flame, surface, type Ink } from './ignition-fire'
import { launchPose, SWEEP_AT } from './launch'
type Paint = string | CanvasGradient
const pi = Math.PI
const radians = (deg: number) => (deg * pi) / 180
const angle = (v: number) => radians(-201 + v * 222)
const polar = (a: number, r: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r]
function arc(c: Ink, r: number, from: number, to: number, w: number, paint: Paint) {
  c.strokeStyle = paint
  c.lineWidth = w
  c.beginPath()
  c.arc(0, 0, r, from, to)
  c.stroke()
}
function circle(c: Ink, r: number, paint: Paint) {
  c.fillStyle = paint
  c.beginPath()
  c.arc(0, 0, r, 0, 2 * pi)
  c.fill()
}
function rule(c: Ink, x: number, y: number, x2: number, y2: number, color: Paint, w = 1) {
  c.strokeStyle = color
  c.lineWidth = w
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(x2, y2)
  c.stroke()
}
function gradient(c: Ink, x: number, y: number, ex: number, ey: number, ...stops: string[]) {
  const g = c.createLinearGradient(x, y, ex, ey)
  for (let k = 0; k < stops.length; k++) g.addColorStop(k / (stops.length - 1), stops[k])
  return g
}
function glow(c: Ink, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, '#00000000')
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
}

// A custom slanted badge, cut from two separate pieces of painted metal.
// Strokes on the low edge catch the same warm light as the instrument.
const glyphs: Record<string, [number, string]> = {
  D: [91, 'M0 0H67L83 14V56L66 72H0ZM23 18V54H54L60 48V24L54 18Z'],
  A: [94, 'M-2 72L27 0H64L89 72H64L60 59H28L23 72ZM34 42H55L46 15H44Z'],
  S: [85, 'M0 72V54H56V45H13L2 35V11L14 0H80V18H25V27H68L79 37V61L67 72Z'],
  H: [89, 'M0 0H23V26H59V0H82V72H59V45H23V72H0Z'],
  R: [91, 'M0 0H68L81 12V36L66 47L85 72H56L40 49H23V72H0ZM23 17V32H53L58 28V21L53 17Z'],
  I: [31, 'M0 0H23V72H0Z'],
  V: [95, 'M0 0H26L44 51L64 0H90L59 72H26Z'],
  E: [75, 'M0 0H75L68 17H23V27H65L60 44H23V54H75L68 72H0Z'],
}
function lettering(word: string) {
  const path = new Path2D()
  let x = 0
  for (const letter of word) {
    const [advance, d] = glyphs[letter]
    path.addPath(new Path2D(d), new DOMMatrix().translate(x, 0))
    x += advance
  }
  return { path, width: x }
}
const dash = lettering('DASH'),
  drive = lettering('DRIVE')
function badge(c: Ink, width: number, pose: ReturnType<typeof launchPose>, heat: number) {
  const span = dash.width + drive.width + 7
  const s = pose.scale * Math.min(1.18, (width * 0.872) / (span + 216))
  c.save()
  // The cast shadow separates from the badge in the air and closes
  // up against it again when the lettering touches down.
  if (pose.gauge < 1) {
    const lift = Math.max(0, (126 - pose.y) / 152)
    c.save()
    c.translate(pose.x * width + 65 * s, 173)
    c.scale(s * (1 - 0.2 * lift), s * (0.039 + 0.069 * lift))
    c.globalAlpha = (1 - pose.gauge) * (0.83 - 0.44 * lift)
    glow(c, 0, 0, 466, '#000')
    c.restore()
  }
  c.translate(pose.x * width, pose.y)
  c.rotate(pose.tilt)
  c.scale(s, s)
  // Balance the narrower tail with the heavier lettering. The root sits
  // under the D's chamfer through the entire jump, including the rebound.
  c.translate(101 - span * 0.5, -36)
  c.save()
  c.translate(-71, 34)
  c.scale(1.65, 0.81)
  glow(c, 0, 0, 240, '#ff37002a')
  glow(c, 0, 0, 122, '#ff410059')
  c.restore()
  if (pose.speed > 0) {
    c.save()
    c.globalAlpha = pose.speed
    const red = gradient(c, -550, 0, 510, 0, '#ff400000', '#ff4b1477', '#ff552522')
    for (const y of [6, 17, 47, 67, 74]) rule(c, -620, y, 180 + y * 3, y, red, y === 47 ? 8 : 2.6)
    c.restore()
  }
  flame(c, pose.fireTime, pose.speed, heat)
  if (pose.impact > 0) {
    c.save()
    c.globalAlpha = pose.impact
    c.translate(span * 0.5, 79)
    c.scale(7, 0.33)
    glow(c, 0, 0, 81, '#ff852d')
    c.restore()
  }
  c.transform(1, 0, -0.224, 1, 8, 0)
  let shine = pose.glint * (span + 390) - 170
  for (const { path, width } of [dash, drive]) {
    const white = path === dash.path
    c.save()
    c.lineJoin = 'round'
    // A short trailing exposure follows the title on entry and clears
    // completely as the shot goes into slow motion.
    if (pose.speed > 0) {
      c.save()
      c.fillStyle = white ? '#d3e6ff' : '#ff3806'
      for (let j = 1; j <= 6; j++) {
        c.translate(-9 * pose.speed, 0.42 * pose.speed)
        c.globalAlpha = (7 - j) * 0.023 * pose.speed
        c.fill(path, 'evenodd')
      }
      c.restore()
    }
    c.shadowColor = '#050507'
    c.shadowBlur = 13
    c.shadowOffsetY = 8
    c.strokeStyle = '#05080c'
    c.lineWidth = 11
    c.stroke(path)
    c.shadowColor = 'transparent'
    c.translate(0, 4)
    c.fillStyle = white ? '#50555f' : '#831d0b'
    c.fill(path, 'evenodd')
    c.translate(0, -4)
    c.lineWidth = 1.6
    c.strokeStyle = white ? '#c5cfdd' : '#fd571a'
    c.stroke(path)
    c.fillStyle = white
      ? gradient(c, 0, 0, 0, 72, '#fbffff', '#edf2f8', '#bac3d0', '#f7fbff')
      : gradient(c, 0, 0, 0, 72, '#ff7736', '#ff491d', '#f22e0d', '#fa4211')
    c.fill(path, 'evenodd')
    c.lineWidth = 0.84
    c.strokeStyle = white ? '#f7fbff' : '#ff9c55'
    c.stroke(path)
    c.restore()
    if (shine > -99 && shine < width + 99) {
      c.save()
      c.clip(path, 'evenodd')
      c.fillStyle = gradient(c, shine - 91, 0, shine + 76, 33, '#fff0', '#fff2', '#fff9', '#fff1', '#fff0')
      c.fillRect(-3, -1, width + 6, 75)
      c.restore()
    }
    shine -= width + 7
    c.translate(width + 7, 0)
  }
  c.restore()
}

function plate(c: Ink, w: number, h: number) {
  c.fillStyle = gradient(c, 0, 0, w, 0.25 * h, '#201011', '#101115', '#090c11', '#10161e', '#050709')
  c.fillRect(0, 0, w, h)
  const tile = surface()
  tile.width = tile.height = 10
  const pat = tile.getContext('2d')!
  pat.fillStyle = '#e0eaff0a'
  pat.fillRect(0, 0, 5, 3)
  pat.fillRect(5, 5, 5, 3)
  pat.fillStyle = '#00000022'
  pat.fillRect(5, 0, 5, 3)
  pat.fillRect(0, 5, 5, 3)
  c.fillStyle = c.createPattern(tile, 'repeat')!
  c.fillRect(0, 0, w, h)
  glow(c, w * 0.92, h * 0.16, w * 0.42, '#48729429')
  glow(c, 0, h * 0.84, w * 0.52, '#ff350821')
  const half = w * 0.5
  c.save()
  c.translate(half, h * 0.5)
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    for (const edge of [-1, 1]) {
      c.save()
      c.scale(1, edge)
      const points = [
        [8, h * 0.472],
        [half * 0.46, h * 0.472],
        [half * 0.58, h * 0.314],
        [half * 0.859, h * 0.314],
        [half * 0.964, h * 0.22],
        [half * 1.04, h * 0.22],
      ]
      for (const [dy, color] of [
        [-1.7, '#ffffff17'],
        [0.4, '#000000be'],
        [3, '#0000006e'],
      ] as const) {
        c.beginPath()
        for (const [x, y] of points) c.lineTo(x, y + dy)
        c.lineWidth = 1.65
        c.strokeStyle = color
        c.stroke()
      }
      c.fillStyle = '#ffffff0a'
      c.lineTo(half, h * 0.52)
      c.lineTo(8, h * 0.52)
      c.fill()
      for (let i = 0; i < 9; i++) {
        const x = half * 0.704 + i * h * 0.0127,
          y = h * 0.35
        rule(c, x, y, x - 0.012 * h, y + 0.022 * h, '#000000bf', h * 0.0085)
        rule(c, x - 0.002 * h, y, x - 0.014 * h, y + 0.022 * h, '#9dadbf44', h * 0.0016)
      }
      for (const x of [half * 0.074, half * 0.933]) {
        c.save()
        c.translate(x, h * 0.446)
        circle(c, h * 0.0081, '#08090b')
        circle(c, h * 0.0056, '#363b40')
        rule(c, -h * 0.0025, h * 0.0025, h * 0.0025, -h * 0.0025, '#020304', 1.6)
        c.restore()
      }
      c.restore()
    }
    rule(c, 1, -h * 0.5, 1, h * 0.5, '#010204', 5)
    rule(c, 5, -h * 0.5, 5, h * 0.5, '#b0c3d22d', 1.2)
    for (let i = 0; i < 7; i++) {
      const y = (i - 3) * h * 0.026
      rule(
        c,
        half * 0.946,
        y,
        half * (i === 3 ? 0.889 : 0.924),
        y,
        i === 3 ? '#ee4518' : '#a4b3bd66',
        i === 3 ? 2 : 1,
      )
    }
    c.restore()
  }
  c.restore()
}
function bezel(c: Ink) {
  c.save()
  const metal = gradient(
    c,
    -179,
    -204,
    179,
    204,
    '#17181b',
    '#a5a6ab',
    '#393f48',
    '#101317',
    '#4d5159',
    '#080a0c',
    '#b3b8bb',
    '#202328',
  )
  glow(c, 0, 0, 334, '#000000e6')
  c.shadowColor = '#000b'
  c.shadowBlur = 39
  c.shadowOffsetY = 13
  circle(c, 262, '#06070a')
  c.shadowBlur = 0
  c.shadowOffsetY = 0
  circle(c, 259, metal)
  circle(c, 257, '#0c0e12')
  circle(c, 251, metal)
  circle(c, 246, '#0b0c10')
  arc(c, 242, 0, 2 * pi, 1.4, '#676d78')
  const face = c.createRadialGradient(-18, -90, 20, 0, 0, 251)
  face.addColorStop(0, '#19232d')
  face.addColorStop(0.67, '#0d1117')
  face.addColorStop(0.92, '#080a0e')
  face.addColorStop(1, '#111419')
  circle(c, 240, face)
  c.save()
  c.clip()
  glow(c, -236, 19, 166, '#ff3a1839')
  glow(c, 215, -86, 155, '#ff311b26')
  for (let i = 78; i < 242; i += 3) arc(c, i, 0, 2 * pi, 0.7, '#d3deff09')
  c.restore()
  arc(c, 255, pi * 0.82, pi * 1.34, 2.7, gradient(c, -217, -223, -115, 111, '#e6ebf6', '#ff6224', '#ef330b'))
  for (const a of [-2.3, -0.82, 0.72, 2.42]) {
    c.save()
    c.translate(...polar(a, 254))
    circle(c, 4.18, '#050608')
    circle(c, 3.13, gradient(c, -2, -2, 2, 3, '#85868a', '#16191c'))
    rule(c, -1.8, -0.4, 1.75, 0.48, '#0a0f14', 1.4)
    c.restore()
  }
  arc(c, 208, angle(0), angle(1), 1, '#6f818b85')
  arc(c, 146, angle(0), angle(1), 1, '#818e9a62')
  for (let i = 0; i <= 80; i++) {
    const a = angle(i / 80),
      big = i % 10 === 0,
      medium = i % 5 === 0,
      hot = i >= 60
    const bright = hot ? '#ff4828' : '#f4f6fa'
    rule(
      c,
      ...polar(a, 207),
      ...polar(a, big ? 188 : medium ? 194 : 199),
      big || medium ? bright : hot ? '#e75231' : '#a6b1c2',
      big ? 4.2 : medium ? 2.8 : 1.54,
    )
    if (!big) continue
    c.fillStyle = bright
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = 'italic 800 22px Inter, Arial, sans-serif'
    c.fillText(String(i * 4), ...polar(a, 167))
  }
  // Laser-etched white index at the crown.
  for (let i = 0; i < 3; i++) rule(c, -11 + i * 11, -248, -7 + i * 11, -255, '#e9ecf2', 2)
  c.restore()
}
function instrument(c: Ink, speed: number, t: number, reduced: boolean) {
  const value = speed / 320
  const rings = 80
  for (let j = 0; j < rings; j++) {
    const a = angle((j + 0.13) / rings),
      b = angle((j + 0.86) / rings)
    const color = j >= 60 ? '#ff3017' : j > 43 ? '#ff7829' : '#ffb14b'
    arc(c, 225, a, b, 12, j < value * rings ? color : j >= 60 ? '#711d1d' : '#313841')
  }
  const needle = angle(value)
  if (value > 0.0001) {
    const heat = gradient(c, -230, 0, 230, 0, '#ffab44', '#ff7c1f', '#ff2b11')
    c.shadowBlur = 12
    c.shadowColor = '#ff3b0d'
    arc(c, 215, angle(0), needle, 3.5, heat)
    c.shadowBlur = 0
  }
  c.save()
  c.rotate(needle)
  const fill = c.createLinearGradient(0, -9, 0, 10)
  fill.addColorStop(0, '#ff7145')
  fill.addColorStop(0.38, '#ffc3a8')
  fill.addColorStop(0.47, '#fff3d5')
  fill.addColorStop(0.54, '#ff330c')
  fill.addColorStop(0.86, '#e3220b')
  c.shadowBlur = 19
  c.shadowColor = '#ff3300'
  c.beginPath()
  c.moveTo(21, -9)
  c.lineTo(229, -1.37)
  c.lineTo(231, 1.79)
  c.lineTo(20, 9)
  c.fillStyle = fill
  c.fill()
  glow(c, 222, 0, 41, '#ff510e86')
  c.restore()
  c.save()
  const chrome = gradient(c, -35, -70, 39, 74, '#71818c', '#323f4e', '#131a20', '#8192a0')
  c.shadowColor = '#000c'
  c.shadowBlur = 21
  circle(c, 83, '#050608')
  c.shadowBlur = 0
  circle(c, 80, chrome)
  circle(c, 78, '#080b0f')
  circle(c, 73, gradient(c, 0, -73, 0, 70, '#1b2026', '#0a0f16', '#14171a'))
  arc(c, 73, -pi, 0, 1.1, '#77808c92')
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.save()
  c.transform(1, 0, -0.112, 1, 0, 0)
  c.font = '850 55px Inter, Arial, sans-serif'
  c.fillStyle = speed >= 306 ? '#ff5428' : '#fff'
  c.shadowBlur = 14
  c.shadowColor = speed >= 306 ? '#ff3d0966' : '#cdeeff35'
  c.fillText(String(Math.round(speed)), 0, -5)
  c.restore()
  c.fillStyle = '#bbc2cc'
  c.font = 'bold 12px Inter, Arial, sans-serif'
  c.fillText('K M / H', 0, 33)
  for (let j = -2; j <= 2; j++) {
    c.fillStyle = value >= (j + 3) / 5 - 0.004 ? '#ff5b21' : '#42464b'
    c.fillRect(j * 10 - 3, -48, 6, 3)
  }
  c.restore()
  // Heat glances along the brushed metal just above the glass.
  c.save()
  c.globalAlpha = reduced ? 0.53 : 0.51 + 0.14 * Math.sin(6.6 * t)
  glow(c, -237, -68, 88, '#ff592373')
  c.restore()
}

export class Panel {
  private backing = surface()
  private dial = surface()
  private dialReady = false
  private current: Ink
  private scale = 1
  private cx = 0
  private cy = 0
  constructor(private canvas: HTMLCanvasElement | OffscreenCanvas) {
    this.current = canvas.getContext('2d', { alpha: false })!
  }
  resize(w: number, h: number, pixelRatio: number) {
    const ratio = Math.min(2, pixelRatio, Math.sqrt(2304000 / (w * h)))
    const width = (this.canvas.width = this.backing.width = Math.round(w * ratio * 0.5) * 2)
    const height = (this.canvas.height = this.backing.height = Math.round(h * ratio))
    this.scale = Math.min(width / 601, height / 658)
    this.cx = width * 0.5
    this.cy = height * 0.475
    plate(this.backing.getContext('2d')!, width, height)
    this.invalidateDial()
  }
  invalidateDial() {
    this.dialReady = false
  }
  private prepareDial() {
    const s = this.scale
    this.dial.width = this.dial.height = Math.ceil(s * 664)
    const dial = this.dial.getContext('2d')!
    dial.translate(this.dial.width / 2, this.dial.height / 2)
    dial.scale(s, s)
    bezel(dial)
    this.dialReady = true
  }
  draw(seconds: number, progress: number, title: string, reduced: boolean) {
    const c = this.current,
      w = this.canvas.width
    const s = this.scale
    const pose = launchPose(reduced ? SWEEP_AT : seconds)
    // The face can be cached during the hang, after the fastest motion
    // and before the spring starts. Font changes only invalidate this layer.
    if (!this.dialReady && pose.speed === 0) this.prepareDial()
    const amount = progress * progress * (3 - 2 * progress)
    c.drawImage(this.backing, 0, 0)
    c.save()
    c.translate(this.cx, this.cy)
    c.scale(s, s)
    if (pose.gauge > 0) {
      c.save()
      c.translate(0, 126 * (1 - pose.gauge))
      c.scale(pose.gauge, pose.gauge)
      const half = this.dial.width / (2 * s)
      c.drawImage(this.dial, -half, -half, 2 * half, 2 * half)
      instrument(c, 320 * (reduced ? progress : 0.67 * progress + 0.33 * amount), seconds, reduced)
      c.restore()
    }
    badge(c, w / s, pose, reduced ? 0 : amount)
    if (pose.readout > 0) this.readout(c, Math.min(408, (w / s) * 0.786), progress, title, pose.readout)
    c.restore()
  }
  private readout(c: Ink, size: number, progress: number, title: string, visible: number) {
    // A mechanically notched lower plate houses the real loading readout.
    c.save()
    c.globalAlpha = visible
    const offset = 222 + 18 * (1 - visible)
    c.translate(0, offset)
    c.fillStyle = '#0a0e13'
    c.strokeStyle = '#414b57'
    c.lineWidth = 1.4
    c.beginPath()
    const edge = size / 2 + 19
    c.moveTo(-edge, -34)
    c.lineTo(edge - 13, -34)
    c.lineTo(edge, -21)
    c.lineTo(edge, 37)
    c.lineTo(-edge + 13, 37)
    c.lineTo(-edge, 24)
    c.closePath()
    c.fill()
    c.stroke()
    c.fillStyle = '#f2f3f3'
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    c.font = '650 15px Inter, Arial, sans-serif'
    c.letterSpacing = '2px'
    c.fillText(title.toUpperCase(), -size * 0.5, -10, size * 0.781)
    c.textAlign = 'right'
    c.font = 'bold 18px "Share Tech Mono", monospace'
    c.fillStyle = '#ff6f34'
    c.letterSpacing = '1px'
    c.fillText(Math.floor(progress * 100) + '%', size * 0.5, -10)
    c.transform(1, 0, -0.28, 1, 0, 0)
    for (let i = 0; i < 54; i++) {
      c.fillStyle = i < progress * 54 ? (i < 39 ? '#ff722d' : '#ff3811') : '#282e35'
      c.fillRect(-size * 0.5 + (i * size) / 54 + 5, 10, size / 54 - 2.4, 10)
    }
    c.restore()
  }
  dispose() {
    this.backing.width = this.dial.width = this.canvas.width = 0
  }
}
