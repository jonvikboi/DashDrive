import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { sculpt, type Point, type Finish } from './mascot'
import { random } from './route'

export const neckHeight = 1.507
const graphite: Finish = [0.058, 0.06, 0.074, 0.32]
const leather: Finish = [0.122, 0.123, 0.129, 0.21]
const olive: Finish = [0.324, 0.346, 0.201, 0.37]
const green: Finish = [0.204, 0.224, 0.127, 0.25]
const steel: Finish = [0.54, 0.527, 0.474, 0.76]
const fabric: Finish = [1, 1, 1, 2]
const grey: Finish = [0.377, 0.446, 0.511, 0.17]
const cuff: Finish = [0.305, 0.368, 0.438, 0.14]
const glove: Finish = [0.777, 0.763, 0.721, 0.22]
const webbing: Finish = [0.381, 0.29, 0.161, 0.17]
const ochre: Finish = [0.698, 0.553, 0.204, 0.12]
const boot: Finish = [0.129, 0.112, 0.092, 0.16]
const khaki: Finish = [0.604, 0.481, 0.193, 0.19]
const brass: Finish = [0.689, 0.558, 0.331, 0.76]
const smoke: Finish = [0.063, 0.044, 0.056, 0.99]
const power = (x: number, e: number) => Math.sign(x) * Math.abs(x) ** e
const sq = (x: number) => x * x

function kit() {
  const tools = sculpt()
  function block(color: Finish, p: Point, size: Point, r: number, tilt: Point = [0, 0, 0]) {
    const g = new RoundedBoxGeometry(...size, 1, r)
    g.rotateX(tilt[0])
      .rotateY(tilt[1])
      .rotateZ(tilt[2])
      .translate(...p)
    tools.add(g, color)
  }
  return { ...tools, block }
}

// Parameterised surface with continuous vertex normals. Mirrored patches
// reverse their triangle order, keeping the same outward orientation.
function grid(w: number, h: number, fn: (x: number, y: number) => Point, flip = false) {
  const v = [],
    indices = []
  for (let j = 0; j <= h; j++) {
    for (let i = 0; i <= w; i++) {
      v.push(...fn(i / w, j / h))
      if (i && j) {
        const a = j * (w + 1) + i,
          b = a - 1,
          c = b - w,
          d = c - 1
        if (flip) indices.push(d, b, c, b, a, c)
        else indices.push(d, c, b, b, c, a)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

const headDepth = (x: number, y: number) =>
  0.634 *
  Math.pow(Math.max(0.0001, 1 - Math.abs(x / 0.751) ** 3.65 - Math.abs((y - 0.65) / 0.636) ** 3.65), 1 / 3.65)
export function ghostHead() {
  const { add, block, oval, cord, finish } = kit()
  // Rounded rectangular vinyl head. Duplicate the edge loops so front
  // and rear knit panels can share an atlas without stretching the skull.
  for (const side of [-1, 1]) {
    const shell = grid(
      46,
      36,
      (u, v) => {
        const theta = (u - 0.5) * Math.PI
        const phi = (v - 0.5) * Math.PI
        const a = 2 / 3.65
        const r = power(Math.cos(phi), a)
        return [
          0.751 * r * power(Math.sin(theta), a),
          0.65 + 0.636 * power(Math.sin(phi), a),
          side * 0.634 * r * power(Math.cos(theta), a),
        ]
      },
      side < 0,
    )
    const p = shell.getAttribute('position')
    const n = shell.getAttribute('normal')
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      const normal = new T.Vector3(
        power(x / 0.751, 2.65) / 0.751,
        power((y - 0.65) / 0.636, 2.65) / 0.636,
        power(z / 0.634, 2.65) / 0.634,
      ).normalize()
      n.setXYZ(i, normal.x, normal.y, normal.z)
    }
    add(shell, fabric)
  }
  // A convex wraparound lens with a lifted bridge and separate brow rim.
  function visor(u: number, v: number): Point {
    const t = u * 2 - 1,
      a = Math.abs(t)
    const x = 0.711 * t * (0.933 + 0.067 * v)
    const upper = 0.751 - 0.061 * Math.exp(-sq(t / 0.372)) - 0.064 * a ** 10
    const lower = 0.353 + 0.237 * Math.exp(-sq(t / 0.242)) + 0.059 * a ** 4 + 0.112 * a ** 18
    const y = lower + (upper - lower) * v
    const z = headDepth(x, y) + 0.045 + 0.044 * (1 - a * a) * Math.sin(v * Math.PI)
    return [x, y, z]
  }
  add(grid(56, 10, visor), smoke)
  function line(t: number, extra: number): Point[] {
    return Array.from({ length: 41 }, (_, i) => {
      const [x, y, z] = visor(i / 40, t)
      return [x, y + extra, z + 0.008]
    })
  }
  cord(graphite, 0.028, line(1, 0), 56)
  cord(leather, 0.013, line(0, 0), 50)
  cord(brass, 0.0075, line(1, 0.021), 56)
  cord(
    [0.164, 0.176, 0.212, 0.16],
    0.009,
    Array.from({ length: 39 }, (_, i) => {
      const x = 0.735 * (i / 19 - 1)
      const y = 0.841 + 0.077 * (1 - Math.exp(-sq(x / 0.41))) - 0.095 * (x / 0.735) ** 8
      return [x, y, headDepth(x, y) - 0.001] as Point
    }),
    38,
  )
  for (const side of [-1, 1]) {
    const left = side < 0 ? 0 : 1
    cord(graphite, 0.016, [visor(left, 0), visor(left, 0.3), visor(left, 0.7), visor(left, 1)], 9)
    cord(leather, 0.026, [visor(left, 1), [side * 0.753, 0.653, 0.28], [side * 0.759, 0.627, -0.15]], 12)
    oval(steel, [side * 0.689, 0.643, 0.512], [0.017, 0.013, 0.018])
    // Ear cushions, stepped cups, pivots and folding headset yoke.
    oval(graphite, [side * 0.737, 0.532, -0.012], [0.091, 0.348, 0.289], 0, 24)
    oval(leather, [side * 0.784, 0.538, -0.017], [0.089, 0.336, 0.273], 0, 20)
    block(green, [side * 0.82, 0.538, -0.016], [0.118, 0.571, 0.464], 0.053)
    block(olive, [side * 0.862, 0.553, -0.016], [0.093, 0.539, 0.431], 0.044)
    block(green, [side * 0.909, 0.546, -0.014], [0.024, 0.354, 0.315], 0.012)
    block(olive, [side * 0.929, 0.563, -0.014], [0.023, 0.316, 0.277], 0.011)
    for (const z of [-0.189, 0.163]) {
      cord(
        green,
        0.033,
        [
          [side * 0.779, 0.964, 0],
          [side * 0.877, 0.811, z * 0.87],
          [side * 0.931, 0.568, z],
        ],
        11,
      )
      oval(steel, [side * 0.935, 0.572, z], [0.022, 0.046, 0.044])
    }
    for (let i = 0; i < 3; i++)
      block(green, [side * 0.946, 0.485 + i * 0.063, -0.014], [0.012, 0.023, 0.155], 0.006)
  }
  const arch: Point[] = [
    [-0.858, 0.786, 0],
    [-0.716, 1.094, 0],
    [-0.485, 1.264, 0],
    [0, 1.309, 0],
    [0.485, 1.264, 0],
    [0.716, 1.094, 0],
    [0.858, 0.786, 0],
  ]
  for (const z of [-0.085, 0.085])
    cord(
      green,
      0.032,
      arch.map(([x, y]) => [x, y, z]),
      40,
    )
  cord(olive, 0.053, arch, 40)
  cord(
    graphite,
    0.032,
    [
      [0.859, 0.385, 0.086],
      [0.91, 0.269, 0.257],
      [0.79, 0.162, 0.437],
      [0.684, 0.125, 0.569],
      [0.505, 0.158, 0.635],
    ],
    22,
  )
  block(graphite, [0.493, 0.169, 0.637], [0.178, 0.096, 0.082], 0.039, [0, 0.03, -0.095])
  oval(leather, [0.462, 0.174, 0.649], [0.069, 0.068, 0.064])
  for (let j = 0; j < 3; j++)
    oval(graphite, [0.437 + j * 0.024, 0.173, 0.712], [0.006, 0.018, 0.004], 0.12, 8)
  const result = finish()
  const p = result.getAttribute('position'),
    tag = result.getAttribute('ink')
  for (let i = 0; i < p.count; i++) {
    if (tag.getW(i) < 1.9) continue
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    // Continue the texture down each cheek. Projecting just X would
    // stretch the knit and weathering into streaks behind the ear cups.
    const extent = Math.pow(Math.max(0, 1 - Math.abs((y - 0.65) / 0.636) ** 3.65), 1 / 3.65)
    const arc = (0.66 * x) / 0.751 + 0.34 * Math.sign(x) * (extent - Math.abs(z / 0.634))
    tag.setXY(i, (z >= 0 ? 0.25 : 0.75) + 0.249 * arc, 0.5 + (0.498 * (y - 0.65)) / 0.636)
  }
  return result
}

// One rigid vinyl casting below the neck. Small shapes are integrated
// into the display figure and share a single draw with the plinth.
export function ghostBody() {
  const { add, band, oval, block, cord, finish } = kit()
  band(graphite, 0.04, 0.08, 0.628, 0.654)
  band(brass, 0.09, 0.022, 0.611, 0.628)
  band(leather, 0.12, 0.042, 0.562, 0.61)
  band(green, 0.147, 0.015, 0.535, 0.562)
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2
    block(leather, [0.631 * Math.sin(a), 0.045, 0.631 * Math.cos(a)], [0.025, 0.05, 0.025], 0.004, [
      0,
      a,
      0.42,
    ])
  }
  for (const s of [-1, 1]) {
    block(boot, [s * 0.219, 0.24, 0.036], [0.294, 0.167, 0.378], 0.072, [0, 0.24 * s, 0])
    block(graphite, [s * 0.228, 0.19, 0.053], [0.312, 0.075, 0.419], 0.032, [0, 0.24 * s, 0])
    oval(boot, [s * 0.238, 0.249, 0.134], [0.156, 0.092, 0.146])
    for (let i = 0; i < 3; i++) {
      cord(
        [0.371, 0.333, 0.294, 0.14],
        0.009,
        [
          [s * 0.161, 0.303 + i * 0.013, 0.19 - i * 0.044],
          [s * 0.22, 0.33 + i * 0.013, 0.189 - i * 0.044],
          [s * 0.286, 0.308 + i * 0.013, 0.165 - i * 0.044],
        ],
        5,
      )
    }
    // Cuffed trousers, pockets and utility straps.
    block(ochre, [s * 0.18, 0.582, 0], [0.263, 0.573, 0.305], 0.079, [0, 0, s * 0.114])
    block(khaki, [s * 0.209, 0.374, 0], [0.273, 0.103, 0.315], 0.039, [0, 0, s * 0.114])
    block(ochre, [s * 0.213, 0.372, 0.019], [0.265, 0.074, 0.323], 0.029, [0, 0, s * 0.114])
    oval(ochre, [s * 0.177, 0.555, 0.102], [0.122, 0.12, 0.077])
    block(khaki, [s * 0.29, 0.714, 0], [0.084, 0.196, 0.207], 0.025, [0, 0, s * 0.102])
    block(webbing, [s * 0.315, 0.776, 0], [0.059, 0.064, 0.222], 0.015, [0, 0, s * 0.102])
    for (const y of s < 0 ? [0.535, 0.687] : [0.64, 0.737]) {
      block(leather, [s * (0.18 - 0.108 * (y - 0.58)), y, 0], [0.283, 0.038, 0.329], 0.015, [0, 0, 0.13 * s])
    }
    block(steel, [s * 0.244, s < 0 ? 0.681 : 0.637, 0.164], [0.054, 0.042, 0.016], 0.006, [0, 0, s * 0.153])
  }
  block(ochre, [0, 0.834, 0], [0.527, 0.156, 0.285], 0.07)
  block(grey, [0, 1.158, 0], [0.578, 0.563, 0.371], 0.156)
  block(leather, [0, 0.889, 0], [0.616, 0.11, 0.411], 0.045)
  block(brass, [0, 0.893, 0.211], [0.121, 0.079, 0.026], 0.012)
  block(graphite, [0, 0.894, 0.226], [0.082, 0.047, 0.009], 0.004)
  for (const s of [-1, 1]) {
    block(cuff, [s * 0.115, 1.366, 0.055], [0.225, 0.108, 0.229], 0.038, [0.16, 0, s * 0.32])
    for (const d of [-1, 1]) {
      block(webbing, [s * 0.181, 1.178, d * 0.164], [0.073, 0.38, 0.068], 0.019, [0, 0, -s * 0.048])
      block(webbing, [s * 0.187, 1.363, d * 0.139], [0.073, 0.116, 0.068], 0.019, [-d * 0.666, 0, 0])
    }
    block(webbing, [s * 0.184, 1.399, 0], [0.073, 0.055, 0.256], 0.018)
    block(brass, [s * 0.179, 1.309, 0.2], [0.083, 0.066, 0.018], 0.006)
    block(webbing, [s * 0.179, 1.309, 0.211], [0.055, 0.033, 0.009], 0.004)
    block(webbing, [s * 0.109, 1.059, 0.191], [0.191, 0.155, 0.069], 0.026)
    block([0.44, 0.34, 0.215, 0.21], [s * 0.109, 1.103, 0.216], [0.2, 0.069, 0.045], 0.012)
    oval(brass, [s * 0.106, 1.081, 0.242], [0.014, 0.013, 0.006])
  }
  // Centre seam and ribbed collar.
  block(cuff, [0, 1.285, 0.188], [0.027, 0.233, 0.017], 0.006)
  band(cuff, 1.391, 0.067, 0.149, 0.195)
  const wire: Point[] = []
  for (let i = 0; i <= 40; i++) {
    wire.push([0.089 * Math.sin(i * 0.51), 1.415 + i * 0.0033, 0.089 * Math.cos(i * 0.51)])
  }
  cord(steel, 0.016, wire, 54)
  // Sleeves meet the gloved hands at different heights.
  oval(grey, [-0.336, 1.229, 0.049], [0.136, 0.196, 0.135], -0.537)
  oval(grey, [-0.398, 1.102, 0.157], [0.136, 0.175, 0.134], 0.459)
  oval(grey, [0.335, 1.168, 0.021], [0.134, 0.246, 0.147], 0.135)
  oval(grey, [0.376, 1.013, 0.148], [0.112, 0.162, 0.124], -0.079)
  block(cuff, [-0.33, 1.013, 0.255], [0.196, 0.148, 0.17], 0.046, [-0.2, -0.18, -0.75])
  block(glove, [-0.31, 1.004, 0.3], [0.192, 0.153, 0.138], 0.041, [0, -0.18, -0.638])
  block(cuff, [-0.327, 1.011, 0.372], [0.107, 0.109, 0.018], 0.008, [0.01, 0.14, -0.638])
  block(grey, [-0.327, 1.011, 0.383], [0.082, 0.084, 0.008], 0.003, [0.01, 0.14, -0.638])
  oval(glove, [-0.228, 0.983, 0.316], [0.091, 0.072, 0.077])
  oval(glove, [0.367, 0.886, 0.253], [0.106, 0.105, 0.098])
  oval(glove, [0.344, 0.865, 0.316], [0.094, 0.078, 0.076])
  for (let j = 0; j < 4; j++)
    oval(glove, [0.295 + 0.034 * j, 0.861 - 0.005 * j, 0.39], [0.026, 0.045, 0.03], 0.28, 12)

  // The dark diagonal accessory is a solid, stylised relief on the figure.
  const contour = [
    [-0.628, 0.052],
    [-0.601, 0.135],
    [-0.282, 0.104],
    [-0.254, 0.138],
    [0.204, 0.123],
    [0.256, 0.096],
    [0.445, 0.096],
    [0.465, 0.052],
    [0.675, 0.043],
    [0.675, 0.009],
    [0.457, 0.007],
    [0.43, -0.013],
    [0.11, -0.013],
    [0.089, -0.146],
    [-0.02, -0.164],
    [-0.048, -0.021],
    [-0.146, -0.021],
    [-0.16, 0.035],
    [-0.286, 0.04],
    [-0.352, 0.068],
    [-0.53, 0.053],
    [-0.586, -0.044],
    [-0.638, -0.044],
  ]
  const silhouette = new T.Shape(contour.map(([x, y]) => new T.Vector2(x, y)))
  const raised = new T.ExtrudeGeometry(silhouette, {
    depth: 0.072,
    bevelSegments: 1,
    bevelThickness: 0.01,
    bevelSize: 0.011,
  })
  add(raised.rotateZ(-0.337).translate(0, 1.018, 0.324), graphite)
  block(leather, [0.027, 1.076, 0.406], [0.444, 0.054, 0.011], 0.004, [0, 0, -0.337])
  oval(glove, [-0.158, 1.028, 0.4], [0.041, 0.042, 0.028])
  const rng = random(167)
  // Dry-brushed flecks cluster at the cuffs, boots and front of the casting.
  const speck: Finish = [0.582, 0.531, 0.46, 0.098]
  for (let i = 0; i < 105; i++) {
    const x = (rng() - 0.5) * 0.879,
      y = 0.012 + rng() * 0.073,
      r = 0.002 + rng() ** 3 * 0.013
    oval(speck, [0.943 * x + 0.331 * y, 1.018 + 0.943 * y - 0.331 * x, 0.413], [r, 0.76 * r, 0.003], i, 5)
  }
  for (const s of [-1, 1])
    for (let i = 0; i < 45; i++) {
      const a = (rng() - 0.5) * 1.99,
        b = (rng() - 0.404) * 1.92
      const pt: Point = [
        s * 0.238 + 0.156 * Math.cos(b) * Math.sin(a),
        0.249 + 0.092 * Math.sin(b),
        0.134 + 0.146 * Math.cos(b) * Math.cos(a),
      ]
      const k = 0.004 + rng() ** 2 * 0.019
      oval(speck, pt, [k, k, 0.005], a, 5)
    }
  for (const s of [-1, 1])
    for (let i = 0; i < 23; i++) {
      const y = 0.355 + rng() * 0.095,
        x = s * (0.207 + 0.213 * (rng() - 0.5))
      const k = 0.002 + rng() ** 3 * 0.012
      oval([0.535, 0.433, 0.294, 0.095], [x, y, 0.154 + (y < 0.41 ? 0.021 : 0)], [k, k * 0.79, 0.008], i, 5)
    }
  return finish()
}
