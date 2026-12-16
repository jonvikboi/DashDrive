import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import { Simulation } from '../src/sim'

test('the stereo siren is silent until enabled, sweeps in pitch and fades when the lightbar shuts off', () => {
  const rate = 48000
  const s = new Simulation()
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
