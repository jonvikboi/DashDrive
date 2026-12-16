import { Euler, Quaternion } from 'three'

// Portable glTF preview of a single tap. While driving, the car's actual
// acceleration and suspension excite the spring instead.
export function bobblePreview(side = 0) {
  const rotations = [],
    times = []
  for (let i = 0; i <= 120; i++) {
    const t = i / 120
    const f = t * Math.PI * 2
    const decay = (1 - t) ** 3
    const euler = side
      ? new Euler(
          0.081 * decay * Math.sin(9 * f),
          side * 0.14 * decay * Math.sin(10 * f),
          side * 0.199 * decay * Math.sin((11 + side) * f),
          'ZXY',
        )
      : new Euler(
          0.24 * decay * Math.sin(6 * f),
          0.15 * decay * Math.sin(4 * f),
          -0.37 * decay * Math.sin(5 * f),
          'ZXY',
        )
    rotations.push(...new Quaternion().setFromEuler(euler).toArray())
    times.push(t * 4)
  }
  return { rotations, times }
}
