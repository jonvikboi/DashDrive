import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { fly, type MapCamera } from '../src/map-flight'

const overview: MapCamera = { focus: { x: 0, z: 0 }, scale: 720 / 1730 }

function dashcam(width = 1280, height = 720) {
  const camera = new PerspectiveCamera(59, width / height, 0.082, 3600)
  camera.zoom = 0.884
  camera.position.set(-510, 11.4, -472)
  camera.rotation.set(0.044, -1.56, -0.008, 'YXZ')
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return camera
}

function close(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} should equal ${expected}`)
}

test('the first flight sample matches the driving lens, including its roll and overscan', () => {
  const camera = dashcam()
  const original = camera.clone()
  fly(camera, { ...overview, progress: 0 }, 720)
  camera.updateMatrixWorld()
  camera.matrixWorld.elements.forEach((v, i) => close(v, original.matrixWorld.elements[i]))
  camera.projectionMatrix.elements.forEach((v, i) => close(v, original.projectionMatrix.elements[i]))
})

test('the north-up lens places pins at the selected CSS pixels on every elevation', () => {
  for (const [width, height, scale] of [
    [1280, 720, overview.scale],
    [390, 844, 0.2],
    [844, 390, 7.5],
    [1920, 1080, 3],
  ]) {
    const focus = { x: 615, z: 438 }
    for (const altitude of [0, 14, 65, 90]) {
      const camera = dashcam(width, height)
      fly(camera, { focus, scale, progress: 1 }, height)
      camera.updateMatrixWorld()
      const point = new Vector3(focus.x + 17, altitude, focus.z - 13)
      const clip = point.clone().project(camera)
      close((clip.x * width) / 2, 17 * scale)
      close((clip.y * height) / 2, 13 * scale)
      assert.ok(Math.abs(clip.z) < 1)
      close(clip.unproject(camera).distanceTo(point), 0)
    }
  }
})

test('street-level clearance does not reverse the zoom on a short landscape screen', () => {
  const screenHeight = 390
  const point = new Vector3(-509, 0, -472)
  let last = Infinity
  for (let i = 55; i <= 100; i++) {
    const camera = dashcam(844, screenHeight)
    camera.position.y = 0
    fly(camera, { focus: { x: -510, z: -472 }, scale: 7.5, progress: i / 100 }, screenHeight)
    camera.updateMatrixWorld()
    const pixels = (point.clone().project(camera).x * 844) / 2
    assert.ok(pixels <= last + 1e-6)
    last = pixels
  }
  close(last, 7.5)
})

test('teleporting moves the landing site without moving the overhead camera', () => {
  const here = dashcam(),
    there = dashcam()
  there.position.set(511, 41, 648)
  there.rotation.set(-0.17, 2.7, 0.04, 'YXZ')
  for (const lens of [here, there]) {
    fly(lens, { ...overview, progress: 1 }, 720)
    lens.updateMatrixWorld()
  }
  here.matrixWorld.elements.forEach((v, i) => close(v, there.matrixWorld.elements[i]))
  here.projectionMatrix.elements.forEach((v, i) => close(v, there.projectionMatrix.elements[i]))
})
