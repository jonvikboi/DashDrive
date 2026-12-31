import test from 'node:test'
import assert from 'node:assert/strict'
import { idle, type Input, Simulation } from '../src/sim'
import { LANE, road } from '../src/route'

function car() {
  const s = new Simulation()
  s.traffic.density = s.outbound.density = 0
  return s
}

// Return to the same stretch without touching the engine or suspension.
// This isolates the transmission, tyres and drag from bends and traffic.
function drive(s: Simulation, seconds: number, action: Partial<Input>) {
  const command = { ...idle(), ...action }
  for (let i = 0; i < Math.round(seconds * 120); i++) {
    s.s = 0
    s.heading = 0
    s.lateral = LANE
    s.frame = road(0)
    s.step(1 / 120, command)
  }
}

test('nitro includes throttle, takes over from cruise and works while the accelerator is held', () => {
  const boost = car(),
    pedal = car(),
    both = car()
  boost.holdSpeed()
  drive(boost, 1.5, { nitro: true })
  drive(pedal, 1.5, { gas: 1 })
  drive(both, 1.5, { nitro: true, gas: 1 })
  assert.equal(boost.cruise, false)
  assert.ok(boost.boosting)
  assert.equal(boost.speed, both.speed)
  assert.ok(boost.speed > pedal.speed + 4)
})

test('a continuous boost has no fuel limit or cooldown and releasing it preserves momentum', () => {
  const s = car()
  drive(s, 15, { nitro: true })
  assert.ok(s.speed > 103 && s.speed <= 104)
  drive(s, 30, { nitro: true })
  assert.ok(s.nitro > 0.99 && s.speed > 103)
  const top = s.speed
  drive(s, 1 / 120, { gas: 1 })
  assert.ok(s.speed < top && s.speed > top - 0.2)
  drive(s, 0.9, { gas: 1 })
  assert.ok(!s.boosting && s.speed > 82)
  drive(s, 1, { nitro: true })
  assert.ok(s.nitro > 0.99 && s.speed > 102)
})

test('nitro cannot drive against a brake, a reversing car or a stopped engine', () => {
  for (const input of [{ handbrake: true }, { brake: 1 }]) {
    const s = car()
    s.speed = 25
    drive(s, 0.5, { ...input, nitro: true })
    assert.ok(!s.boosting && s.speed < 23)
  }
  const s = car()
  s.speed = -9
  drive(s, 0.2, { nitro: true })
  assert.ok(!s.boosting && s.speed < 0)
  s.speed = 0
  s.ignite()
  drive(s, 0.5, { nitro: true })
  assert.equal(s.nitro, 0)
  assert.equal(s.speed, 0)
  s.ignite()
  drive(s, 0.1, { nitro: true })
  assert.equal(s.nitro, 0)
  drive(s, 0.85, { nitro: true })
  assert.ok(s.boosting)
  s.recover()
  assert.equal(s.nitro, 0)
})
