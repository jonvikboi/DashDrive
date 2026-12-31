import type { PerspectiveCamera } from 'three'
import { type Place, distance, wrapAngle } from './island'
import { mix, smooth } from './route'

/** North-up viewport. Scale is CSS pixels per metre, independent of GPU resolution. */
export type MapCamera = { focus: Place; scale: number }
export type Flight = MapCamera & { progress: number }

// Start with the live dashcam pose and projection every frame. A single path,
// sampled backwards on return, also works for a new landing spot after teleport.
export function fly(camera: PerspectiveCamera, target: Flight, viewportHeight: number) {
  const { focus, scale, progress: t } = target
  const eye = camera.position
  const lift = smooth(0, 0.39, t)
  const climb = smooth(0.29, 1, t)
  const parallel = smooth(0.41, 0.93, t)
  const north = smooth(0.17, 0.55, t)
  const yaw = wrapAngle(-camera.rotation.y) * (1 - north)
  // First clear the roof vertically. Only then pull back and pitch down
  // so the car enters at the bottom edge, even with a wide portrait lens.
  const back = 7.4 * Math.sin(Math.PI * smooth(0.065, 0.39, t))
  const rise = 35 * lift * (0.55 + 0.45 * lift)
  const tilt = -Math.atan2(rise + 0.58, back)
  camera.rotation.set(
    mix(camera.rotation.x, tilt, smooth(0.045, 0.222, t)),
    -yaw,
    camera.rotation.z * (1 - lift),
    'YXZ',
  )

  // Ease the focal distance logarithmically. If the map was panned far
  // away while zoomed in, gain altitude to travel back across the island.
  const focal = 1 / Math.tan((camera.fov * Math.PI) / 360)
  const end = (viewportHeight * focal) / (2 * scale)
  const span = end / 35
  const growth = Math.pow(span, climb)
  const pan = Math.abs(span - 1) > 0.001 ? (growth - 1) / (span - 1) : climb
  const detour = Math.max(0, distance(eye, focus) - end * 0.7)
  const height = rise * growth + detour * 2 * pan * (1 - pan)
  eye.x = mix(eye.x, focus.x, pan) - Math.sin(yaw) * back
  eye.z = mix(eye.z, focus.z, pan) + Math.cos(yaw) * back
  // Leave clearance above the tallest ridge even at maximum street zoom.
  const clearance = parallel * Math.max(0, 150 - height)
  eye.y = eye.y * (1 - parallel) + height + clearance

  // Continuously flatten perspective on this camera. At the top w is
  // constant, so every roof, road and hillside projects to its true x,z.
  // Solve the two depth coefficients so near/far still map to -1/+1.
  const m = camera.projectionMatrix.elements
  const near = camera.near + Math.max(0, height - 150) * 0.5
  const far = camera.far + height
  // Counter the extra clearance with focal length. At street zoom this
  // prevents a second, backwards zoom just before the descent starts.
  const perspective = clearance ? ((1 - parallel) * height) / (height + clearance) : 1 - parallel
  const wNear = perspective * near + parallel * height
  const wFar = perspective * far + parallel * height
  const slope = (wFar + wNear) / (far - near)
  m[5] = focal * mix(camera.zoom, 1, smooth(0, 0.4, t))
  m[0] = m[5] / camera.aspect
  m[10] = -slope
  m[11] = -perspective
  m[14] = -wNear - slope * near
  m[15] = height * parallel
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  return height
}
