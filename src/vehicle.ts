import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

import { fleet } from './fleet'
import { commercial } from './commercial'
const paint = [2, 0, 0],
  projector = [3, 0, 0],
  tail = [4, 0, 0],
  stop = [4, 1, 0],
  centreStop = [4, 2, 0],
  glass = [6, 0, 0],
  running = [7, 0, 0]
const rubber = [0.044, 0.047, 0.052],
  black = [0.023, 0.027, 0.035],
  alloy = [0.42, 0.448, 0.46],
  trim = [0.17, 0.19, 0.2]
type P = [number, number, number]

// Each body, its trim and the four rotors share one draw call. Vertex tags
// identify the wheel assemblies and the surfaces that need a special finish.
export function model(shape: number) {
  const suv = shape === 1,
    coupe = shape === 2
  const spec = fleet[shape]
  const lift = spec.headY - 0.655
  const parts: T.BufferGeometry[] = []
  function add(g: T.BufferGeometry, c: number[], wheel = false) {
    const geom = g.index ? g.toNonIndexed() : g
    if (g !== geom) g.dispose()
    geom.deleteAttribute('uv')
    const a = new Float32Array(geom.attributes.position.count * 3)
    for (let j = 0; j < a.length; j += 3) {
      a[j] = c[0] + (wheel ? 10 : 0)
      a[j + 1] = c[1]
      a[j + 2] = c[2]
    }
    geom.setAttribute('color', new T.BufferAttribute(a, 3))
    parts.push(geom)
  }
  function surface(c: number[], nx: number, ny: number, fn: (x: number, y: number) => P) {
    const g = new T.BufferGeometry(),
      v: number[] = [],
      idx: number[] = []
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        if (i && j) {
          const k = j * (nx + 1) + i
          idx.push(k - nx - 2, k - nx - 1, k - 1, k - 1, k - nx - 1, k)
        }
        v.push(...fn(i / nx, j / ny))
      }
    }
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    add(g, c)
  }
  function box(c: number[], x: number, y: number, z: number, w: number, h: number, d: number) {
    add(new T.BoxGeometry(w, h, d).translate(x, y, z), c)
  }
  function tube(c: number[], path: P[], radius: number) {
    const spline = new T.CatmullRomCurve3(path.map(p => new T.Vector3(...p)))
    add(new T.TubeGeometry(spline, path.length * 2, radius, 5, false), c)
  }
  function finish() {
    const geo = mergeGeometries(parts)!
    parts.forEach(g => g.dispose())
    return geo
  }
  const indicator = [5, 1, 0],
    marker = [5, 2, 0]
  if (spec.heavy) {
    commercial(
      shape,
      { box, add, tube, surface },
      {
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
      },
    )
    return finish()
  }
  // Sections from the boot to the bonnet. Two shallow creases catch overhead light.
  const body = [
    [-2.205, 0.792, 0.805],
    [-2.162, 0.86, 0.861],
    [-2, 0.925, 0.961],
    [-1.52, 0.951, 1.018],
    [-0.84, 0.935, 1.006],
    [-0.18, 0.916, 0.971],
    [0.68, 0.924, 0.938],
    [1.05, 0.945, 0.91],
    [1.4, 0.952, 0.864],
    [1.78, 0.928, 0.815],
    [2.055, 0.911, 0.785],
    [2.187, 0.899, 0.749],
    [2.24, 0.89, 0.73],
  ]
  const nose = (x: number) => 2.24 - 0.255 * x * x - 0.161 * x * x * x * x
  const crest = (x: number) =>
    0.029 * (1 - x * x) + 0.018 * Math.exp(-Math.pow((Math.abs(x) - 0.68) * 9, 2)) - 0.067 * Math.pow(x, 10)
  function edge(i: number, t: number): P {
    const [z, w, h] = body[i],
      x = w * t
    const curvature = Math.max(0, (z - 1.03) / 1.21)
    return [x, h + lift + crest(t), z + curvature * (nose(x) - 2.24)]
  }
  const last = body.length - 1
  surface(paint, 24, last, (u, t) => edge(Math.round(t * last), u * 2 - 1))
  for (const side of [-1, 1]) {
    surface(paint, last, 6, (u, t) => {
      const [x, y, z] = edge(Math.round(u * last), side)
      const f = Math.round(6 * t)
      const profile = [0, 0.02, 0.021, 0.003, 0.002, -0.004, -0.042][f]
      return [x + side * profile, y - (y - 0.19 - lift * 0.5) * [0, 0.064, 0.16, 0.23, 0.3, 0.89, 1][f], z]
    })
    const seam: P[] = []
    for (let i = 6; i <= last; i++) {
      const p = edge(i, side * 0.679)
      p[1] += 0.002
      seam.push(p)
    }
    tube(trim, seam, 0.005)
    // Sills, wheel arch liners, doors and side mirrors.
    box(rubber, side * 0.907, 0.201 + lift * 0.4, -0.04, 0.072, 0.074, 2.07)
    tube(
      trim,
      [
        [0.93 * side, 0.31, -1.05],
        [0.93 * side, 0.272, 0.1],
        [0.932 * side, 0.313, 1.01],
      ],
      0.011,
    )
    for (const z of coupe ? [-0.68] : [-1.12, -0.14]) {
      box(trim, 0.947 * side, 0.827 + lift, z, 0.037, 0.032, 0.183)
      box(alloy, 0.967 * side, 0.836 + lift, z, 0.016, 0.012, 0.16)
    }
    tube(
      rubber,
      [
        [side * 0.85, 0.984 + lift, 0.62],
        [side * 0.968, 1.025 + lift, 0.59],
      ],
      0.029,
    )
    add(
      new T.SphereGeometry(1, 10, 7).scale(0.128, 0.06, 0.086).translate(side * 1.021, 1.056 + lift, 0.598),
      paint,
    )
    box(black, side * 1.023, 1.051 + lift, 0.52, 0.18, 0.082, 0.018)
    for (const z of [1.365, -1.45]) {
      const arch: P[] = []
      for (let i = 0; i <= 12; i++) {
        const theta = (Math.PI * i) / 12
        arch.push([
          side * (0.95 + 0.015 * Math.sin(theta)),
          0.332 + 0.376 * Math.sin(theta),
          z + 0.387 * Math.cos(theta),
        ])
      }
      tube(suv ? rubber : paint, arch, suv ? 0.039 : 0.018)
      const round = (c: number[], r: number, w: number, x: number) => {
        add(new T.CylinderGeometry(r, r, w, 24).rotateZ(Math.PI / 2).translate(side * x, 0.34, z), c, true)
      }
      round(rubber, 0.336, 0.215, 0.856)
      round(black, 0.249, 0.026, 0.962)
      round(trim, 0.191, 0.018, 0.973)
      round(alloy, 0.064, 0.013, 0.998)
      const spokes = suv ? 6 : coupe ? 10 : 8
      for (let a = 0; a < spokes; a++) {
        add(
          new T.BoxGeometry(0.016, 0.153, 0.028)
            .translate(0, 0.129, 0)
            .rotateX((Math.PI * 2 * a) / spokes)
            .translate(side * 0.991, 0.34, z),
          alloy,
          true,
        )
      }
      add(
        new T.TorusGeometry(0.214, 0.014, 5, 24).rotateY(Math.PI / 2).translate(side * 0.987, 0.34, z),
        alloy,
        true,
      )
    }
  }
  // Rounded roof, raked glass and pillars. The crossover has a long rear
  // cabin and the coupe's roof sweeps further down into the hatch.
  const height = spec.height
  const rear = [-1.235, -1.723, -0.984][shape]
  const front = [0.244, 0.357, 0.13][shape]
  const bottom = [-1.827, -2.005, -1.918][shape]
  function roof(u: number, t: number): P {
    const x = u * 2 - 1
    const z = rear + (front - rear) * t
    return [
      x * (0.691 - 0.05 * (t - 0.5) ** 2),
      height - 0.072 * x ** 4 - 0.038 * (2 * t - 1) ** 2,
      z + (0.074 - 0.145 * t) * x * x,
    ]
  }
  function windowPoint(u: number, t: number, k: number): P {
    const r = roof(u, k)
    const x = 2 * u - 1
    const bx = x * (k ? 0.837 : 0.85)
    const by = (k ? 0.912 : 0.953) + lift
    const bz = k ? 1.04 - 0.128 * x * x : bottom + 0.086 * x * x
    return [
      bx * (1 - t) + r[0] * t,
      by * (1 - t) + r[1] * t + 0.029 * Math.sin(t * Math.PI),
      bz * (1 - t) + r[2] * t,
    ]
  }
  surface(paint, 14, 10, roof)
  for (const k of [0, 1]) {
    surface(glass, 12, 5, (u, t) => windowPoint(u, t, k))
    for (const t of [0, 1]) {
      const lip: P[] = []
      for (let j = 0; j <= 7; j++) lip.push(windowPoint(j / 7, t, k))
      tube(t === 1 ? paint : black, lip, t === 1 ? 0.023 : 0.018)
    }
  }
  for (const side of [0, 1]) {
    const sideGlass = (u: number, t: number): P => {
      const a = windowPoint(side, t, 0),
        b = windowPoint(side, t, 1)
      return [
        a[0] + (b[0] - a[0]) * u + (side * 2 - 1) * 0.03 * Math.sin(u * Math.PI),
        a[1] + (b[1] - a[1]) * u + 0.038 * t * Math.sin(u * Math.PI),
        a[2] + (b[2] - a[2]) * u,
      ]
    }
    surface(glass, 10, 5, sideGlass)
    for (const u of [0, 0.45, 1]) {
      tube(
        u === 0.45 ? black : paint,
        [sideGlass(u, 0), sideGlass(u, 0.5), sideGlass(u, 1)],
        u === 0 ? 0.07 : 0.039,
      )
    }
    for (const t of [0, 1]) {
      tube(t ? paint : alloy, [sideGlass(0, t), sideGlass(0.5, t), sideGlass(1, t)], t ? 0.022 : 0.014)
    }
    if (suv)
      tube(
        trim,
        [
          [0.54 * (side * 2 - 1), height - 0.03, rear],
          [0.54 * (side * 2 - 1), height + 0.044, -0.69],
          [0.54 * (side * 2 - 1), height - 0.03, front],
        ],
        0.021,
      )
  }
  // Front bumper follows the same curvature as the edges of the bonnet.
  surface(paint, 24, 6, (u, t) => {
    const [x, y, z] = edge(last, u * 2 - 1)
    const base = 0.186 + 0.48 * lift
    return [x, base + (y - base) * t, z - 0.008 + 0.008 * Math.sin(Math.PI * t)]
  })
  const fascia = (
    c: number[],
    left: number,
    right: number,
    y: number,
    h: number,
    depth: number,
    slant = 0,
    taper = 0,
  ) => {
    surface(c, 12, 2, (u, t) => {
      const x = (left + (right - left) * u) * (1 + taper * (t - 0.5))
      return [x, y + h * (t - 0.5) + slant * u, nose(x) + depth]
    })
  }
  const lamp = spec.headY
  const w = suv ? 0.386 : coupe ? 0.29 : 0.376
  const bottomGrille = 0.416 + 0.59 * lift
  fascia(trim, -w, w, (lamp + bottomGrille) * 0.5, lamp - bottomGrille + 0.059, 0.012, 0, 0.14)
  fascia(
    black,
    -w + 0.015,
    w - 0.015,
    (lamp + bottomGrille) * 0.5,
    lamp - bottomGrille + 0.027,
    0.017,
    0,
    0.14,
  )
  if (suv) {
    for (let i = -3; i <= 3; i++) fascia(alloy, i * 0.097 - 0.012, i * 0.097 + 0.012, 0.61, 0.245, 0.021)
  } else {
    for (let i = 0; i < 4; i++)
      fascia(trim, -w + 0.03, w - 0.03, bottomGrille + ((lamp - bottomGrille) * (i + 0.5)) / 4, 0.012, 0.022)
  }
  fascia(black, -0.438, 0.438, 0.293 + 0.54 * lift, 0.149, 0.016, 0, -0.17)
  fascia(trim, -0.43, 0.43, 0.234 + 0.54 * lift, 0.012, 0.026)
  fascia([0.695, 0.68, 0.59], -0.222, 0.222, 0.388 + 0.66 * lift, 0.104, 0.046)
  for (let j = 0; j < 9; j++)
    fascia(trim, -0.164 + j * 0.04, -0.144 + j * 0.04, 0.392 + 0.66 * lift, 0.048, 0.049)
  fascia(alloy, -0.041, 0.041, lamp - 0.084, 0.045, 0.032)
  for (const side of [-1, 1]) {
    const slope = coupe ? 0.068 : suv ? 0.009 : 0.043
    fascia(black, side * 0.402, side * 0.845, lamp - slope * 0.5, 0.14, 0.016, slope)
    fascia(trim, side * 0.431, side * 0.81, lamp - slope * 0.5, 0.092, 0.021, slope)
    for (const x of [0.55, 0.682]) {
      const y = lamp + (slope * (x - 0.615)) / 0.443
      const lens = new T.SphereGeometry(1, 12, 6)
      add(
        lens
          .scale(0.057, 0.045, 0.028)
          .rotateY(side * 0.45)
          .translate(x * side, y, nose(x) + 0.034),
        projector,
      )
    }
    fascia(running, side * 0.41, side * 0.844, lamp + 0.057 - slope * 0.5, 0.019, 0.04, slope)
    if (suv) fascia(running, side * 0.8, side * 0.83, lamp - 0.036, 0.147, 0.042)
    if (coupe) fascia(running, side * 0.425, side * 0.711, lamp - 0.085, 0.014, 0.04, slope * 0.72)
    fascia(indicator, side * 0.777, side * 0.852, lamp, 0.087, 0.056, slope)
    box(indicator, side * 0.945, lamp + 0.06, 1.58, 0.027, 0.063, 0.17)
    fascia(black, side * 0.513, side * 0.827, 0.305 + 0.61 * lift, 0.152, 0.014, 0.025, 0.049)
    for (let j = 0; j < 3; j++)
      fascia(trim, side * 0.546, side * 0.786, 0.268 + 0.61 * lift + j * 0.041, 0.014, 0.018, 0.028)
    fascia(trim, side * 0.468, side * 0.866, 0.203 + 0.48 * lift, 0.022, 0.019, 0.016)
  }
  surface(paint, 18, 3, (u, t) => {
    const [x, y, z] = edge(0, u * 2 - 1)
    return [x, 0.2 + (y - 0.2) * t, z]
  })
  // Rear glass, boot shut lines, third brake light and recessed plate.
  // The stop filaments, position lights and dark housings have independent
  // vertex tags but share the original body draw call.
  const lens = spec.tailY,
    span = spec.tailX
  const yPlate = (coupe ? 0.438 : 0.511) + lift
  const badge = suv ? 0.702 + lift : lens + 0.012
  const high = suv ? 0.93 : 0.115
  const [, hy, hz] = windowPoint(0.5, high, 0)
  box(black, 0, hy, hz - 0.012, 0.49, 0.054, 0.055)
  box(centreStop, 0, hy, hz - 0.046, 0.427, 0.032, 0.019)
  if (suv) box(paint, 0, height - 0.034, rear - 0.045, 1.358, 0.044, 0.154)
  if (coupe) {
    box(black, 0, 0.815, -2.183, 1.61, 0.038, 0.128)
    box(paint, 0, 0.844, -2.187, 1.63, 0.036, 0.146)
  }
  for (const x of [-1, 1]) {
    tube(
      black,
      [
        [x * 0.598, 0.362, -2.209],
        [x * 0.646, lens, -2.209],
        [x * 0.68, 0.82 + lift, -2.163],
        [x * 0.702, 0.953 + lift, bottom + 0.069],
      ],
      0.005,
    )
  }
  box(black, 0, 0.36, -2.209, 1.32, 0.009, 0.011)
  box(trim, 0, yPlate + 0.026, -2.212, 0.62, 0.225, 0.02)
  box(black, 0, yPlate, -2.224, 0.566, 0.169, 0.023)
  box([8, yPlate, 0], 0, yPlate, -2.241, 0.495, 0.137, 0.016)
  box(alloy, 0, badge, -2.227, 0.106, 0.035, 0.029)
  box(black, 0, badge, -2.244, 0.044, 0.015, 0.008)
  box(rubber, 0, 0.26, -2.218, 1.537, 0.123, 0.064)
  box(trim, 0, 0.299, -2.253, 1.46, 0.009, 0.01)
  for (const side of [-1, 1]) {
    const xc = span * side
    const width = suv ? 0.247 : coupe ? 0.387 : 0.438
    const h = suv ? 0.228 : coupe ? 0.139 : 0.151
    box(black, xc, lens, -2.217, width + 0.037, h + 0.026, 0.063)
    box([0.2, 0.013, 0.019], xc, lens, -2.248, width, h, 0.013)
    if (coupe) {
      // Three slanting lenses per side, each with a thin running edge.
      for (const i of [-1, 0, 1]) {
        const x = xc + side * i * 0.119
        add(new T.BoxGeometry(0.07, 0.112, 0.018).rotateZ(-side * 0.27).translate(x, lens, -2.263), stop)
        add(
          new T.BoxGeometry(0.021, 0.112, 0.02)
            .rotateZ(-side * 0.27)
            .translate(x + side * 0.038, lens, -2.266),
          tail,
        )
      }
    } else {
      const outside = xc + side * (width / 2 - 0.023)
      box(tail, outside, lens, -2.262, 0.041, h, 0.019)
      box(tail, xc, lens + h / 2 - 0.016, -2.262, width, 0.032, 0.02)
      box(tail, xc + 0.034 * side, lens - h / 2 + 0.014, -2.262, width - 0.068, 0.028, 0.02)
      box(stop, xc - 0.014 * side, lens, -2.263, width - 0.092, h - 0.087, 0.017)
      box(alloy, xc - side * (width / 2 - 0.041), lens - h / 2 + 0.025, -2.261, 0.066, 0.041, 0.017)
    }
    box(indicator, side * (span + width * 0.32), lens + 0.011, -2.282, width * 0.34, 0.047, 0.015)
    box(indicator, side * 0.935, lens + 0.018, -2.01, 0.021, 0.044, 0.135)
    box([0.49, 0.018, 0.009], 0.69 * side, 0.333 + lift * 0.4, -2.222, 0.138, 0.028, 0.02)
    // Chrome sleeves, dark exhaust bores and wraparound side markers.
    add(
      new T.CylinderGeometry(0.055, 0.055, 0.131, 12)
        .rotateX(Math.PI / 2)
        .translate(0.583 * side, 0.216, -2.232),
      alloy,
    )
    add(new T.CircleGeometry(0.043, 12).rotateY(Math.PI).translate(0.583 * side, 0.216, -2.3), black)
    tube(
      tail,
      [
        [0.776 * side, lens + 0.033, -2.242],
        [0.868 * side, lens + 0.049, -2.155],
        [0.935 * side, lens + 0.075, -2.007],
      ],
      0.016,
    )
  }
  return finish()
}
