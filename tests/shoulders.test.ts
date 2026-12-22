import test from 'node:test'
import assert from 'node:assert/strict'
import { Simulation, OUTER_VERGE, idle } from '../src/sim'
import { LANE, RAIL, road } from '../src/route'
import { separation } from '../src/fleet'

function setup() {
  const s = new Simulation()
  s.selectRoute('canyon')
  s.traffic.density = s.outbound.density = 0
  return s
}
function step(s: Simulation, ticks: number) {
  for (let i = 0; i < ticks; i++) s.step(1 / 120, idle())
}
test('the open shoulder extends past the old boundary and forgives brief excursions on either side', () => {
  for (const side of [-1, 1]) {
    const s = setup()
    s.lateral = side * 6.86
    step(s, 300)
    assert.equal(s.lateral, side * 6.86)
    assert.equal(s.signalLost, false)
    s.lateral = side * (OUTER_VERGE + 0.26)
    s.speed = 8
    s.heading = -side * 0.39
    step(s, 180)
    assert.ok(Math.abs(s.lateral) < OUTER_VERGE && s.lateral !== LANE)
    assert.equal(s.signalLost, false)
  }
})

test('sudden camera static masks the return to the same road at any speed', () => {
  for (const v of [0, 12, 38, 78, -9])
    for (const side of [-1, 1]) {
      const s = setup()
      s.speed = v
      s.lateral = side * (OUTER_VERGE + 0.1)
      s.heading = side * (v < 0 ? -0.51 : 0.51)
      s.distance = 271
      s.lights = 1
      s.cycle = false
      s.hour = 6
      const samples = []
      let drops = 0
      for (let tick = 0; tick < 240; tick++) {
        const home = s.lateral === LANE
        const previous = s.signalLost
        step(s, 1)
        if (!home && s.lateral === LANE) assert.ok(previous && s.signalLost)
        if (!previous && s.signalLost) drops++
        samples.push(s.signalLost)
      }
      assert.equal(drops, 1)
      assert.ok(samples.filter(Boolean).length >= 44 && samples.filter(Boolean).length <= 48)
      assert.ok(samples.slice(0, 48).every(v => !v))
      assert.ok(samples[72])
      assert.ok(!samples[101])
      assert.equal(s.signalLost, false)
      assert.equal(s.lateral, LANE)
      assert.equal(s.speed, 0)
      assert.equal(s.route, 'canyon')
      assert.ok(s.distance >= 271)
      assert.equal(s.lights, 1)
      assert.equal(s.hour, 6)
    }
})

test('recovery leaves room for an occupied lane and cancels cleanly on manual reset or road switch', () => {
  const s = setup()
  s.outbound.density = 2
  s.outbound.reset(s.route, 0, 0)
  const car = s.outbound.cars[0]
  Object.assign(car, { s: 0, speed: 0, crashAge: 1, impactVelocity: 0 })
  s.lateral = -7.6
  step(s, 260)
  assert.equal(s.lateral, LANE)
  assert.ok(car.s - s.s > separation(car.shape))
  assert.equal(s.impact, 0)
  s.lateral = 7.6
  step(s, 72)
  assert.ok(s.signalLost)
  s.recover()
  assert.equal(s.signalLost, false)
  s.lateral = -7.6
  step(s, 72)
  assert.ok(s.signalLost)
  s.selectRoute('forest')
  assert.equal(s.signalLost, false)
  assert.equal(s.lateral, LANE)
})

test('a glancing contact on a solid guardrail does not interrupt the signal', () => {
  const s = setup()
  s.selectRoute('coast')
  s.s = 18
  s.frame = road(s.s, s.route)
  s.lateral = -RAIL + 0.91
  s.speed = 9
  s.heading = -0.33
  step(s, 2)
  assert.ok(s.impact > 0 && s.lateral > -RAIL)
  for (let i = 0; i < 240; i++) {
    step(s, 1)
    assert.equal(s.signalLost, false)
  }
})
