import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { BUS, fleet } from './fleet'

type P = [number, number, number]
type Color = number[]
type Tools = {
  box: (c: Color, x: number, y: number, z: number, w: number, h: number, d: number) => void
  add: (g: T.BufferGeometry, c: Color, wheel?: boolean) => void
  tube: (c: Color, points: P[], radius: number) => void
  surface: (c: Color, nx: number, ny: number, fn: (x: number, y: number) => P) => void
}
type Finish = Record<
  | 'paint'
  | 'projector'
  | 'tail'
  | 'stop'
  | 'centreStop'
  | 'glass'
  | 'running'
  | 'rubber'
  | 'black'
  | 'alloy'
  | 'trim'
  | 'indicator'
  | 'marker',
  Color
>

// A rigid two-axle box lorry and a rear-engine intercity coach. Keep trim,
// lenses and wheel faces in the same merged geometry as the passenger cars.
export function commercial(shape: number, { box, add, tube, surface }: Tools, colors: Finish) {
  const {
    paint,
    projector,
    tail,
    stop,
    centreStop,
    glass,
    running,
    rubber,
    black,
    alloy,
    trim,
    indicator,
    marker,
  } = colors
  const bus = shape === BUS,
    spec = fleet[shape]
  const { length, width, height, front, rear, radius, headY, headX, tailY, tailX } = spec
  const end = length / 2,
    w = width / 2
  const pearl = [0.791, 0.793, 0.764],
    white = [0.89, 0.91, 0.895],
    steel = [0.254, 0.283, 0.309]
  const round = (c: Color, x: number, y: number, z: number, a: number, b: number, d: number, r: number) => {
    add(new RoundedBoxGeometry(a, b, d, 1, r).translate(x, y, z), c)
  }
  const bar = (c: Color, x: number, y: number, z: number, a: number, b: number, d: number, angle: number) => {
    add(new T.BoxGeometry(a, b, d).rotateX(angle).translate(x, y, z), c)
  }
  box(black, 0, 0.62, 0, width - 0.72, 0.48, length - 0.74)
  // Undercarriage with separate tyre wells. The lower panels end at the
  // tangency points and the curved arch follows the actual wheel radius.
  for (const side of [-1, 1]) {
    for (const axle of [front, rear]) {
      const drive = axle === rear
      const disc = (c: Color, r: number, depth: number, x: number) => {
        add(
          new T.CylinderGeometry(r, r, depth, 24).rotateZ(Math.PI / 2).translate(side * x, radius, axle),
          c,
          true,
        )
      }
      disc(rubber, radius, drive ? 0.52 : 0.299, w - (drive ? 0.295 : 0.184))
      disc(black, radius * 0.723, 0.032, w - 0.032)
      disc(alloy, radius * 0.634, 0.039, w - 0.014)
      disc(drive ? steel : trim, radius * 0.531, 0.02, w + 0.007)
      disc(alloy, radius * 0.275, drive ? 0.12 : 0.066, w + 0.024)
      disc(steel, radius * 0.177, 0.015, w + (drive ? 0.087 : 0.059))
      for (let i = 0; i < 10; i++) {
        const angle = Math.PI * i * 0.2
        add(
          new T.CylinderGeometry(0.037, 0.037, 0.018, 7)
            .rotateZ(Math.PI / 2)
            .translate(0, radius * 0.439, 0)
            .rotateX(angle)
            .translate(side * (w + 0.021), radius, axle),
          black,
          true,
        )
      }
      const arch: P[] = []
      for (let i = 0; i <= 14; i++) {
        const a = (Math.PI * i) / 14
        arch.push([side * (w - 0.012), radius + 0.572 * Math.sin(a), axle + 0.576 * Math.cos(a)])
      }
      tube(rubber, arch, 0.046)
      box(rubber, side * (w - 0.18), 0.335, axle - 0.572, 0.337, 0.49, 0.057)
    }
    box(steel, side * 0.785, 0.54, 0, 0.078, 0.24, length - 0.48)
    for (const z of [-end + 0.32, 0, end - 0.43])
      box(marker, side * (w + 0.008), bus ? 0.52 : 1.096, z, 0.032, 0.074, 0.146)
    // Black mirror arms and painted dual-pane housings.
    const level = bus ? 2.21 : 1.97
    tube(
      black,
      [
        [side * (w - 0.09), level + 0.37, end - 0.34],
        [side * (w + 0.21), level + 0.32, end - 0.23],
        [side * (w + 0.21), level, end - 0.22],
      ],
      0.034,
    )
    round(black, side * (w + 0.2), level, end - 0.22, 0.192, 0.439, 0.174, 0.051)
    box(alloy, side * (w + 0.2), level, end - 0.311, 0.162, 0.36, 0.014)
    box(black, side * (w + 0.2), level - 0.107, end - 0.325, 0.172, 0.026, 0.018)
    box(indicator, side * (w + 0.2), level - 0.08, end - 0.126, 0.147, 0.036, 0.019)
  }
  if (bus) {
    round(paint, 0, 1.53, 0, width, 1.58, length - 0.04, 0.153)
    // Side skirts between the axles, separated luggage bay doors.
    for (const [a, b] of [
      [-end + 0.08, rear - 0.56],
      [rear + 0.56, front - 0.56],
      [front + 0.56, end - 0.08],
    ]) {
      round(paint, 0, 0.62, (a + b) / 2, width - 0.014, 0.666, b - a, 0.073)
      box(rubber, 0, 0.304, (a + b) / 2, width - 0.06, 0.076, b - a - 0.036)
    }
    round(black, 0, 2.36, 0.008, width + 0.016, 1.58, length - 0.066, 0.168)
    round(pearl, 0, 3.085, -0.08, width - 0.027, 0.316, length - 0.322, 0.149)
    round(steel, 0, 3.247, -0.66, 1.76, 0.183, 3.68, 0.08)
    for (const side of [-1, 1]) {
      for (let j = 0; j < 8; j++) {
        const z = -4.842 + j * 1.356
        // Each curved pane catches its own strip of sky and has a
        // separate rubber seal at the pillar.
        surface([6, 1, z], 4, 4, (u, v) => [
          side * (w + 0.013 + 0.03 * Math.sin(v * Math.PI) + 0.008 * Math.sin(u * Math.PI)),
          1.742 + v * 1.208,
          z + (u - 0.5) * 1.287,
        ])
        box(trim, side * (w + 0.041), 2.817, z, 0.014, 0.016, 1.305)
        box(rubber, side * (w + 0.019), 2.355, z - 0.664, 0.042, 1.289, 0.064)
      }
      box(pearl, side * (w + 0.004), 1.47, 0, 0.024, 0.234, length - 0.31)
      box(alloy, side * (w + 0.014), 1.269, 0, 0.018, 0.055, length - 0.36)
      for (let j = 0; j < 3; j++) {
        const z = rear + 0.66 + j * 1.554
        box(trim, side * (w - 0.002), 0.793, z, 0.029, 0.904, 0.019)
        box(black, side * (w + 0.006), 1.128, z + 0.78, 0.023, 0.05, 0.182)
      }
      for (let i = 0; i < 12; i++)
        box(black, side * (w + 0.005), 0.662 + i * 0.042, -4.633, 0.021, 0.021, 1.69)
    }
    // Near-side entry doors with lower vision panels.
    for (const z of [4.249, 5.042]) {
      box(black, w + 0.017, 1.624, z, 0.041, 2.516, 0.783)
      box(glass, w + 0.043, 1.72, z, 0.016, 2.192, 0.676)
      box(steel, w + 0.054, 1.46, z, 0.014, 0.034, 0.675)
    }
    round(pearl, 0, 1.286, end - 0.08, width - 0.07, 0.519, 0.221, 0.108)
    round(black, 0, 2.17, end - 0.089, 2.389, 1.77, 0.247, 0.117)
    // A gently crowned windshield, split wipers and destination display.
    surface(glass, 12, 3, (u, v) => [
      (u - 0.5) * 2.264,
      1.408 + 1.457 * v,
      end + 0.097 - 0.05 * (2 * u - 1) ** 2 - 0.011 * v,
    ])
    box(black, 0, 2.714, end + 0.111, 1.54, 0.251, 0.03)
    box([8, 2.714, 1], 0, 2.714, end + 0.132, 1.465, 0.208, 0.016)
    round(black, 0, 2.359, -end + 0.043, 2.38, 1.337, 0.199, 0.085)
    box(glass, 0, 2.39, -end - 0.062, 2.24, 1.144, 0.014)
    box(centreStop, 0, 2.94, -end - 0.083, 0.691, 0.062, 0.017)
    box(pearl, 0, 1.522, -end - 0.031, width - 0.24, 0.24, 0.049)
    box(trim, 0, 0.959, -end - 0.023, 1.692, 0.713, 0.046)
    for (let i = 0; i < 11; i++) box(black, 0, 0.669 + i * 0.051, -end - 0.054, 1.583, 0.027, 0.026)
    box(alloy, 0, 1.509, -end - 0.066, 0.238, 0.077, 0.018)
  } else {
    // Cab-over rigid. A separate cargo box leaves the cab's rear seam,
    // wheel cut-outs, tanks and side underrun rails visible from the road.
    const cab = end - 1.039,
      deck = -1.084,
      cargo = length - 2.214
    round(paint, 0, 1.81, cab, width - 0.077, 1.61, 2.047, 0.11)
    round(paint, 0, 0.762, end - 0.36, width - 0.058, 0.697, 0.75, 0.098)
    round(paint, 0, 2.692, cab - 0.201, 2.218, 0.416, 1.453, 0.198)
    round(black, 0, 1.998, end - 0.043, 2.256, 0.947, 0.187, 0.088)
    surface(glass, 10, 3, (u, v) => [
      (u - 0.5) * 2.134,
      1.593 + 0.79 * v,
      end + 0.091 - 0.035 * (2 * u - 1) ** 2 - 0.002 * v,
    ])
    box(black, 0, 2.489, end + 0.023, 2.17, 0.076, 0.127)
    round(pearl, 0, 2.265, deck, width, 2.47, cargo, 0.046)
    box(steel, 0, 1.052, deck, width + 0.019, 0.104, cargo)
    for (const side of [-1, 1]) {
      box(black, side * (w - 0.029), 1.988, cab + 0.179, 0.057, 0.927, 1.389)
      box(glass, side * (w + 0.005), 2.015, cab + 0.181, 0.017, 0.803, 1.272)
      box(black, side * (w + 0.018), 2.013, cab + 0.495, 0.014, 0.823, 0.038)
      box(trim, side * (w - 0.019), 1.385, cab - 0.443, 0.057, 0.056, 0.189)
      for (const z of [1.78, -3.982]) box(alloy, side * w, 2.271, z, 0.05, 2.387, 0.083)
      for (let j = 0; j < 14; j++)
        box([0.647, 0.673, 0.691], side * w, 2.38, 1.552 - j * 0.403, 0.022, 1.974, 0.043)
      box(paint, side * (w + 0.017), 1.44, deck, 0.015, 0.244, cargo - 0.128)
      box(steel, side * (w - 0.383), 0.689, 0.389, 0.527, 0.619, 2.21)
      for (const h of [0.467, 0.724]) box(alloy, side * (w - 0.094), h, 0.26, 0.061, 0.084, 3.08)
      for (const z of [-0.851, 1.496]) box(black, side * (w - 0.165), 0.69, z, 0.06, 0.619, 0.083)
    }
    const barn = -end + 0.011
    box(steel, 0, 2.236, barn, 2.467, 2.51, 0.062)
    for (const side of [-1, 1]) {
      box(white, side * 0.593, 2.258, barn - 0.041, 1.147, 2.321, 0.062)
      box(paint, side * 0.593, 1.462, barn - 0.079, 1.147, 0.242, 0.017)
      for (const h of [1.31, 2.249, 3.159]) {
        box(steel, side * 1.079, h, barn - 0.087, 0.231, 0.093, 0.042)
        box(alloy, side * 1.144, h, barn - 0.111, 0.061, 0.123, 0.042)
      }
      for (const x of [0.238, 0.876]) {
        box(steel, side * x, 2.222, barn - 0.09, 0.044, 2.355, 0.04)
        box(alloy, side * x, 2.222, barn - 0.111, 0.025, 2.311, 0.021)
        box(trim, side * (x - 0.063), 1.622, barn - 0.123, 0.21, 0.056, 0.048)
      }
      box(black, side * 0.74, 0.642, barn + 0.273, 0.097, 0.719, 0.119)
      box([0.69, 0.02, 0.018], side * 0.934, 0.372, barn - 0.021, 0.399, 0.068, 0.013)
    }
    box(alloy, 0, 0.378, barn + 0.041, 2.313, 0.133, 0.112)
    box(black, 0, 0.706, barn + 0.145, 2.312, 0.326, 0.222)
    box(centreStop, 0, 3.406, barn - 0.05, 0.516, 0.055, 0.04)
  }
  const base = bus ? 1.41 : 1.599
  for (const side of [-1, 1]) {
    tube(
      black,
      [
        [side * 0.811, base, end + 0.124],
        [side * 0.604, base + 0.256, end + 0.132],
        [side * 0.356, base + 0.31, end + 0.124],
      ],
      0.014,
    )
    tube(
      black,
      [
        [side * 0.794, base + 0.295, end + 0.131],
        [side * 0.406, base + 0.309, end + 0.146],
        [side * 0.079, base + 0.325, end + 0.13],
      ],
      0.021,
    )
    for (const x of [0.74, 1.024]) {
      box(marker, side * x, bus ? 3.099 : 2.558, end, 0.146, 0.058, 0.057)
      box(tail, side * x, bus ? 3.039 : 3.394, -end - 0.056, 0.131, 0.055, 0.043)
    }
    const x = side * headX,
      y = headY
    round(rubber, x, y, end - 0.009, 0.519, 0.32, 0.133, 0.053)
    box(alloy, x, y, end + 0.067, 0.46, 0.25, 0.021)
    round(black, x, y, end + 0.082, 0.432, 0.192, 0.023, 0.011)
    for (const dx of [-0.076, 0.076]) {
      add(
        new T.CylinderGeometry(0.073, 0.073, 0.043, 14)
          .rotateX(Math.PI / 2)
          .translate(x + dx, y, end + 0.108),
        projector,
      )
    }
    box(running, x, y - 0.122, end + 0.091, 0.411, 0.031, 0.024)
    box(indicator, x + side * 0.192, y, end + 0.105, 0.074, 0.188, 0.028)
    box(indicator, side * (w - 0.009), y + 0.062, end - 0.211, 0.057, 0.089, 0.226)
    const lx = side * tailX
    round(black, lx, tailY, -end - 0.012, bus ? 0.298 : 0.545, bus ? 0.641 : 0.263, 0.149, 0.042)
    box(stop, lx, tailY, -end - 0.096, bus ? 0.195 : 0.333, bus ? 0.217 : 0.137, 0.022)
    box(tail, lx, tailY - 0.108, -end - 0.103, bus ? 0.219 : 0.437, 0.04, 0.019)
    if (bus) {
      box(tail, lx, tailY - 0.217, -end - 0.102, 0.188, 0.094, 0.019)
      box(indicator, lx, tailY + 0.209, -end - 0.1, 0.197, 0.132, 0.028)
    } else {
      box(indicator, lx + side * 0.197, tailY, -end - 0.103, 0.111, 0.175, 0.029)
    }
    box(indicator, side * w, 0.821, -end + 0.197, 0.021, 0.08, 0.146)
    box(black, side * 0.867, 0.464, end + 0.012, 0.324, 0.086, 0.046)
    box(alloy, side * 0.867, 0.464, end + 0.041, 0.23, 0.055, 0.034)
  }
  round(rubber, 0, bus ? 0.759 : 1.061, end + 0.006, 1.214, bus ? 0.389 : 0.748, 0.156, 0.076)
  for (let j = 0; j < (bus ? 3 : 6); j++)
    box(steel, 0, (bus ? 0.624 : 0.792) + j * 0.107, end + 0.094, 1.127, 0.034, 0.047)
  box(alloy, 0, bus ? 1.126 : 1.239, end + 0.134, 0.206, 0.074, 0.042)
  const plateY = bus ? 0.489 : 0.677
  box(black, 0, plateY, -end - 0.038, 0.59, 0.191, 0.097)
  box([8, plateY, 0], 0, plateY, -end - 0.097, 0.495, 0.137, 0.026)
  box(black, 0, 0.511, end + 0.025, 0.536, 0.164, 0.058)
  box([8, 0.511, 0], 0, 0.511, end + 0.064, 0.495, 0.137, 0.018)
}
