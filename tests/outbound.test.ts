import test from 'node:test'
import assert from 'node:assert/strict'
import { Outbound, CAR_LENGTH, MAX_OUTBOUND } from '../src/outbound'
import { LANE, random, road } from '../src/route'
import { idle, Simulation } from '../src/sim'
import { fleet, clearance, separation } from '../src/fleet'

const tick = 1 / 120

function start(seed = 42) {
  const s = new Simulation()
  s.traffic.density = 0
  s.outbound = new Outbound(random(seed))
  s.selectRoute('canyon')
  s.cycle = false
  return s
}

test('outbound cars decelerate before switchbacks, then release the brake and regain speed', () => {
  const flow = new Outbound(random(4))
  const car = flow.cars[0]
  let peak = 0,
    low = 100,
    brakingAt = Infinity,
    lit = 0,
    release = false
  for (let n = 0; n < 120 * 11; n++) {
    const speed = car.speed
    flow.step(tick, 0, LANE, 0, 0, 'forest')
    assert.ok(car.speed > 0)
    if (!car.braking && brakingAt === Infinity) peak = Math.max(peak, car.speed)
    if (car.braking) {
      assert.ok(car.speed < speed)
      brakingAt = Math.min(brakingAt, car.s)
    }
    if (car.brake > 0.9) lit += tick
    if (car.s > 75) low = Math.min(low, car.speed)
    if (lit > 0.5 && car.brake < 0.03 && car.speed > low + 0.2) release = true
  }
  assert.ok(brakingAt < 100, 'the tightest part of this bend is at 116 m')
  assert.ok(lit > 0.7 && peak > low + 3 && release)
})

test('short changes in planned corner speed cannot flash the brake lamps', () => {
  const flow = new Outbound(random(31))
  const car = flow.cars[0]
  car.nextPlan = 1
  car.target = car.speed - 1.7
  for (let i = 0; i < 12; i++) flow.step(tick, 0, LANE, 0, 0, 'forest')
  assert.ok(car.braking && car.brake > 0.9)
  car.target = car.speed
  for (let i = 0; i < 17; i++) flow.step(tick, 0, LANE, 0, 0, 'forest')
  assert.ok(!car.braking && car.brake > 0.9)
  for (let i = 0; i < 40; i++) flow.step(tick, 0, LANE, 0, 0, 'forest')
  assert.ok(car.brake < 0.015)
})

test('high speed pass clears the entire car and a rear hit never scores a pass', () => {
  const input = idle()
  const passing = start(),
    hit = start()
  passing.speed = hit.speed = 57
  passing.gear = hit.gear = 6
  passing.lateral = 1.86
  const v = passing.outbound.cars[0]
  let impact = false
  for (let i = 0; i < 158; i++) {
    passing.step(tick, input)
    hit.step(tick, input)
    assert.equal(passing.impact, 0)
    if (passing.s < v.s + CAR_LENGTH / passing.frame.len) assert.equal(passing.outbound.overtakes, 0)
    assert.ok(hit.s < hit.outbound.cars[0].s - 4.25)
    if (hit.impact > 0) impact = true
  }
  assert.ok(impact && hit.speed > 6 && hit.speed < 40)
  assert.ok(hit.outbound.cars[0].crashAge !== undefined && hit.outbound.cars[0].speed > hit.speed)
  assert.ok(passing.speed > 50)
  assert.equal(passing.outbound.overtakes, 1)
  assert.equal(hit.outbound.overtakes, 0)
  assert.ok(Math.abs(hit.lateral - LANE) < 1e-8)
})

test('two-way traffic respects separate settings, enters in the mist and remains bounded', () => {
  const counts = []
  for (const density of [1, 2, 3]) {
    const flow = new Outbound(random(180))
    flow.density = density
    const seen = new Set(flow.cars)
    let s = 0
    for (let i = 0; i < 150 * 120; i++) {
      flow.step(tick, s, 1.78, 54, 0.53, 'trip')
      assert.ok(flow.cars.length <= MAX_OUTBOUND)
      let last = -Infinity
      for (const v of flow.cars) {
        if (!seen.has(v)) {
          assert.ok(v.s - s > 210)
          seen.add(v)
        }
        assert.ok(v.s > last + CAR_LENGTH)
        assert.ok(Math.abs(v.lateral - LANE) < 0.2)
        assert.ok(v.brake >= 0 && v.brake <= 1)
        last = v.s
      }
      s += 54 * tick
    }
    counts.push(flow.overtakes)
    flow.density = 0
    flow.step(tick, s, 1.78, 54, 0, 'trip')
    assert.equal(flow.cars.length, 0)
  }
  assert.ok(counts[0] > 3 && counts[2] > counts[1] && counts[1] > counts[0])
  const s = start()
  s.outbound.density = 0
  s.traffic.density = 3
  for (let i = 0; i < 200; i++) s.step(tick, idle())
  assert.ok(s.traffic.cars.length && !s.outbound.cars.length)
})

test('a passed vehicle waits until the player clears its actual width before pulling away', () => {
  for (const [shape, spec] of fleet.entries()) {
    const flow = new Outbound(random(8))
    flow.reset('canyon', 0, 0)
    const car = flow.cars[0]
    car.shape = shape
    let s = car.s + 19
    for (let i = 0; i < 1200; i++) {
      const speed = Math.max(0, 26 - 5 * i * tick)
      s += (tick * speed) / road(s, 'canyon').len
      flow.step(tick, s, LANE, speed, 0, 'canyon')
      assert.ok(car.s <= s - separation(shape) / 1.06, spec.name)
    }
    const edge = car.lateral + clearance(shape)
    for (let i = 0; i < 180; i++) flow.step(tick, s, edge - 0.035, 0, 0, 'canyon')
    assert.ok(car.speed < 0.12 && car.brake > 0.95, spec.name)
    for (let i = 0; i < 180; i++) flow.step(tick, s, edge + 0.035, 0, 0, 'canyon')
    assert.ok(car.speed > 2.5 && car.brake < 0.005, spec.name)
  }
})

test('cruise holds a gap on a wet road and hands the wheel back on the first steering input', () => {
  const s = start(327)
  s.events.start(0, 'Thunderstorm')
  s.holdSpeed()
  s.cruiseKmh = 190
  const car = s.outbound.cars[0]
  const input = idle()
  let close = Infinity
  for (let i = 0; i < 120 * 80; i++) {
    s.step(tick, input)
    assert.ok(s.cruise && !s.impact)
    close = Math.min(close, car.s - s.s)
  }
  assert.ok(close > 11 && close < 40)
  s.step(tick, { ...input, steer: 1 })
  assert.equal(s.cruise, false)
})

test('repeated taps on a parked toy are bounded and decay independently of the car', () => {
  const s = start()
  s.ignition = false
  s.frame.grade = s.frame.bank = 0
  const toy = s.bobble
  for (let i = 0; i < 720; i++) {
    if (i < 140) toy.tap(i < 70 ? 1 : -1)
    toy.step(tick, s)
    assert.ok(Math.abs(toy.roll) <= 0.48 && Math.abs(toy.pitch) <= 0.42)
    assert.ok(toy.arms.every(a => Math.abs(a.roll) <= 0.228 && Math.abs(a.yaw) <= 0.216))
  }
  assert.ok(Math.abs(toy.pitch) + Math.abs(toy.roll) < 0.001)
  assert.equal(s.speed, 0)
})

test('dashboard spring reacts to both axes, settles at rest and resets on recovery', () => {
  const s = start()
  s.ignition = false
  s.frame = road(0, 'canyon')
  s.frame.grade = 0
  s.frame.bank = 0
  const b = s.bobble
  s.sideG = 1
  s.accel = 7
  for (let i = 0; i < 32; i++) b.step(tick, s)
  assert.ok(b.roll > 0.26 && b.pitch > 0.17)
  assert.ok(b.arms[0].yaw > 0 && b.arms[1].yaw < 0)
  assert.notEqual(b.arms[0].roll, b.arms[1].roll)
  s.sideG = -1
  s.accel = -10
  for (let i = 0; i < 32; i++) b.step(tick, s)
  assert.ok(b.roll < -0.26 && b.pitch < -0.24)
  s.accel = s.sideG = 0
  for (let i = 0; i < 450; i++) b.step(tick, s)
  assert.ok(Math.abs(b.roll) + Math.abs(b.pitch) + Math.abs(b.yaw) < 0.001)
  assert.ok(b.arms.every(a => Math.abs(a.roll) + Math.abs(a.yaw) < 0.001))
  s.shake = 1
  b.step(tick, s)
  assert.ok(b.pitch > 0)
  s.recover()
  assert.deepEqual([b.roll, b.pitch, b.yaw], [0, 0, 0])
  for (const arm of b.arms) assert.deepEqual([arm.roll, arm.yaw, arm.lift, arm.swing], [0, 0, 0, 0])
})
