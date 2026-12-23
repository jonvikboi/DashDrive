// Seconds on the animation clock. The scene loads in parallel, even if
// the needle is still tucked behind the lettering.
const takeoff = 0.46
const descent = 1.01
const landing = 1.26
export const SWEEP_AT = 1.76

function unit(t: number) {
  return Math.max(0, Math.min(1, t))
}

function ease(t: number) {
  const p = unit(t)
  return p * p * (3 - 2 * p)
}

// Coordinate the jump, landing and instrument spring with one clock.
// X is a fraction of the viewport. Y is in the dial's local design units.
export function launchPose(seconds: number) {
  const run = unit(seconds / takeoff)
  const rush = 1 - (1 - run) ** 2.27
  const glide = ease((seconds - takeoff + 0.16) / (descent - takeoff + 0.26))
  const descentTime = unit((seconds - descent) / (landing - descent))
  const fall = descentTime * descentTime
  const settle = unit((seconds - landing) / 0.35)
  const rebound = (1 - settle) ** 2 * Math.cos(settle * 2.33 * Math.PI)
  const arc = 4 * glide * (1 - glide)
  const jump = 1 - fall
  const emerge = unit((seconds - landing) / (SWEEP_AT - landing))
  const spring = emerge - 1
  // A small overshoot gives the speedometer a visible mechanical stop.
  const gauge = 1 + 2.04 * spring ** 3 + 1.04 * spring ** 2
  return {
    x: -0.926 * (1 - rush) + (-0.035 + 0.043 * glide) * (1 - ease((seconds - descent) / 0.39)),
    y: (111 * (1 - rush) - 8 - 14 * arc) * jump + (126 + 9 * rebound) * fall,
    tilt: (-0.154 + 0.196 * glide) * jump + 0.023 * rebound * fall,
    scale: 0.615 + 0.381 * rush + 0.064 * arc + 0.004 * fall,
    speed: (1 - rush) ** 0.52,
    glint: ease((seconds - 0.39) / 0.84),
    // Slow the flame tips with the rest of the shot at the apex.
    fireTime: seconds - 0.82 * Math.max(0, Math.min(seconds - 0.37, descent - 0.37)),
    impact: Math.sin(settle * Math.PI) * (1 - settle),
    gauge,
    readout: ease((emerge - 0.43) / 0.57),
  }
}
