import test from 'node:test'
import assert from 'node:assert/strict'
import { Oncoming } from '../src/oncoming'
import { clearance, fleet, isResponder, separation } from '../src/fleet'
import { Outbound } from '../src/outbound'
import { hornSign, roadsideSign, oddSignCount } from '../src/signs'
import { wheelInput } from './wheel.mjs'
import { DAY_SECONDS, Encounters, idle, OUTER_VERGE, Simulation } from '../src/sim'
import { gps, LANE, RAIL, START_LANE, point, random, road, timestamp } from '../src/route'
function run(s: Simulation, seconds: number, input: Partial<ReturnType<typeof idle>> = {}) {
  const frame = { ...idle(), ...input }
  for (let k = 0; k < Math.round(seconds * 120); k++) s.step(1 / 120, frame)
}

test('reference fix and wall clock use the expected formats', () => {
  assert.equal(timestamp(new Date(2024, 6, 12, 12, 13, 44)), '2024-07-12 12:13:44')
  assert.equal(gps(point(road(0), START_LANE)), "9°23.236'E,45°36.713'N")
  assert.notEqual(gps(point(road(0), START_LANE)), gps(point(road(42), LANE)))
})
test('no autonomous throttle and no power with ignition off', () => {
  const s = new Simulation()
  run(s, 3)
  assert.equal(s.speed, 0)
  s.ignite()
  run(s, 2, { gas: 1 })
  assert.equal(s.kmh, 0)
  assert.ok(s.rpm < 1)
  // This portion of the road is straight enough for an unsteered launch.
  s.s = 776
  s.frame = road(s.s)
  s.lateral = LANE
  s.ignite()
  run(s, 4.68, { gas: 1 })
  assert.ok(s.kmh >= 100)
  assert.ok(s.gear >= 2)
  assert.ok(s.distance > 50)
})
test('braking, reverse, handbrake and recovery', () => {
  const s = new Simulation()
  // This unsteered exercise crosses the centre line. A random head-on
  // crash during the final launch would test collision braking instead.
  s.traffic.density = 0
  run(s, 2.8, { gas: 1 })
  const before = s.speed
  run(s, 0.45, { brake: 1 })
  assert.ok(s.speed < before && s.speed > 0)
  run(s, 2.5, { brake: 1 })
  assert.ok(s.speed < 0 && s.gear === -1)
  run(s, 3, { handbrake: true })
  assert.equal(Math.abs(s.speed), 0)
  run(s, 1, { gas: 1 })
  assert.ok(s.speed > 0)
  s.recover()
  assert.equal(s.speed, 0)
  assert.equal(s.lateral, LANE)
})
test('left and right steering inputs affect heading and motion', () => {
  const a = new Simulation(),
    b = new Simulation()
  run(a, 1.8, { gas: 1 })
  run(b, 1.8, { gas: 1 })
  run(a, 0.4, { steer: -1 })
  run(b, 0.4, { steer: 1 })
  const original = road(0).yaw
  assert.ok(a.frame.yaw + a.heading < original - 0.1 && b.frame.yaw + b.heading > original + 0.1)
  assert.ok(a.lateral < b.lateral)
  b.traffic.density = b.outbound.density = 0
  const right = { ...idle(), gas: 1, steer: 1 }
  for (let tick = 0; tick < 5 * 120 && !b.signalLost; tick++) b.step(1 / 120, right)
  assert.ok(b.lateral > OUTER_VERGE && b.signalLost)
  run(b, 1)
  assert.equal(b.lateral, LANE)
  assert.equal(b.signalLost, false)
})
test('lights, indicator relay, cancellation, wiper park', () => {
  const s = new Simulation()
  s.lights = 0
  run(s, 0.1, { flash: true })
  assert.equal(s.beams, 2)
  s.signal(-1)
  run(s, 0.4)
  assert.equal(s.beams, 0)
  assert.equal(s.blinking, false)
  run(s, 0.46, { steer: -1 })
  assert.equal(s.blinking, true)
  run(s, 0.4)
  assert.equal(s.indicators, 0)
  s.wipers = 1
  run(s, 0.58)
  assert.ok(s.wipe > 0.95)
  s.wipers = 2
  run(s, 1)
  assert.equal(s.wipe, 0)
})
test('each corner lamp follows the relay independently of the main beams', () => {
  const s = new Simulation()
  s.lights = 0
  s.signal(-1)
  run(s, 1 / 120)
  assert.ok(s.leftLamp > 0 && s.leftLamp < 0.5)
  assert.equal(s.rightLamp, 0)
  run(s, 0.19)
  assert.ok(s.leftLamp > 0.99)
  run(s, 0.23)
  assert.ok(!s.blinking && s.leftLamp > 0 && s.leftLamp < 0.42)
  s.signal(1)
  run(s, 0.24)
  assert.ok(s.leftLamp < 0.003 && s.rightLamp > 0.99)
  s.lights = 2
  s.signal(2)
  run(s, 0.22)
  assert.ok(s.leftLamp > 0.99 && s.rightLamp > 0.99)
  run(s, 0.36)
  assert.ok(s.leftLamp < 0.01 && s.rightLamp < 0.01)
  run(s, 0.32)
  assert.ok(s.leftLamp > 0.99 && s.rightLamp > 0.99)
  s.signal(2)
  run(s, 0.34)
  assert.equal(s.leftLamp + s.rightLamp, 0)
  assert.equal(s.beams, 2)
})
test('the lightbar cycles two patterns independently of headlights and hazards, and cuts the siren when disabled', () => {
  const s = new Simulation()
  const bar = s.police
  s.signal(2)
  assert.equal(bar.active, false)
  bar.toggleSiren()
  assert.equal(bar.siren, false)
  bar.toggle()
  assert.equal(bar.siren, false)
  assert.equal(bar.name, 'Alternate')
  run(s, 0.15)
  assert.ok(bar.red > 0.98 && bar.blue === 0)
  run(s, 0.41)
  assert.ok(bar.blue > 0.98 && bar.red === 0)
  bar.toggleSiren()
  bar.cycle()
  assert.equal(bar.name, 'Double pulse')
  run(s, 0.11)
  assert.ok(bar.red > 0.98 && bar.blue === 0)
  run(s, 0.101)
  assert.equal(bar.red + bar.blue, 0)
  run(s, 0.115)
  assert.ok(bar.red > 0.98 && bar.blue === 0)
  run(s, 0.57)
  assert.ok(bar.blue > 0.98 && bar.red === 0)
  bar.cycle()
  assert.equal(bar.name, 'Alternate')
  assert.equal(bar.siren, true)
  assert.equal(s.beams, 2)
  assert.equal(s.indicators, 2)
  bar.toggle()
  assert.equal(bar.siren, false)
  assert.equal(bar.red + bar.blue, 0)
})
test('water runs down when parked and up at speed, with no abrupt jump during acceleration', () => {
  const s = new Simulation()
  s.events.start(0, 'Thunderstorm')
  s.events.age = 7
  run(s, 1)
  assert.ok(s.runoff > 0.03)
  const start = s.runoff
  s.speed = 25
  run(s, 1 / 120)
  assert.ok(s.runoff < start && start - s.runoff < 0.001)
  run(s, 0.42)
  assert.ok(s.runoff < start - 0.025)
  const wet = s.runoff
  s.events.clear()
  run(s, 0.1)
  assert.equal(s.runoff, wet)
})
test('the sky loops from midnight through midday, overcast and sunset and can be held', () => {
  const s = new Simulation()
  assert.equal(s.sky.day, 0)
  assert.equal(s.skipTime(), 'Midday')
  assert.equal(s.sky.day, 1)
  assert.equal(s.sky.dusk + s.sky.overcast, 0)
  assert.equal(s.skipTime(), 'Overcast')
  assert.equal(s.sky.overcast, 1)
  assert.equal(s.events.rain + s.events.fog, 0)
  assert.equal(s.skipTime(), 'Sunset')
  assert.equal(s.sky.dusk, 1)
  assert.equal(s.skipTime(), 'Midnight')
  s.cycle = false
  run(s, 3)
  assert.equal(s.hour, 0)
  s.cycle = true
  for (const period of [1, 2, 3, 0]) {
    run(s, DAY_SECONDS / 4)
    assert.equal(s.period, period)
    if (period === 2) assert.equal(s.sky.overcast, 1)
  }
  assert.equal(s.sky.day, 0)
  for (let h = 0; h <= 6; h += 0.05) {
    s.hour = h
    assert.equal(s.sky.dusk, 0)
  }
})
test('events require 5–10 minutes in motion, vary and do not accumulate while stopped', () => {
  const e = new Encounters(random(441))
  for (let t = 0; t < 1800; t++) e.step(1, 0, false)
  assert.equal(e.kind, null)
  const seen = new Set()
  for (let i = 0; i < 30; i++) {
    const count = Math.ceil(e.next),
      last = e.previous
    assert.ok(count >= 300 && count <= 600)
    for (let t = 0; t < count; t++) e.step(1, 0, true)
    assert.ok(e.kind)
    assert.notEqual(e.kind, last)
    seen.add(e.kind)
  }
  assert.equal(seen.size, 4)
})
test('a shower has no lightning and a storm varies flash intervals and parks wipers after clearing', () => {
  const s = new Simulation()
  s.events = new Encounters(random(817))
  s.events.start(0, 'Rain shower')
  run(s, 34)
  assert.ok(s.events.rain > 0.24 && s.events.rain < 0.66)
  assert.equal(s.events.lightning, 0)
  assert.equal(s.events.strikes, 0)
  s.events.start(0, 'Thunderstorm')
  let last = 0
  const strikes = []
  const noInput = idle()
  for (let i = 0; i < 120 * 126; i++) {
    s.step(1 / 120, noInput)
    if (last !== s.events.strikes) {
      assert.ok(s.events.lightning > 0.6)
      strikes.push(i / 120)
      last = s.events.strikes
    }
  }
  assert.ok(strikes.length >= 4)
  assert.notEqual(strikes[1] - strikes[0], strikes[2] - strikes[1])
  assert.equal(s.wipe, 0)
  assert.equal(s.events.kind, null)
  s.events.clear()
  assert.equal(s.events.rain, 0)
})
test('wet roads, rain and fog', () => {
  const s = new Simulation()
  s.events.start(0, 'Thunderstorm')
  run(s, 12)
  assert.ok(s.events.rain > 0.9 && s.events.wet > 0.55)
  const pos = s.wipe
  run(s, 0.21)
  assert.notEqual(s.wipe, pos)
  s.events.start(0, 'Fog bank')
  run(s, 11)
  assert.ok(s.events.fog > 0.98 && s.events.rain === 0)
})

test('an untouched wheel holds global yaw across a bend in manual drive', () => {
  for (const location of [0, 105, 195, 779]) {
    const s = new Simulation()
    s.s = location
    s.frame = road(location)
    s.lateral = LANE
    s.speed = 13
    const yaw = s.frame.yaw
    run(s, 0.97)
    assert.ok(Math.abs(s.frame.yaw + yaw * -1 + s.heading) < 1e-10)
    assert.equal(s.yawRate, 0)
    assert.equal(s.steer, 0)
    if (location === 0) assert.ok(s.lateral > LANE + 0.85)
  }
})

test('cruise steers automatically until a driving input takes over', () => {
  for (const input of [{ steer: 0.37 }, { gas: 1 }, { brake: 1 }, { handbrake: true }]) {
    const s = new Simulation()
    s.speed = 12.5
    s.lateral = LANE
    s.holdSpeed()
    run(s, 2)
    assert.equal(s.cruiseKmh, 45)
    assert.ok(Math.abs(s.kmh - 45) <= 1)
    assert.ok(s.heading + s.frame.yaw < -0.18 && Math.abs(s.lateral - LANE) < 0.1)
    run(s, 1 / 120, input)
    assert.equal(s.cruise, false)
    run(s, 0.6)
    assert.ok(Math.abs(s.steer) < 0.001)
  }
})

test('cruise captures speed with the accelerator held and releases on fresh input', () => {
  for (const pedal of [0.42, 1]) {
    const s = new Simulation()
    s.s = 776
    s.frame = road(s.s)
    s.lateral = LANE
    s.speed = 18
    run(s, 0.18, { gas: pedal })
    const speed = s.kmh
    s.holdSpeed()
    run(s, 0.42, { gas: pedal })
    assert.ok(s.cruise)
    assert.equal(s.cruiseKmh, speed)
    if (pedal === 1) run(s, 0.1)
    run(s, 1 / 120, { gas: 1 })
    assert.equal(s.cruise, false)
  }
})
test('cruise can drive an entire day without touching the wheel', () => {
  for (const target of [60, 140]) {
    const s = new Simulation()
    s.traffic = new Oncoming(random(22))
    s.outbound = new Outbound(random(222))
    s.traffic.density = 3
    s.events = new Encounters(random(114))
    s.sensitivity = target === 60 ? 0.45 : 1.55
    if (target > 60) {
      s.s = 776
      s.frame = road(s.s)
      s.speed = target / 3.6
      s.lateral = LANE
    }
    s.holdSpeed()
    s.events.start(s.s, 'Thunderstorm')
    let offset = 0,
      minimum = Infinity
    const input = idle()
    for (let i = 0; i < DAY_SECONDS * 120; i++) {
      s.step(1 / 120, input)
      if (i > 720) {
        offset = Math.max(offset, Math.abs(s.lateral - LANE))
        minimum = Math.min(minimum, s.kmh)
      }
      assert.equal(s.impact, 0)
      assert.ok(s.cruise)
    }
    assert.ok(s.distance > 17500 && s.traffic.passes > 42 && offset < 0.45)
    if (target === 140) assert.ok(minimum < 95 && s.peak > 130)
  }
})

test('opposing traffic runs alongside a storm, stays on its side and respects the Off setting', () => {
  const s = new Simulation()
  s.traffic = new Oncoming(random(77))
  s.traffic.density = 3
  s.events.start(0, 'Thunderstorm')
  let pairs = 0,
    closest = 1e5
  const shapes = new Set(),
    paints = new Set()
  for (let i = 0; i < 900; i++) {
    run(s, 0.1)
    assert.equal(s.events.kind, 'Thunderstorm')
    const cars = s.traffic.cars
    if (cars.length === 2) {
      pairs++
      const [a, b] = cars
      if (cars.some(v => isResponder(v.shape))) {
        assert.ok(
          b.s - a.s >= separation(a.shape, b.shape) ||
            Math.abs(a.lateral - b.lateral) > clearance(a.shape, b.shape),
        )
      } else assert.ok(b.s - a.s > 17)
    }
    for (const car of cars) {
      shapes.add(car.shape)
      paints.add(car.paint)
      assert.ok(car.lane > 1.8 && car.lane < 2.2)
      assert.ok(car.lateral + fleet[car.shape].width / 2 < RAIL)
      assert.ok(car.lateral >= (isResponder(car.shape) ? 0.43 : car.lane - 0.001))
      closest = Math.min(closest, Math.abs(car.s))
    }
  }
  assert.ok(closest < 1.5 && s.traffic.passes >= 5 && pairs > 0)
  assert.ok(shapes.size >= 3)
  assert.ok(paints.size > 2)
  assert.equal(s.impact, 0)
  s.traffic.density = 0
  run(s, 30)
  assert.equal(s.traffic.cars.length, 0)
})

test('oncoming cars go around a roadside stop, and only hit a driver in their path', () => {
  const t = new Oncoming(random(49))
  t.step(3, 0, 0, null)
  const v = t.cars[0]
  t.step(0.1, 0, 0, v.s)
  assert.ok(v.lateral < 1.2)
  const s = new Simulation()
  s.traffic = t
  s.speed = 18
  s.lateral = 1.81
  v.s = (separation(v.shape) + 0.5) / s.frame.len
  run(s, 0.06)
  assert.ok(s.impact > 0.7 && s.speed < 10)
  assert.ok(
    Math.abs(s.lateral - 1.81) < 0.04,
    'a head-on contact must not return the player to the left lane',
  )
  assert.ok(v.speed > 0 && Math.abs(s.speed) > 0)
  assert.ok(v.crashAge !== undefined)
})

test('every sign has a stable, unique reading within a complete set', () => {
  const seen = new Set()
  for (let i = -oddSignCount; i < oddSignCount; i++) {
    const marker = roadsideSign(92 + 448 * i)
    assert.deepEqual(roadsideSign(marker.s), marker)
    assert.equal(marker.s % 2 === 0, true)
    assert.equal(Math.abs(marker.side), 1)
    if (i >= 0) seen.add(marker.index)
  }
  assert.equal(seen.size, 8)
})

test('the horn warning only answers a honk close to its sign', () => {
  const s = new Simulation()
  run(s, 0.12, { horn: true })
  run(s, 1.28)
  assert.equal(s.reply, 0)
  s.s = roadsideSign(92 + 448 * hornSign).s - 23
  s.frame = road(s.s)
  run(s, 0.12, { horn: true })
  assert.equal(s.reply, 0)
  run(s, 1.28)
  assert.ok(s.reply > 0.95)
  run(s, 0.46)
  assert.equal(s.reply, 0)
  run(s, 0.3)
  assert.ok(s.reply > 0.78)
  run(s, 1)
  assert.equal(s.reply, 0)
})
test('a test wheel can negotiate a full day with traffic and weather', () => {
  const s = new Simulation()
  s.traffic = new Oncoming(random(22))
  s.outbound = new Outbound(random(222))
  s.events = new Encounters(random(114))
  const input = idle()
  let offset = 0
  for (let i = 0; i < DAY_SECONDS * 120; i++) {
    input.steer = wheelInput(s)
    // This driver has to lift and brake behind buses and at marked humps.
    const lead = s.outbound.cars.find(car => car.s > s.s)
    const pace = lead ? Math.min(18.6, lead.speed + 0.65 * (lead.s - s.s - 20)) : 18.6
    input.gas = Math.max(0, Math.min(1, (pace - s.speed) * 0.32))
    input.brake = Math.max(0, Math.min(1, (s.speed - pace) * 0.32))
    s.step(1 / 120, input)
    offset = Math.max(offset, Math.abs(s.lateral - LANE))
    assert.equal(s.impact, 0)
  }
  console.log(
    'Test wheel',
    s.distance.toFixed(1),
    'm, max offset',
    offset.toFixed(3),
    'm, passes',
    s.traffic.passes,
  )
  assert.ok(!s.cruise && s.distance > 17500 && s.traffic.passes > 25 && offset < 1.2)
})
test('road surface stays continuous across 256 m origin shifts in both directions', () => {
  for (const s of [-512, -256, 0, 256, 512, 2048, 98304, 9830400]) {
    const a = point(road(s - 0.001), 3),
      b = point(road(s + 0.001), 3)
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.01)
  }
})
