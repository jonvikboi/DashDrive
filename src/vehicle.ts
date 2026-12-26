import * as T from 'three'
import { fleet } from './fleet'
import { crossing, rampHeight } from './pavement'
import { point, road, type Route } from './route'

// Coordinates in the prepared GLB are metres, Y up and +Z forward. The axle
// records hold tyre radius, distance along the chassis and track half-width.
type Mount = [number, number, number]
type Rig = {
  axles: Mount[]
  hitch: number
  head: Mount
  tail: Mount
  frontSignal: Mount
  rearSignal: Mount
  bar?: Mount
  rearBar?: Mount
}

export function readFleet(scene: T.Group) {
  return fleet.map(({ name }) => {
    const mesh = scene.getObjectByName(name) as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
    if (!mesh?.material.map || !mesh.geometry.hasAttribute('_rig') || !mesh.userData.axles)
      throw new Error('Missing vehicle rig for ' + name)
    const rig = mesh.userData as Rig
    const hubs = Array.from({ length: 5 }, (_, i) => new T.Vector3(...(rig.axles[i] ?? [0, 0, 0])))
    const map = mesh.material.map
    // Match the game's display-referred asphalt and scenery textures.
    map.colorSpace = T.NoColorSpace
    map.anisotropy = 2
    return { ...rig, geometry: mesh.geometry, map, hubs }
  })
}
export type Vehicle = ReturnType<typeof readFleet>[number]

// Sample the wheels rather than the midpoint. A long tractor can be climbing
// a hump while the trailer is still on the level approach.
const front = new T.Vector3(),
  joint = new T.Vector3(),
  rear = new T.Vector3()
const up = new T.Vector3(),
  axis = new T.Vector3()
const basis = new T.Matrix4()
const trailer = new T.Quaternion(),
  local = new T.Quaternion()

export function placeVehicle(
  car: T.Group,
  rig: Vehicle,
  tow: T.Matrix3,
  s: number,
  d: number,
  outgoing: boolean,
  origin: number,
  route: Route,
) {
  const r = road(s, route)
  const scale = (outgoing ? 1 : -1) / (r.len * (1 - d * r.curve))
  const site = crossing(s)
  const a = rig.axles[0][1]
  const b = rig.axles[1][1]
  if (!rig.hitch) {
    const p = point(r, d)
    car.position.set(p.x, p.y + 0.012, p.z + origin)
    car.rotation.set(Math.atan(r.grade), -r.yaw, r.bank, 'YXZ')
    if (outgoing) car.rotateY(Math.PI)
    const lift = rampHeight(site, s + a * scale, d)
    const slope = (lift - rampHeight(site, s + b * scale, d)) / (a - b)
    car.position.y += lift - slope * a
    if (slope) car.rotateX(-Math.atan(slope))
    tow.identity()
    return
  }

  const sample = (out: T.Vector3, z: number) => {
    const station = s + z * scale
    const p = point(road(station, route), d)
    out.set(p.x, p.y + 0.012 + rampHeight(site, station, d), p.z + origin)
  }
  sample(front, a)
  sample(joint, rig.hitch)
  sample(rear, (rig.axles[3][1] + rig.axles[4][1]) / 2)
  up.set(-r.grade * r.sin - r.bank * r.cos, 1, r.grade * r.cos - r.bank * r.sin)
  car.quaternion.setFromRotationMatrix(basis.lookAt(front, joint, up))
  car.position.copy(joint).addScaledVector(axis.subVectors(front, joint).normalize(), -rig.hitch)
  // Both parts share the same pivot. The shader applies the relative rotation
  // to the trailer, including its lamps, wheels and contact shadow.
  trailer.setFromRotationMatrix(basis.lookAt(joint, rear, up))
  trailer.premultiply(local.copy(car.quaternion).invert())
  tow.setFromMatrix4(basis.makeRotationFromQuaternion(trailer))
}
