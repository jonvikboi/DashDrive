import { clamp } from './route'
import type { Simulation } from './sim'

// The side coils of the pinball figure are shorter and carry less mass
// than the neck. Their free ends respond to both roll and fore-aft force.
export class ArmSpring {
  roll = 0
  yaw = 0
  lift = 0
  swing = 0
  constructor(readonly side: number) {}
  reset() {
    this.roll = this.yaw = this.lift = this.swing = 0
  }
  step(dt: number, roll: number, pitch: number, bump: number) {
    const rate = 342 + this.side * 31
    const tilt = clamp(roll * 0.49 + this.side * bump, -0.176, 0.176)
    const sweep = clamp(-this.side * pitch * 0.575, -0.162, 0.162)
    this.lift += dt * (rate * (tilt - this.roll) - 6.95 * this.lift)
    this.swing += dt * ((rate + 69) * (sweep - this.yaw) - 7.45 * this.swing)
    this.roll = clamp(this.roll + dt * this.lift, -0.228, 0.228)
    this.yaw = clamp(this.yaw + dt * this.swing, -0.216, 0.216)
  }
}

// Angular deflection of the head on its short coil, in cabin space. Run at
// the suspension's fixed timestep so dropped frames don't excite the spring.
export class Bobble {
  readonly arms = [new ArmSpring(-1), new ArmSpring(1)]
  roll = 0
  pitch = 0
  yaw = 0
  private vx = 0
  private vy = 0
  private vz = 0
  reset() {
    this.roll = this.pitch = this.yaw = this.vx = this.vy = this.vz = 0
    for (const arm of this.arms) arm.reset()
  }
  tap(direction: number) {
    // A tap adds angular velocity. The same springs that react to the car
    // then bring the figure back to rest, even when the engine is off.
    this.vx = clamp(this.vx + 2.8, -5, 5)
    this.vy = clamp(this.vy + direction * 1.7, -3, 3)
    this.vz = clamp(this.vz + direction * 5.4, -6.8, 6.8)
    for (const arm of this.arms) {
      arm.lift = clamp(arm.lift + direction * arm.side * 3.1, -4.5, 4.5)
      arm.swing = clamp(arm.swing + arm.side * 1.8, -4, 4)
    }
  }
  step(dt: number, s: Simulation) {
    const t = s.time
    const travel = s.distance
    const road = s.chassis.traction * Math.min(1, Math.abs(s.speed) / 14) * (0.019 + s.roughness * 0.081)
    const rattle = road * (Math.sin(travel * 0.59) + 0.47 * Math.sin(travel * 1.63))
    const vibration = s.ignition ? 0.009 * Math.sin(42 * t) + 0.002 * Math.sin(9 * t) : 0
    const roll =
      0.255 * s.sideG +
      0.19 * s.slip +
      0.45 * s.roll +
      s.suspension.roll * 3 +
      rattle +
      s.shake * Math.sin(25 * t)
    const pitch =
      0.025 * s.accel +
      0.4 * s.pitch +
      s.suspension.pitch * 3 +
      s.suspension.velocity * 0.17 +
      vibration +
      s.shake * 0.69 +
      0.81 * rattle
    const yaw = 0.16 * s.yawRate + 0.18 * s.slip + this.vz * 0.016
    const bump = 1.4 * rattle + s.suspension.velocity * 0.14 + vibration * 0.6 + s.shake * Math.cos(31 * t)
    for (const arm of this.arms) arm.step(dt, roll, pitch, bump)
    this.vz += dt * (147 * (clamp(roll, -0.37, 0.37) - this.roll) - 5.35 * this.vz)
    this.vx += dt * (176 * (clamp(pitch, -0.33, 0.33) - this.pitch) - 5.9 * this.vx)
    this.vy += dt * (105 * (yaw - this.yaw) - 5.1 * this.vy)
    this.roll = clamp(this.roll + dt * this.vz, -0.48, 0.48)
    this.pitch = clamp(this.pitch + dt * this.vx, -0.42, 0.42)
    this.yaw = clamp(this.yaw + dt * this.vy, -0.32, 0.32)
  }
}
