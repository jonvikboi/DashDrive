// Test fixture only. Supply explicit wheel input for long endurance tests.
// This file is never imported by the client and never enters either build.
export function wheelInput(s) {
  const v = Math.max(4, Math.abs(s.speed))
  const yaw = s.frame.curve * v - 2.5 * s.heading - ((s.lateral + 1.88) * 1.92) / v
  const lock = Math.min(0.54, (3.27 * 10.7 * (1 - 0.24 * s.events.wet)) / (v * v))
  return Math.max(-1, Math.min(1, Math.atan((2.68 * yaw) / v) / lock))
}
