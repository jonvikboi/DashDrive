import test from 'node:test'
import assert from 'node:assert/strict'
import { launchPose, SWEEP_AT } from '../src/launch'

test('the badge rushes in from the left and slows near the top of the jump', () => {
  const start = launchPose(0)
  const approach = launchPose(0.4)
  const apex = launchPose(0.7)
  const fall = launchPose(1.1)
  assert.ok(start.x < -0.85 && Math.abs(approach.x) < 0.07)
  assert.ok(apex.scale > approach.scale && approach.scale > start.scale)
  assert.ok(apex.y < approach.y && apex.y < fall.y)
  assert.ok(approach.tilt < 0 && fall.tilt > 0)
  assert.ok(Math.abs(fall.x - approach.x) < 0.08)
  assert.ok(apex.fireTime - approach.fireTime < 0.12)
  assert.equal(apex.speed, 0)
  assert.equal(fall.gauge, 0)
})

test('the dial emerges after landing and settles before the needle sweeps', () => {
  let peak = 0
  for (let i = 0; i < 120 * SWEEP_AT; i++) {
    const pose = launchPose(i / 120)
    assert.ok(pose.gauge >= 0 && pose.gauge < 1.06)
    if (pose.gauge > 0) assert.ok(pose.y > 105)
    if (pose.readout > 0) assert.ok(pose.gauge > 0.84)
    peak = Math.max(peak, pose.gauge)
  }
  assert.ok(peak > 1)
  const ready = launchPose(SWEEP_AT)
  assert.equal(ready.gauge, 1)
  assert.equal(ready.readout, 1)
  assert.equal(ready.x, 0)
  assert.equal(ready.tilt, 0)
  const later = launchPose(30)
  assert.equal(later.y, ready.y)
  assert.equal(later.scale, ready.scale)
  assert.ok(later.fireTime > ready.fireTime)
})
