// Local +Z is the nose, dimensions are metres. The same measurements
// position axles, lights, smoke, tyre shadows and the collision envelopes.
const car = {
  mass: 1560,
  length: 4.52,
  width: 1.9,
  height: 1.48,
  radius: 0.336,
  front: 1.365,
  rear: -1.45,
  headY: 0.655,
  headX: 0.619,
  tailY: 0.693,
  tailX: 0.606,
  heavy: false,
}
export const TRUCK = 3
export const BUS = 4
export const fleet = [
  car,
  { ...car, mass: 1920, height: 1.688, headY: 0.764, tailY: 0.799, tailX: 0.679 },
  { ...car, mass: 1410, height: 1.335, headY: 0.6, tailY: 0.645, tailX: 0.587 },
  {
    mass: 4840,
    length: 8.16,
    width: 2.46,
    height: 3.5,
    radius: 0.47,
    front: 2.74,
    rear: -1.87,
    headY: 0.786,
    headX: 0.923,
    tailY: 0.683,
    tailX: 0.924,
    heavy: true,
  },
  {
    mass: 9350,
    length: 11.86,
    width: 2.54,
    height: 3.34,
    radius: 0.505,
    front: 3.22,
    rear: -2.85,
    headY: 0.769,
    headX: 0.953,
    tailY: 1.065,
    tailX: 1.086,
    heavy: true,
  },
]
export const CAR_LENGTH = car.length
export const CAR_WIDTH = car.width
export const separation = (shape: number, other = 0) => (fleet[shape].length + fleet[other].length) / 2
export const clearance = (shape: number) => (fleet[shape].width + CAR_WIDTH) / 2

export function pickShape(r: number) {
  return r < 0.79 ? Math.floor((3 * r) / 0.79) : r < 0.915 ? TRUCK : BUS
}
