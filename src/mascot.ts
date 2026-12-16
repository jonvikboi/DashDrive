import * as T from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// A little enamel racing raccoon. Y is up, +Z faces the seats. The two
// meshes are authored about the plinth and the top of the coil respectively.
export type Point = [number, number, number]
export type Finish = [number, number, number, number]

const chrome: Finish = [0.54, 0.58, 0.6, 0.97]
const tyre: Finish = [0.064, 0.065, 0.071, 0.12]
const black: Finish = [0.028, 0.023, 0.021, 0.48]
const cream: Finish = [1, 0.928, 0.76, 0.31]
const orange: Finish = [0.978, 0.249, 0.038, 0.4]
const suit: Finish = [0.07, 0.22, 0.245, 0.22]
const coat: Finish = [0.51, 0.495, 0.463, 0.18]
const ember: Finish = [0.62, 0.16, 0.044, 0.46]

export function sculpt() {
  const parts: T.BufferGeometry[] = []
  const add = (g: T.BufferGeometry, ink: Finish) => {
    g.deleteAttribute('uv')
    if (!g.index) {
      const indexed = mergeVertices(g)
      g.dispose()
      g = indexed
    }
    const t = new Float32Array(4 * g.attributes.position.count)
    for (let i = 0; i < t.length; i += 4) t.set(ink, i)
    g.setAttribute('ink', new T.BufferAttribute(t, 4))
    parts.push(g)
  }
  const oval = (c: Finish, p: Point, size: Point, tilt = 0, segments = 14) =>
    add(
      new T.SphereGeometry(1, segments, Math.ceil(segments * 0.67))
        .scale(...size)
        .rotateZ(tilt)
        .translate(...p),
      c,
    )
  const band = (c: Finish, y: number, h: number, top: number, base = top) =>
    add(new T.CylinderGeometry(top, base, h, 40).translate(0, y, 0), c)
  const cord = (c: Finish, width: number, points: Point[], segments = 12) => {
    const curve = new T.CatmullRomCurve3(points.map(pt => new T.Vector3(...pt)))
    add(new T.TubeGeometry(curve, segments, width, 7), c)
  }
  function finish() {
    const geometry = mergeGeometries(parts)!
    for (const g of parts) g.dispose()
    return geometry
  }
  return { add, oval, band, cord, finish }
}

export function pedestal() {
  const { add, oval, band, cord, finish } = sculpt()
  // Weighted rubber suction foot and a spun metal ring.
  band(tyre, 0.051, 0.102, 0.606, 0.635)
  band(chrome, 0.111, 0.023, 0.594, 0.609)
  band(orange, 0.137, 0.036, 0.575, 0.593)
  band(black, 0.171, 0.043, 0.527, 0.573)
  // Curled, ringed tail, partly hidden behind the suit.
  for (let i = 0; i < 9; i++) {
    const t = i / 8
    const x = -0.19 - 0.45 * Math.sin(t * 2.15)
    const y = 0.336 + 0.524 * t * t
    oval(i % 2 === 0 ? tyre : coat, [x, y, -0.21 + 0.154 * t], [0.154, 0.119, 0.121], -t * 1.1, 10)
  }
  oval(suit, [0, 0.59, 0], [0.32, 0.329, 0.232])
  band(tyre, 0.461, 0.094, 0.299, 0.3)
  add(new T.BoxGeometry(0.102, 0.085, 0.05).translate(0, 0.46, 0.311), chrome)
  for (const side of [-1, 1]) {
    oval(suit, [side * 0.176, 0.361, 0], [0.138, 0.206, 0.153], side * 0.15)
    oval(tyre, [side * 0.205, 0.264, 0.092], [0.152, 0.091, 0.219])
    oval(cream, [side * 0.205, 0.223, 0.096], [0.151, 0.035, 0.213])
    oval(suit, [side * 0.303, 0.68, 0.035], [0.117, 0.192, 0.135], side * 0.41)
    cord(
      cream,
      0.023,
      [
        [side * 0.32, 0.812, 0.04],
        [side * 0.379, 0.736, 0.094],
        [side * 0.405, 0.605, 0.136],
      ],
      6,
    )
    oval(orange, [side * 0.317, 0.634, 0.215], [0.103, 0.089, 0.118])
    oval(black, [side * 0.293, 0.628, 0.344], [0.101, 0.102, 0.099])
    oval(tyre, [side * 0.24, 0.669, 0.409], [0.065, 0.056, 0.056])
    cord(
      cream,
      0.012,
      [
        [side * 0.09, 0.83, 0.168],
        [side * 0.079, 0.74, 0.213],
        [side * 0.075, 0.48, 0.226],
      ],
      5,
    )
  }
  band(ember, 0.858, 0.089, 0.25, 0.265)
  band(orange, 0.896, 0.054, 0.223, 0.25)
  add(new T.TorusGeometry(0.262, 0.032, 7, 32).rotateX(-0.28).translate(0, 0.64, 0.362), tyre)
  for (const angle of [0, Math.PI, -Math.PI / 2]) {
    add(
      new T.BoxGeometry(0.247, 0.039, 0.021)
        .translate(0.12, 0, 0)
        .rotateZ(angle)
        .rotateX(-0.28)
        .translate(0, 0.64, 0.363),
      chrome,
    )
  }
  oval(black, [0, 0.64, 0.383], [0.082, 0.082, 0.05])
  oval(orange, [0, 0.64, 0.43], [0.043, 0.043, 0.017])
  const spring: Point[] = []
  for (let i = 0; i <= 42; i++) {
    const a = (Math.PI * i) / 6
    spring.push([0.107 * Math.sin(a), 0.917 + (0.238 * i) / 42, 0.107 * Math.cos(a)])
  }
  cord(chrome, 0.024, spring, 68)
  return finish()
}

export function helmet() {
  const { add, oval, cord, finish } = sculpt()
  // Negative finish tags mark the painted face, helmet stripes and eye
  // highlights. This keeps the small model independent of external textures.
  oval([0.55, 0.535, 0.51, -1], [0, 0.643, 0.038], [0.773, 0.598, 0.656], 0, 36)
  for (const side of [-1, 1]) {
    // Muzzle, glass eyes and two highlights on each pupil.
    oval(cream, [side * 0.104, 0.471, 0.657], [0.162, 0.135, 0.097], side * 0.09, 18)
    oval([0.16, 0.077, 0.032, 0.63], [side * 0.323, 0.667, 0.625], [0.153, 0.176, 0.082], 0, 24)
    oval([0.009, 0.009, 0.014, 0.87], [side * 0.326, 0.678, 0.659], [0.141, 0.157, 0.081], 0, 22)
    oval([1, 0.993, 0.912, -3], [side * 0.325 - 0.039, 0.75, 0.731], [0.046, 0.047, 0.019], 0, 12)
    oval([0.72, 0.83, 0.94, -3], [side * 0.325 + 0.068, 0.622, 0.73], [0.019, 0.019, 0.011], 0, 8)
    cord(
      black,
      0.012,
      [
        [0, 0.465, 0.757],
        [side * 0.036, 0.436, 0.748],
        [side * 0.092, 0.448, 0.751],
      ],
      7,
    )
    // Dark leather ear pads and silver fasteners.
    oval(tyre, [side * 0.741, 0.746, -0.036], [0.105, 0.309, 0.276], -side * 0.047)
    oval(ember, [side * 0.788, 0.739, 0.012], [0.098, 0.231, 0.211])
    oval(chrome, [side * 0.869, 0.759, 0.056], [0.026, 0.067, 0.066])
  }
  oval(black, [0, 0.551, 0.748], [0.128, 0.083, 0.084], 0, 18)
  oval(chrome, [-0.028, 0.59, 0.816], [0.037, 0.013, 0.008])
  // Open-face helmet with a leather liner and rolled lower edge.
  const dome = new T.SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, Math.PI * 0.517)
  add(dome.scale(0.853, 0.629, 0.767).translate(0, 0.985, -0.025), [0.983, 0.89, 0.691, -2])
  add(
    new T.TorusGeometry(0.827, 0.042, 8, 48)
      .rotateX(Math.PI / 2)
      .scale(1, 1, 0.92)
      .translate(0, 0.95, -0.025),
    black,
  )
  add(
    new T.TorusGeometry(0.844, 0.019, 8, 48)
      .rotateX(Math.PI / 2)
      .scale(1, 1, 0.91)
      .translate(0, 0.999, -0.025),
    chrome,
  )
  for (const side of [-1, 1]) {
    // Round ears protrude through the cap.
    oval(tyre, [side * 0.656, 1.302, -0.033], [0.249, 0.272, 0.169], -side * 0.28, 20)
    oval(coat, [side * 0.661, 1.321, 0.073], [0.192, 0.215, 0.09], -side * 0.28, 16)
    oval([0.239, 0.132, 0.108, 0.1], [side * 0.664, 1.335, 0.115], [0.147, 0.164, 0.065], -side * 0.28, 15)
  }
  return finish()
}
