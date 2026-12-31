// Length includes bumpers. Width is the body envelope, excluding mirrors.
// The asset preparation step scales every mesh uniformly to these lengths.
// Roof heights include rooftop equipment, measured from the scaled models.
export const SEDAN = 0
export const POLICE = 1
export const AMBULANCE = 2
export const TRUCK = 3
export const BUS = 4
export const SEMI = 5
export const isResponder = (shape: number) => shape === POLICE || shape === AMBULANCE
export const fleet = [
  { name: 'Sedan', mass: 1560, length: 4.52, width: 1.9, height: 1.44, heavy: false },
  { name: 'Police', mass: 1840, length: 5.26, width: 1.94, height: 1.86, heavy: false },
  { name: 'Ambulance', mass: 4610, length: 6.52, width: 2.6, height: 2.44, heavy: true },
  { name: 'BoxTruck', mass: 5270, length: 7.42, width: 2.81, height: 3.15, heavy: true },
  { name: 'Bus', mass: 9350, length: 11.86, width: 2.87, height: 3.44, heavy: true },
  { name: 'Semi', mass: 24600, length: 19.36, width: 2.8, height: 3.94, heavy: true },
]
// Keep the parked cruiser inside the guardrail with room for its mirrors.
export const PATROL_OFFSET = 3.63
export const CAR_LENGTH = fleet[SEDAN].length
export const CAR_WIDTH = fleet[SEDAN].width
export const separation = (shape: number, other = SEDAN) => (fleet[shape].length + fleet[other].length) / 2
export const clearance = (shape: number, other = SEDAN) => (fleet[shape].width + fleet[other].width) / 2

// Each stream draws without replacement. Regular cars remain common, but
// there is a limit to how long a drive can go without seeing a rarer vehicle.
const mix = [...Array<number>(10).fill(SEDAN), TRUCK, TRUCK, TRUCK, BUS, BUS, SEMI, POLICE, AMBULANCE]
export class TrafficMix {
  private remaining: number[] = []
  pick(roll: number) {
    if (!this.remaining.length) this.remaining = mix.slice()
    const i = Math.min(Math.floor(roll * this.remaining.length), this.remaining.length - 1)
    const shape = this.remaining[i]
    this.remaining[i] = this.remaining[this.remaining.length - 1]
    this.remaining.pop()
    return shape
  }
}
