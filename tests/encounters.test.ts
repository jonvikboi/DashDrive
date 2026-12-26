import { test } from 'node:test'
import assert from 'node:assert/strict'
import { idle, Simulation } from '../src/sim'
import { road, random, LANE } from '../src/route'
import { STUD, TRACK, WHEELBASE, Suspension, crossing, rampHeight } from '../src/pavement'
import { fleet, separation, clearance, BUS, TRUCK, PATROL_OFFSET, POLICE } from '../src/fleet'
import { Oncoming, hazards } from '../src/oncoming'
import { Outbound } from '../src/outbound'
import { trafficAudio } from '../src/acoustics'

const dt = 1 / 120
function drive() {
  const s = new Simulation()
  s.traffic = new Oncoming(random(7))
  s.outbound = new Outbound(random(8))
  s.selectRoute('canyon')
  s.cycle = false
  s.traffic.next = 80
  return s
}
const car = (s: number, shape = 0) => ({ s, shape, lateral: 1.9, lane: 1.9, speed: 21, tint: 0.74, paint: 3 })
function run(s: Simulation, n: number, control: Partial<ReturnType<typeof idle>> = {}) {
  const input = { ...idle(), ...control }
  for (let i = 0; i < n; i++) s.step(dt, input)
}

test('swept tyre contacts find a small stud between ticks at top speed, including in reverse', () => {
  for (const direction of [-1, 1]) {
    const s = drive()
    s.lateral = -STUD.inner - TRACK / 2
    s.outbound.density = 0
    s.s = STUD.step - direction * 4
    s.frame = road(s.s, s.route)
    s.speed = direction > 0 ? 81.8 : -14.8
    const speed = Math.abs(s.speed)
    run(s, Math.ceil(8.4 / (speed * dt)))
    const hits = s.suspension.hits
    assert.deepEqual(
      hits.map(h => h.kind),
      ['stud', 'stud'],
    )
    assert.deepEqual(
      hits.map(h => h.side),
      [1, 1],
    )
    assert.deepEqual(
      hits.map(h => h.axle),
      [direction, -direction],
    )
    assert.ok(Math.abs((hits[1].time - hits[0].time) * speed - WHEELBASE) < 0.12)
    assert.ok(Math.abs(s.suspension.roll) > 0)
  }
  const s = drive()
  s.lateral = LANE
  s.outbound.density = 0
  s.speed = 76
  run(s, 85)
  assert.equal(s.suspension.hits.length, 0)
  assert.equal(s.suspension.lift, 0)
})
test('a raised reflector supports a stopped tyre without repeated clicks', () => {
  const suspension = new Suspension()
  const d = STUD.inner + TRACK / 2
  const frame = road(STUD.step - (WHEELBASE * 0.5) / road(12, 'canyon').len, 'canyon')
  for (let i = 0; i < 300; i++) suspension.step(dt, i * dt, 0, frame, d, 0, frame, d, 0)
  assert.equal(suspension.hits.length, 0)
  assert.ok(Math.abs(suspension.lift - STUD.height / 4) < 0.00001)
  assert.ok(suspension.pitch > 0 && suspension.roll < 0)
})
test('humps and short bumps load both axles, settle, and leave drainage room at the edge', () => {
  for (const pos of [0, 768, -768, 1536]) {
    const site = crossing(pos)
    assert.equal(rampHeight(site, site.s, LANE), site.profile.height)
    assert.equal(rampHeight(site, site.s, 3.75), 0)
    assert.ok(rampHeight(site, site.s + site.profile.half, 0) < 1e-9)
    assert.equal(site.s % STUD.step === 6 || site.s % STUD.step === -6, true)
    const sus = new Suspension()
    let offset = -5.4,
      peak = 0,
      angle = 0
    for (let i = 0; i < 370; i++) {
      const from = road(site.s + offset)
      const v = offset < 5.4 ? 26 : 0
      offset += (v * dt) / from.len
      sus.step(dt, i * dt, v, from, LANE, 0, road(site.s + offset), LANE, 0)
      peak = Math.max(peak, sus.lift)
      angle = Math.max(angle, Math.abs(sus.pitch))
    }
    assert.equal(sus.hits.length, 4)
    assert.ok(sus.hits.every(h => h.kind === site.profile.kind))
    assert.ok(peak > 0.025 && peak < 0.15 && angle > 0.003 && angle <= 0.04)
    assert.ok(Math.abs(sus.velocity) + Math.abs(sus.lift) < 0.0001)
    sus.reset()
    assert.equal(sus.hits.length, 0)
  }
})
test('oncoming warnings are selective, finite and irregular even with daytime lamps off', () => {
  const s = drive()
  s.hour = 6
  s.outbound.density = 0
  s.speed = 22
  const other = car(101)
  s.traffic.cars = [other]
  run(s, 18)
  assert.equal(s.sky.trafficLights, 0)
  assert.ok(!s.traffic.cars[0].warning)
  s.lateral = 1.74
  const flashes: number[] = []
  let was = false,
    horn = 0,
    most = 0
  for (let i = 0; i < 185; i++) {
    run(s, 1)
    const v = s.traffic.cars[0]
    const on = (v.flash ?? 0) > 0.5
    if (on !== was) flashes.push(i)
    was = on
    horn += v.horn ?? 0
    most = Math.max(most, v.lateral)
  }
  assert.ok(flashes.length >= 4 && flashes.length <= 6)
  assert.notEqual(flashes[1] - flashes[0], flashes[3] - flashes[2])
  assert.ok(horn > 15 && horn < 120 && most > 2.18 && other.speed < 20)
  s.lateral = LANE
  run(s, 87)
  assert.ok(!s.impact && !s.traffic.cars[0]?.flash && !s.traffic.cars[0]?.horn)
})

test('every vehicle clears the roadside patrol until its rear bumper is past', () => {
  const stoppedAt = 100
  for (const [shape, spec] of fleet.entries()) {
    const flow = new Oncoming(random(3))
    const v = car(stoppedAt + 50, shape)
    flow.cars = [v]
    let observations = 0
    for (let i = 0; i < 1000 && v.s > stoppedAt - 30; i++) {
      flow.step(dt, 0, 0, stoppedAt, 'forest')
      if (Math.abs(v.s - stoppedAt) > separation(shape, POLICE)) continue
      observations++
      assert.ok(v.lateral + clearance(shape, POLICE) < PATROL_OFFSET - 0.18, spec.name)
      assert.ok(v.lateral - LANE > clearance(shape) + 0.25, spec.name)
    }
    assert.ok(observations > 20 && v.s < stoppedAt - 25)
  }
})

test('all six vehicle sizes transfer momentum, roll down, stay solid and allow reverse', () => {
  for (const incoming of [true, false]) {
    for (let shape = 0; shape < fleet.length; shape++) {
      const s = drive()
      const lane = incoming ? 1.9 : LANE
      s.lateral = lane
      s.speed = 52
      s.gear = 6
      if (incoming) {
        s.outbound.density = 0
        s.traffic.cars = [car(33, shape), car(72, 0)]
      } else {
        s.traffic.density = 0
        Object.assign(s.outbound.cars[0], { ...car(33, shape), lateral: lane, lane, freeSpeed: 21 })
      }
      const target = incoming ? s.traffic.cars[0] : s.outbound.cars[0]
      for (let n = 0; n < 300 && target.crashAge === undefined; n++) run(s, 1)
      assert.equal(target.crashAge, 0)
      assert.ok(s.impact > 0 && !s.cruise)
      const firstSpeed = target.speed
      const playerSpeed = Math.abs(s.speed)
      assert.ok(firstSpeed > 1 && playerSpeed > 1 && playerSpeed < 52)
      assert.ok(!target.flash && !target.horn)
      assert.ok(Math.abs(s.lateral - lane) < 0.01)
      assert.ok(Math.abs((target.s - s.s) * s.frame.len - separation(shape)) < 0.05)
      const at = target.s,
        playerAt = s.s
      run(s, 18)
      assert.ok(hazards(target) > 0.97)
      assert.ok(Math.abs(target.s - at) > 0.18 && Math.abs(s.s - playerAt) > 0.2)
      assert.ok(target.speed > 0 && target.speed < firstSpeed)
      assert.ok(Math.abs(s.speed) > 0 && Math.abs(s.speed) < playerSpeed)
      if (!incoming) assert.ok(s.outbound.cars[0].brake > 0.85)
      run(s, 49)
      assert.equal(hazards(target), 0)
      for (let i = 0; i < 720; i++) {
        const old = target.speed
        run(s, 1)
        assert.ok(target.speed <= old && old - target.speed < 0.25)
        assert.ok((target.s - s.s) * s.frame.len >= separation(shape) - 0.01)
        assert.notEqual(s.impact, 1)
      }
      assert.equal(target.speed, 0)
      assert.equal(s.speed, 0)
      const rest = target.s
      run(s, 100)
      assert.equal(target.s, rest)
      assert.equal(s.outbound.overtakes, 0)
      const after = s.s
      run(s, 240, { brake: 1 })
      assert.ok(s.s < after - 2 && s.speed < 0)
      if (incoming) {
        const follower = s.traffic.cars[1]
        assert.ok(follower.crashAge === undefined && follower.s > rest + separation(shape, follower.shape))
        assert.ok(follower.speed < 1)
      }
      s.selectRoute('coast')
      assert.ok(s.traffic.cars.length === 0 && s.outbound.cars.every(c => c.crashAge === undefined))
    }
  }
})
test('holding the accelerator through contact does not cause repeated impacts, and a fresh press works', () => {
  for (const incoming of [true, false])
    for (const shape of [0, TRUCK, BUS]) {
      const s = drive()
      s.speed = 45
      if (incoming) {
        s.lateral = 1.9
        s.traffic.cars = [car(12, shape)]
        s.outbound.density = 0
      } else {
        s.traffic.density = 0
        Object.assign(s.outbound.cars[0], car(12, shape), { lane: LANE, lateral: LANE })
      }
      const target = incoming ? s.traffic.cars[0] : s.outbound.cars[0]
      let hits = 0
      for (let n = 0; n < 850; n++) {
        run(s, 1, { gas: 1 })
        if (s.impact === 1) hits++
      }
      assert.equal(hits, 1)
      assert.equal(target.speed, 0)
      assert.equal(s.speed, 0)
      run(s, 4)
      run(s, 29, { gas: 1 })
      assert.ok(s.speed > 0.75)
    }
})

test('rollout responds to the steering wheel and wet tyres extend the stopping distance', () => {
  function strike(wet: number, steer: number) {
    const s = drive()
    s.events.wet = wet
    s.speed = 43
    s.lateral = LANE
    const lead = s.outbound.cars[0]
    Object.assign(lead, { s: 5, speed: 14, freeSpeed: 14, shape: 0, lane: LANE, lateral: LANE })
    run(s, 5)
    assert.ok(lead.crashAge !== undefined)
    run(s, 58, { steer })
    const offset = s.lateral - LANE
    assert.ok(s.speed > 5)
    run(s, 700)
    return { offset, distance: lead.s }
  }
  const dry = strike(0.14, 0)
  assert.ok(strike(1, 0).distance > dry.distance + 5)
  assert.ok(strike(0.14, 1).offset > 0.4 && Math.abs(dry.offset) < 0.001)
})

test('gentle rear contact leaves the leader in service, and a clear near pass stays clear', () => {
  const s = drive()
  s.speed = 16
  s.traffic.density = 0
  const lead = s.outbound.cars[0]
  Object.assign(lead, { s: 4.65, speed: 13, freeSpeed: 13, shape: 0, lane: LANE, lateral: LANE })
  run(s, 60)
  assert.ok(s.speed < 14 && lead.s > 10 && !lead.clean)
  assert.equal(lead.crashAge, undefined)
  const pass = drive()
  pass.traffic.cars = [car(20, BUS)]
  pass.outbound.density = 0
  pass.speed = 47
  run(pass, 93)
  assert.equal(pass.impact, 0)
  assert.ok(Math.abs(pass.lateral - LANE) < 1e-9)
  assert.ok(clearance(BUS) > clearance(0))
})
test('commercial vehicles spawn naturally in both flows and have lower engine pitches', () => {
  const oncoming = new Oncoming(random(211))
  const outbound = new Outbound(random(16))
  const seen = [new Set<number>(), new Set<number>()]
  for (let i = 0; i < 155; i++) {
    oncoming.cars.length = 0
    oncoming.next = 0
    oncoming.step(dt, 0, 0, null)
    seen[0].add(oncoming.cars[0].shape)
    outbound.reset('forest', 0, 0)
    seen[1].add(outbound.cars[0].shape)
  }
  assert.ok(seen.every(shapes => shapes.size === fleet.length))
  const s = drive()
  s.outbound.density = 0
  s.speed = 33
  s.traffic.cars = [car(17, TRUCK), car(17)]
  const [truck, sedan] = trafficAudio(s)
  assert.ok(truck.diesel && truck.tone < sedan.tone && truck.hz < sedan.hz)
  assert.ok(truck.pan > 0 && truck.power > sedan.power)
  s.traffic.cars[0].s = -17
  const past = trafficAudio(s)[0]
  assert.ok(truck.tone > past.tone && truck.power > past.power)
  s.traffic.cars[0].crashAge = 0.08
  assert.equal(trafficAudio(s).length, 1)
})
