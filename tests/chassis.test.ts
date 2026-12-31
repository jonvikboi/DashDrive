import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GRAVITY } from '../src/chassis'
import { island, wrapAngle } from '../src/island'
import { LANE, point } from '../src/route'
import { Simulation, idle } from '../src/sim'

const dt = 1 / 120
const world = island()

// Aim across a crest on the actual island. No fabricated ramp, launch
// impulse or road-following input is involved.
function approach(speed: number, dirt = false) {
  const s = new Simulation()
  s.selectRoute('island')
  const track = world.tracks[dirt ? 7 : 0],
    start = dirt ? 255 : 2450
  const lane = dirt ? 0 : LANE
  const p = point(world.frame(start, track), lane)
  const target = point(world.frame(start + (dirt ? 138 : 120), track), lane)
  assert.ok(s.teleport(p))
  s.traffic.density = s.outbound.density = 0
  s.outbound.cars.length = s.traffic.cars.length = 0
  s.heading += wrapAngle(Math.atan2(target.x - p.x, p.z - target.z) - s.bearing)
  s.speed = speed
  return s
}

test('tyres stay planted at low speed on the same hill that launches a fast car', () => {
  const s = approach(19)
  const input = idle()
  for (let i = 0; i < 420; i++) {
    s.step(dt, input)
    assert.equal(s.airborne, false)
    assert.ok(Math.abs(s.chassis.offset) < 0.05)
  }
  assert.ok(s.distance > 45)
})

for (const dirt of [false, true])
  test('four-wheel takeoff, gravity and damped touchdown on ' + (dirt ? 'dirt' : 'asphalt'), () => {
    const s = approach(dirt ? 46 : 62, dirt)
    const input = idle()
    let hang = 0,
      maxGap = 0,
      minOffset = 0,
      thump = 0
    while (s.time < 3.2) {
      const flying = s.airborne,
        vy = s.chassis.velocity,
        height = s.pos.y
      s.step(dt, input)
      if (flying && s.airborne) {
        assert.ok(Math.abs(s.chassis.velocity - vy + dt * GRAVITY) < 1e-8)
        assert.ok(Math.abs(s.pos.y - height - (vy - 0.5 * dt * GRAVITY) * dt) < 1e-8)
        assert.equal(s.chassis.traction, 0)
        hang += dt
      }
      if (flying && !s.airborne) thump = Math.max(thump, s.shake)
      maxGap = Math.max(maxGap, s.pos.y - world.height(s.pos))
      minOffset = Math.min(minOffset, s.chassis.offset)
    }
    assert.ok(hang > 0.5 && hang < 2.3)
    assert.ok(maxGap > 0.6 && maxGap < 3.5)
    assert.ok(minOffset < -0.045 && minOffset >= -0.146)
    assert.ok(thump > 0.05 && s.suspension.hits.some(h => h.side === 0))
    assert.ok(!s.airborne && Math.abs(s.chassis.offset) < 0.075)
    assert.ok(!s.signalLost && !s.impact)
  })

test('steering, nitro, throttle and both brakes cannot redirect momentum in midair', () => {
  const coast = approach(62),
    drive = approach(62),
    stop = approach(62)
  const input = idle()
  for (let i = 0; i < 150 && !coast.airborne; i++) for (const s of [coast, drive, stop]) s.step(dt, input)
  assert.ok(coast.airborne)
  for (let i = 0; i < 45; i++) {
    coast.step(dt, input)
    drive.step(dt, { ...input, gas: 1, nitro: true, steer: -1 })
    stop.step(dt, { ...input, brake: 1, handbrake: true, steer: 1 })
    for (const s of [drive, stop]) {
      assert.ok(s.airborne)
      assert.deepEqual(s.pos, coast.pos)
      assert.equal(s.speed, coast.speed)
      assert.equal(s.bearing, coast.bearing)
    }
  }
  assert.ok(drive.steer < -0.5 && stop.steer > 0.5)
})

test('teleport, recovery and road changes clear a jump and its vertical velocity', () => {
  for (const change of ['teleport', 'recover', 'route']) {
    const s = approach(62)
    for (let i = 0; i < 115; i++) s.step(dt, idle())
    assert.ok(s.airborne)
    if (change === 'teleport') assert.ok(s.teleport(world.frame(70)))
    else if (change === 'recover') s.recover()
    else s.selectRoute('coast')
    assert.ok(!s.airborne)
    assert.equal(s.chassis.offset, 0)
    assert.equal(s.chassis.velocity, 0)
    assert.equal(s.chassis.traction, 1)
    assert.equal(s.suspension.hits.length, 0)
  }
})
