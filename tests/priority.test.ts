import assert from 'node:assert/strict'
import test from 'node:test'
import { Oncoming, type Arrival } from '../src/oncoming'
import { Outbound } from '../src/outbound'
import { LANE, random, RAIL } from '../src/route'
import { AMBULANCE, POLICE, fleet, separation, clearance, isResponder } from '../src/fleet'

const dt = 1 / 120
const vehicle = (shape: number, s: number, lane: number, speed: number) => ({
  shape,
  s,
  lane,
  lateral: lane,
  paint: 0,
  tint: 0.25,
  speed,
  freeSpeed: speed,
})

test('civilian traffic yields, lets the entire responder pass, then rejoins in both directions', () => {
  for (const incoming of [true, false])
    for (const shape of [POLICE, AMBULANCE])
      for (const [i, spec] of fleet.entries()) {
        if (isResponder(i)) continue
        const side = incoming ? 1 : -1
        const lane = -side * LANE
        const unit = vehicle(shape, 120, lane, 27)
        const lead = vehicle(i, 120 - 38 * side, lane, 17)
        const on = new Oncoming(random(14)),
          out = new Outbound(random(11))
        const cars: Arrival[] = [lead, unit]
        on.cars = cars
        if (!incoming) {
          out.cars = cars.map(v => ({ ...out.cars[0], ...v, target: v.speed }))
          ;[cars[0], cars[1]] = out.cars
        }
        const [civilian, responder] = cars
        let alongside = false,
          braking = false
        for (let j = 0; j < 1200; j++) {
          if (incoming) on.step(dt, -130, 0, null, 'canyon')
          else out.step(dt, 100, lane, 20, 0, 'canyon')
          assert.ok(Math.abs(civilian.lateral) + spec.width / 2 < RAIL)
          if ('brake' in civilian && Number(civilian.brake) > 0.6) braking = true
          if (Math.abs(responder.s - civilian.s) < separation(shape, i)) {
            alongside = true
            assert.ok(side * (civilian.lateral - responder.lateral) > clearance(shape, i), spec.name)
            assert.ok(side * civilian.lateral > 3 && civilian.speed < 16)
          }
        }
        assert.ok(alongside && side * (civilian.s - responder.s) > 10, spec.name)
        assert.ok(Math.abs(civilian.lateral - lane) < 0.03 && civilian.speed > 11)
        if (!incoming) assert.ok(braking)
      }
})

test('opposing drivers make space for a siren and ignore a disabled unit', () => {
  const on = new Oncoming(random(9))
  const sedan = vehicle(0, 110, 1.88, 20)
  const unit: Arrival = vehicle(POLICE, 72, LANE, 24)
  on.cars = [sedan]
  for (let i = 0; i < 180; i++) on.step(dt, 0, 0, null, 'canyon', LANE, 12, 0, [unit])
  assert.ok(sedan.lateral > 3 && sedan.speed < 19)
  unit.crashAge = 1
  for (let i = 0; i < 260; i++) on.step(dt, 0, 0, null, 'canyon', LANE, 12, 0, [unit])
  assert.ok(Math.abs(sedan.lateral - sedan.lane) < 0.01)
})
