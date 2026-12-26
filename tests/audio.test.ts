import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import { Simulation } from '../src/sim'
import { trafficAudio } from '../src/acoustics'
import { AMBULANCE, POLICE } from '../src/fleet'

const rate = 48000
function motor() {
  // Supply the worklet a silent engine and a deterministic noise floor.
  const context = {
    sampleRate: rate,
    currentTime: 0,
    Math: Object.assign(Object.create(Math), { random: () => 0.5 }),
    AudioWorkletProcessor: class {
      port = {}
    },
    registerProcessor(name: string, processor: any) {
      assert.equal(name, 'motor')
      worklet = new processor()
    },
  }
  let worklet: any
  runInNewContext(readFileSync(new URL('../src/motor.js', import.meta.url), 'utf8'), context)
  return { worklet, context }
}

test('the stereo siren is silent until enabled, sweeps in pitch and fades when the lightbar shuts off', () => {
  const s = new Simulation()
  const { worklet, context } = motor()
  function listen(seconds: number) {
    const left = new Float32Array(Math.round(seconds * rate))
    const right = new Float32Array(left.length)
    worklet.port.onmessage({ data: { ...worklet.p, siren: Number(s.police.siren) } })
    assert.ok(worklet.process([], [[left, right]]))
    context.currentTime += seconds
    let energy = 0,
      crossings = 0
    for (let i = 0; i < left.length; i++) {
      assert.equal(left[i], right[i])
      energy += left[i] * left[i]
      if (i > 0 && left[i - 1] < 0 && left[i] >= 0) crossings++
    }
    return { rms: Math.sqrt(energy / left.length), pitch: crossings / seconds }
  }
  s.police.toggle()
  assert.equal(listen(0.25).rms, 0)
  s.police.toggleSiren()
  const a = listen(0.17)
  listen(0.98)
  const b = listen(0.21)
  assert.ok(a.rms > 0.035 && a.rms < 0.11 && b.rms > 0.055)
  assert.ok(a.pitch > 500 && a.pitch < 600 && b.pitch > 1050 && b.pitch < 1160)
  s.police.toggle()
  listen(0.5)
  assert.equal(listen(0.12).rms, 0)
})

test('the passing siren shifts down, pans across the cabin and fades out after contact', () => {
  const s = new Simulation()
  s.speed = 28
  s.lateral = -1.88
  s.outbound.cars = []
  const car = { s: 31, speed: 21, shape: AMBULANCE, paint: 0, tint: 0.2, lateral: 1.88, lane: 1.88 }
  s.traffic.cars = [car]
  const front = trafficAudio(s)[0]
  car.s = -31
  const back = trafficAudio(s)[0]
  car.s = 0
  const beside = trafficAudio(s)[0]
  assert.ok(front.doppler > 1.13 && back.doppler < 0.88 && Math.abs(beside.doppler - 1) < 0.001)
  assert.ok(beside.pan > 0.94 && beside.siren > front.siren && front.siren > back.siren)
  function listen(v: typeof front, ambulance: boolean) {
    const { worklet } = motor()
    const block = (active: boolean) => {
      const l = new Float32Array(rate * 0.16),
        r = new Float32Array(l.length)
      const voice = { ...v, ambulance, power: 0, air: 0, id: 1 }
      worklet.port.onmessage({ data: { ...worklet.p, traffic: active ? [voice] : [] } })
      worklet.process([], [[l, r]])
      let cycles = 0,
        left = 0,
        right = 0
      for (let i = 1; i < l.length; i++) {
        left += l[i] ** 2
        right += r[i] ** 2
        if (r[i - 1] < 0 && r[i] >= 0) cycles++
      }
      return { left: left / l.length, right: right / r.length, hz: cycles / 0.16 }
    }
    const heard = block(true)
    block(false)
    assert.ok(block(false).right < 1e-8)
    return heard
  }
  const near = listen(beside, true)
  assert.ok(near.right > 4 * near.left)
  assert.ok(listen(front, true).hz > listen(back, true).hz * 1.23)
  assert.ok(Math.abs(near.hz - listen(beside, false).hz) > 30)
  s.traffic.cars[0].crashAge = 0
  s.traffic.cars[0].impactVelocity = 5
  assert.equal(trafficAudio(s)[0].siren, 0)
  s.traffic.cars = [{ ...car, shape: POLICE, s: 29, crashAge: undefined, impactVelocity: undefined }]
  const unit = trafficAudio(s)[0]
  s.traffic.cars.unshift({ ...car, shape: 0, crashAge: undefined, impactVelocity: undefined })
  const [civilian, police] = trafficAudio(s)
  assert.equal(civilian.siren, 0)
  assert.ok(!police.ambulance && police.siren > 0 && police.id === unit.id)
})
