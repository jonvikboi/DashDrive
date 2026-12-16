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
  s.traffic.density = 0
  if (wet) s.events.wet = 1
  return s
}
test('a short handbrake pull rotates the car without redirecting momentum or cancelling forward speed', () => {
  for (const steer of [-1, 1]) {
    const s = launch()
    s.holdSpeed()
    drive(s, 28, { steer, handbrake: true, gas: 0.4 })
    assert.equal(s.cruise, false)
    assert.ok(s.slip * steer > 0.18 && s.slip * steer < 0.46)
    assert.ok(Math.abs(s.lateral - LANE) < 0.3)
    const initial = s.slip
    drive(s, 20, { steer, gas: 0.4 })
    assert.ok(s.drifting && Math.abs(s.slip) > Math.abs(initial))
    assert.ok(s.speed > 15)
    assert.equal(s.handbrake, false)
    assert.equal(s.impact, 0)
    s.recover()
    drive(s, 20)
    assert.equal(s.slip, 0)
  }
})
test('the first forest corner can be taken sideways and caught with the steering released', () => {
  const s = launch()
  drive(s, 28, { steer: -1, handbrake: true, gas: 0.4 })
  drive(s, 20, { steer: -1, gas: 0.4 })
  assert.ok(s.slip < -0.25)
  drive(s, 76, { gas: 0.4 })
  assert.ok(!s.drifting && Math.abs(s.slip) < 0.01 && s.impact === 0)
  assert.ok(Math.abs(s.lateral - LANE) < 0.4)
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
test('a quick tap starts a controlled slide and opposite lock catches it on both surfaces', () => {
  for (const wet of [false, true]) {
    for (const steer of [-1, 1]) {
      const slide = launch(wet),
        classic = launch(wet)
      classic.arcade = false
      for (const s of [slide, classic]) {
        s.selectRoute('canyon')
        drive(s, 5, { steer, handbrake: true, gas: 0.65 })
        drive(s, 38, { steer, gas: 0.65 })
      }
      assert.ok(slide.slip * steer > 0.3 && Math.abs(slide.slip) < 0.48)
      assert.ok(Math.abs(slide.slip) > Math.abs(classic.slip) * 1.8)
      assert.ok(slide.speed > 16.5)
      drive(slide, 24, { steer: -steer, gas: 0.65 })
      assert.ok(Math.abs(slide.slip) < 0.055)
      assert.equal(slide.impact, 0)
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
