// Fit working lenses to the existing lamp housings. Coordinates are measurements
// from scene.glb, relative to each chassis centreline. +Z faces down the road.
// Surface IDs are decoded in src/shaders/traffic.frag.
import * as T from 'three'

const HEAD = 3,
  TAIL = 4,
  STOP = 5,
  HAZARD = 6,
  AMBER = 7,
  CLEARANCE = 8
const RED = 10,
  BLUE = 11,
  WHITE = 12,
  WARNING = 13,
  PLATE = 14,
  DESTINATION = 15

export function addLights({ name, position, uv, indices, vertex, scale, longitudinal, height }) {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices.slice())
  const body = new T.Mesh(geometry, new T.MeshBasicMaterial({ side: T.DoubleSide }))
  const ray = new T.Raycaster()
  const anchors = {}
  const at = (x, y, z) => new T.Vector3(x * scale, height(y), longitudinal(z))

  // Subdivide curved lenses and project them onto the textured bumper so a
  // lamp wraps its corner instead of floating in front of the car.
  function lens(kind, x, y, z, w, h, face = 1, fit = false) {
    const side = Math.abs(face) === 2
    const n = side ? new T.Vector3(Math.sign(face), 0, 0) : new T.Vector3(0, 0, face)
    const center = at(x, y, z)
    const columns = fit ? 6 : 1,
      rows = fit ? 3 : 1
    const trailer = +(name === 'Semi' && (kind === AMBER || z < 0))
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= columns; i++) {
        const u = i / columns,
          v = j / rows
        const p = center.clone()
        p[side ? 'z' : 'x'] += (u - 0.5) * w * scale
        p.y += (v - 0.5) * h * scale
        ray.set(p.clone().addScaledVector(n, 0.2), n.clone().negate())
        ray.far = 0.49
        const hit = ray.intersectObject(body, false)[0]
        if (fit && hit) p.copy(hit.point)
        p.addScaledVector(n, 0.006)
        const k = vertex(
          p,
          n,
          kind,
          hit?.uv?.x ?? 0,
          hit?.uv?.y ?? 0,
          Math.round(u * 255),
          trailer,
          Math.round(v * 255),
        )
        if (i && j) indices.push(k - columns - 2, k - columns - 1, k, k - columns - 2, k, k - 1)
        if (
          i === Math.floor(columns / 2) &&
          j === Math.floor(rows / 2) &&
          (kind === HEAD || kind === TAIL || kind === HAZARD)
        ) {
          const key =
            kind === HAZARD ? (face === 1 ? 'frontSignal' : 'rearSignal') : kind === HEAD ? 'head' : 'tail'
          anchors[key] ??= [Math.abs(center.x), center.y, p.z]
        }
      }
  }

  // Each row of small LEDs shares a diffuser and fires as a bank. The hood,
  // back and side surfaces all use the same phase as the corresponding bar.
  function bank(side, x, y, z, w, h, face = 1) {
    lens(side < 0 ? RED : BLUE, side * x, y, z, w, h, face)
  }
  for (const s of [-1, 1]) {
    switch (name) {
      case 'Sedan':
        lens(HEAD, s * 0.296, 1.864, 4.63, 0.154, 0.056, 1, true)
        lens(HAZARD, s * 0.414, 1.867, 4.55, 0.045, 0.048, 1, true)
        lens(TAIL, s * 0.367, 1.949, 2.25, 0.134, 0.066, -1, true)
        lens(HAZARD, s * 0.241, 1.941, 2.24, 0.047, 0.046, -1, true)
        break
      case 'Police':
        lens(HEAD, s * 0.382, 1.875, 4.61, 0.157, 0.065, 1, true)
        lens(HAZARD, s * 0.283, 1.871, 4.61, 0.038, 0.059, 1, true)
        lens(TAIL, s * 0.424, 1.96, 1.86, 0.088, 0.095, -1, true)
        lens(HAZARD, s * 0.425, 1.889, 1.83, 0.072, 0.028, -1, true)
        // Grille pods behind the push bumper, a V-shaped roof rack and
        // rear-facing banks on the straight trailing edge of the lightbar.
        bank(s, 0.163, 1.879, 4.694, 0.056, 0.033)
        for (let i = 0; i < 3; i++) {
          bank(s, 0.094 * (i + 1), 2.386, 3.156 - i * 0.043, 0.084, 0.047)
          bank(s, 0.121 + 0.082 * i, 2.38, 2.897, 0.069, 0.039, -1)
        }
        bank(s, 0.342, 2.384, 2.977, 0.115, 0.042, 2 * s)
        lens(WHITE, s * 0.032, 2.386, 3.191, 0.056, 0.036)
        lens(WHITE, s * 0.041, 2.379, 2.897, 0.061, 0.032, -1)
        break
      case 'Ambulance':
        lens(HEAD, s * 0.389, 1.998, 4.638, 0.111, 0.055, 1, true)
        lens(HAZARD, s * 0.389, 1.913, 4.638, 0.107, 0.037, 1, true)
        lens(TAIL, s * 0.566, 1.819, 1.252, 0.072, 0.056, -1)
        lens(HAZARD, s * 0.607, 1.82, 1.25, 0.039, 0.059, -1)
        for (let i = 0; i < 3; i++) bank(s, 0.139 + 0.092 * i, 2.667, 3.805, 0.085, 0.051)
        lens(WHITE, s * 0.043, 2.667, 3.805, 0.076, 0.053)
        bank(s, 0.553, 2.665, 3.634, 0.103, 0.078)
        bank(s, 0.517, 2.571, 1.273, 0.101, 0.077, -1)
        bank(s, 0.704, 2.665, 3.486, 0.113, 0.083, 2 * s)
        bank(-s, 0.704, 2.665, 1.408, 0.113, 0.083, -2 * s)
        for (const z of [1.834, 2.619]) lens(WHITE, s * 0.712, 2.683, z, 0.104, 0.076, 2 * s)
        lens(STOP, s * 0.053, 2.75, 1.282, 0.05, 0.021, -1)
        lens(WARNING, s * 0.517, 2.75, 1.282, 0.049, 0.021, -1)
        break
      case 'BoxTruck':
        lens(HEAD, s * 0.442, 2.056, 0.68, 0.115, 0.068, 1, true)
        lens(HAZARD, s * 0.485, 2.203, 0.607, 0.054, 0.029)
        lens(TAIL, s * 0.664, 2.208, -3.264, 0.059, 0.047, -1)
        lens(STOP, s * 0.664, 2.3, -3.258, 0.034, 0.097, -1)
        lens(HAZARD, s * 0.664, 2.139, -3.264, 0.051, 0.037, -1)
        for (const x of [0.131, 0.513]) lens(CLEARANCE, s * x, 3.192, -3.265, 0.064, 0.019, -1)
        for (const z of [-3.19, -2.02, -0.73]) lens(AMBER, s * 0.713, 3.191, z, 0.054, 0.02, 2 * s)
        break
      case 'Bus':
        lens(HEAD, s * 0.372, 1.954, 0.755, 0.194, 0.063)
        lens(HAZARD, s * 0.372, 2.026, 0.753, 0.084, 0.032)
        lens(HAZARD, s * 0.468, 2.343, -4.879, 0.063, 0.063, -1)
        lens(TAIL, s * 0.468, 2.237, -4.879, 0.062, 0.062, -1)
        lens(AMBER, s * 0.468, 2.149, -4.874, 0.035, 0.035, -1)
        lens(AMBER, s * 0.372, 2.895, 0.741, 0.078, 0.029)
        lens(CLEARANCE, s * 0.388, 3.013, -4.766, 0.054, 0.038, -1)
        break
      case 'Semi':
        lens(HEAD, s * 0.36, 2.042, 4.644, 0.143, 0.049)
        lens(HAZARD, s * 0.482, 2.174, 4.367, 0.039, 0.036)
        lens(TAIL, s * 0.5, 2.084, -4.414, 0.056, 0.056, -1)
        lens(STOP, s * 0.43, 2.084, -4.414, 0.056, 0.056, -1)
        lens(HAZARD, s * 0.562, 2.088, -4.416, 0.045, 0.045, -1)
        lens(CLEARANCE, s * 0.516, 3.318, -4.414, 0.051, 0.023, -1)
        for (const z of [-4.28, -2.7, -1.3, 0.1, 1.87])
          lens(AMBER, s * 0.585, 2.088, z, 0.06, 0.024, 2 * s, true)
        break
    }
  }
  if (name === 'Sedan') lens(STOP, 0, 2.099, 2.516, 0.225, 0.022, -1)
  if (name === 'Police') {
    anchors.bar = at(0.213, 2.385, 3.13).toArray()
    anchors.rearBar = at(0.204, 2.38, 2.887).toArray()
    lens(STOP, 0, 2.093, 2.248, 0.222, 0.023, -1)
  }
  if (name === 'Ambulance') {
    // Rubber weatherstrip behind the gap between the two closed leaves.
    lens(9, 0, 2.326, 1.273, 0.009, 0.759, -1)
    anchors.bar = at(0.257, 2.676, 3.788).toArray()
    anchors.rearBar = at(0.517, 2.571, 1.266).toArray()
  }
  if (name === 'BoxTruck') lens(CLEARANCE, 0, 3.192, -3.265, 0.064, 0.019, -1)
  if (name === 'Bus') lens(STOP, 0, 2.458, -4.876, 0.106, 0.036, -1)
  // Registration recesses in metres. Keep the sign and plate on the same
  // draw as the body, following the angle of the stamped bumper or trunk.
  function sign(kind, x, y, z, width, height, slope = 0) {
    const face = Math.sign(z)
    const normal = new T.Vector3(0, -slope * face, face).normalize()
    let last
    for (const v of [0, 1])
      for (const u of [0, 1]) {
        const dy = height * (v - 0.5)
        const p = new T.Vector3(x + face * width * (u - 0.5), y + dy, z + slope * dy)
        last = vertex(p, normal, kind, 0, 0, 255 * u, +(name === 'Semi'), 255 * v)
      }
    indices.push(last - 3, last - 2, last, last - 3, last, last - 1)
  }
  if (name === 'Sedan') sign(PLATE, 0, 0.435, -2.231, 0.342, 0.159, -0.11)
  if (name === 'Police') sign(PLATE, 0, 0.775, -2.502, 0.342, 0.15, 0.102)
  if (name === 'Ambulance') sign(PLATE, 0, 0.594, -3.038, 0.348, 0.167)
  if (name === 'BoxTruck') sign(PLATE, 0, 1.33, -3.473, 0.372, 0.174)
  if (name === 'Semi') sign(PLATE, 0, 1.267, -9.661, 0.364, 0.148)
  if (name === 'Bus') {
    sign(PLATE, -0.78, 1.018, -5.846, 0.311, 0.14)
    sign(PLATE, 0, 0.87, 5.855, 0.31, 0.129)
    sign(DESTINATION, 0, 2.895, 5.855, 1.152, 0.156)
  }
  return anchors
}
