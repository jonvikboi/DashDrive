import * as T from 'three'
import type { Uniforms } from './assets'
import type { Vehicle } from './vehicle'
import { AMBULANCE } from './fleet'
import { smooth } from './route'

// Seconds on the simulation clock, so every lens, reflection and light pool
// stays in phase across pauses and across traffic-slot changes.
function pulse(t: number, start: number, width: number) {
  return smooth(start, start + 0.019, t) * (1 - smooth(start + width - 0.033, start + width, t))
}

export function responsePattern(ambulance: boolean, seconds: number) {
  if (ambulance) {
    const t = seconds % 1.56
    const bank = (s: number) => pulse(s, 0, 0.2) + pulse(s, 0.255, 0.21)
    return [
      bank(t) + pulse(t, 1.16, 0.24),
      bank(t - 0.54) + pulse(t, 1.16, 0.24),
      pulse(t, 0.48, 0.117) + pulse(t, 1.032, 0.11),
      pulse(t, 0.12, 0.31) + pulse(t, 0.89, 0.31),
    ]
  }
  const t = seconds % 1.68
  const bank = (s: number) => pulse(s, 0, 0.142) + pulse(s, 0.202, 0.153) + pulse(s, 0.84, 0.366)
  return [bank(t), bank(t - 0.42), pulse(t, 0.358, 0.088) + pulse(t, 0.775, 0.095), 0]
}

const lamp = new T.Vector3()
const nearest = new Float32Array(2)

// Only the two nearest lightbars need full environmental lighting. More
// distant units still flash on the vehicle and feed the normal bloom pass.
export function emergencyLights(
  u: Uniforms,
  car: T.Group,
  rig: Vehicle,
  shape: number,
  tint: number,
  outgoing: boolean,
  camera: T.PerspectiveCamera,
  response: T.Vector4,
) {
  const bar = outgoing && rig.rearBar ? rig.rearBar : rig.bar
  if (!bar) return
  const ambulance = shape === AMBULANCE
  response.fromArray(responsePattern(ambulance, u.uTime.value + tint * 3.17))
  const distance = camera.position.distanceTo(car.position)
  // Ambulance scene lights face forward and to the sides. Only amber and
  // red/blue banks face backwards, including when the vehicle is stopped.
  const white = outgoing && ambulance ? 0 : response.z
  const amber = outgoing && ambulance ? response.w * 0.52 : 0
  if (distance > 128 || response.x + response.y + white + amber < 0.001) return
  let slot = u.uResponders.value / 2
  if (slot === 2) {
    slot = nearest[0] > nearest[1] ? 0 : 1
    if (distance >= nearest[slot]) return
  } else u.uResponders.value += 2
  nearest[slot] = distance
  const day = u.uDay.value
  const fade = 1 - smooth(64, 128, distance)
  for (let side = 0; side < 2; side++) {
    const j = 2 * slot + side
    const red = side ? 0 : response.x,
      blue = side ? response.y : 0
    u.uStrobes.value[j].set(
      red + 0.016 * blue + 0.47 * white + amber,
      0.017 * red + 0.122 * blue + 0.54 * white + 0.24 * amber,
      0.028 * red + blue + 0.63 * white + 0.012 * amber,
    )
    lamp
      .set((side ? 1 : -1) * bar[0], bar[1], bar[2])
      .applyQuaternion(car.quaternion)
      .add(car.position)
    u.uBars.value[j].set(lamp.x, lamp.y, lamp.z, fade * (1 - 0.89 * day))
    const lens = u.uBarLenses.value[j]
    lamp.applyMatrix4(camera.matrixWorldInverse)
    const z = -lamp.z
    if (z < 0.35) {
      lens.set(0, 0, 0, 0)
      continue
    }
    lamp.applyMatrix4(camera.projectionMatrix)
    const glare = fade * (1 - 0.72 * day) * (1 - 0.69 * smooth(9, 77, z))
    lens.set(0.5 + 0.5 * lamp.x, 0.5 + 0.5 * lamp.y, 1 / z, glare)
  }
}
