import test from 'node:test'
import assert from 'node:assert/strict'
import { idle, PERIOD, Simulation, type Input } from '../src/sim'
import { road, LANE } from '../src/route'
function drive(s: Simulation, ticks: number, input: Partial<Input> = {}) {
  const command = { ...idle(), ...input }
  for (let i = 0; i < ticks; i++) s.step(1 / 120, command)
}
function launch(wet = false) {
  const s = new Simulation()
  s.speed = 17
  s.lateral = LANE
  s.traffic.density = s.outbound.density = 0
  if (wet) s.events.wet = 1
  return s
}
test('the rear tyres progressively let go under load and keep rotating after release', () => {
  for (const steer of [-1, 1]) {
    const s = launch()
    s.holdSpeed()
    const pull = { steer, handbrake: true, gas: 0.4 }
    drive(s, 12, pull)
    assert.equal(s.cruise, false)
    assert.ok(Math.abs(s.slip) < 0.01 && !s.drifting)
    drive(s, 16, pull)
    const early = s.slip * steer
    assert.ok(early > 0.01 && early < 0.06)
    drive(s, 14, pull)
    const initial = s.slip * steer
    assert.ok(initial > early * 2 && initial < 0.16)
    assert.ok(Math.abs(s.lateral - LANE) < 0.65)
    drive(s, 18, { steer, gas: 0.4 })
    assert.ok(s.drifting && s.slip * steer > initial + 0.055)
    assert.ok(s.speed > 14)
    assert.equal(s.handbrake, false)
    assert.equal(s.impact, 0)
    s.recover()
    drive(s, 20)
    assert.equal(s.slip, 0)
  }
})
test('the first forest corner can be taken sideways and caught with the steering released', () => {
  const s = launch()
  drive(s, 37, { steer: -1, handbrake: true, gas: 0.4 })
  drive(s, 8, { steer: -1, gas: 0.4 })
  assert.ok(s.slip < -0.1)
  drive(s, 104, { gas: 0.4 })
  assert.ok(!s.drifting && Math.abs(s.slip) < 0.01 && s.impact === 0)
  assert.ok(Math.abs(s.lateral - LANE) < 1.16)
  assert.ok(s.speed > 16)
})
test('wet grip, countersteer, and low-speed rear lock are distinct', () => {
  function slide(wet: boolean, steer: number) {
    const s = launch(wet)
    drive(s, 28, { steer: -1, handbrake: true, gas: 0.55 })
    drive(s, 34, { steer, gas: 0.55 })
    return Math.abs(s.slip)
  }
  assert.ok(slide(true, -1) > slide(false, -1))
  assert.ok(slide(true, 1) < slide(true, 0) * 0.65)
  const s = launch()
  s.s = 776
  s.frame = road(s.s)
  drive(s, 300, { handbrake: true })
  assert.equal(s.speed, 0)
  drive(s, 60, { handbrake: true, steer: 1, gas: 1 })
  assert.equal(s.speed, 0)
  assert.equal(s.slip, 0)
})
test('arcade turns in faster and settles earlier without steering for the driver', () => {
  for (const speed of [16, 28, 48, 62]) {
    const a = launch(),
      b = launch()
    b.arcade = false
    for (const s of [a, b]) {
      s.selectRoute('canyon')
      s.speed = speed
      drive(s, 14, { steer: 1 })
    }
    assert.ok(a.yawRate > b.yawRate * 1.35)
    assert.ok(a.yawRate * a.speed < 16)
    for (const s of [a, b]) drive(s, 28)
    assert.ok(a.yawRate < b.yawRate && a.steer < 0.01)
    assert.equal(a.cruise, false)
  }
})
test('a tap does not force a drift, longer pulls build angle and countersteer catches it progressively', () => {
  for (const wet of [false, true]) {
    for (const steer of [-1, 1]) {
      const compare = (hold: number, arcade = true) => {
        const s = launch(wet)
        s.arcade = arcade
        s.selectRoute('canyon')
        drive(s, hold, { steer, handbrake: true, gas: 0.6 })
        drive(s, 60 - hold, { steer, gas: 0.6 })
        return s
      }
      const tap = compare(5),
        short = compare(25),
        long = compare(45),
        classic = compare(45, false)
      assert.ok(Math.abs(tap.slip) < 0.015 && tap.speed > short.speed)
      assert.ok(short.slip * steer > 0.05 && short.slip * steer < long.slip * steer)
      assert.ok(long.slip * steer > 0.18 && Math.abs(long.slip) < 0.39)
      assert.ok(Math.abs(long.slip) > Math.abs(classic.slip))
      const before = long.slip
      drive(long, 8, { steer: -steer, gas: 0.65 })
      assert.ok(long.slip * steer > before * steer * 0.8, 'angular momentum survives the input reversal')
      drive(long, 50, { steer: -steer, gas: 0.65 })
      assert.ok(Math.abs(long.slip) < 0.059)
      assert.equal(long.impact, 0)
    }
  }
})
test('straight handbraking, reversing and recovery cannot arm a delayed drift', () => {
  for (const speed of [-10, 3, 17]) {
    const s = launch()
    s.speed = speed
    drive(s, 8, { handbrake: true, steer: speed === 17 ? 0 : 1 })
    drive(s, 10, { steer: -1 })
    assert.equal(s.slip, 0)
  }
  const s = launch()
  drive(s, 3, { handbrake: true, steer: -1 })
  s.recover()
  s.speed = 16
  drive(s, 25, { steer: 1 })
  assert.equal(s.slip, 0)
})
test('automatic sunrise, NPC night lights and the four manual stops are independent', () => {
  const s = new Simulation()
  s.lights = 1
  assert.deepEqual(PERIOD, ['Midnight', 'Midday', 'Overcast', 'Sunset'])
  for (const h of [0, 1, 2, 18, 19, 23.99]) {
    s.hour = h
    assert.equal(s.sky.trafficLights, 1)
  }
  for (let h = 3.25; h < 17.35; h += 0.05) {
    s.hour = h
    assert.equal(s.sky.trafficLights, 0)
    assert.equal(s.beams, 1)
  }
  s.hour = 2.99
  drive(s, 120)
  assert.ok(s.sky.sunrise > 0.98 && s.sky.trafficLights < 1 && s.sky.trafficLights > 0)
  assert.equal(s.skipTime(), 'Midday')
  assert.equal(s.sky.sunrise, 0)
  assert.equal(s.skipTime(), 'Overcast')
  assert.equal(s.sky.trafficLights, 0)
  assert.equal(s.skipTime(), 'Sunset')
  assert.equal(s.sky.trafficLights, 1)
})
