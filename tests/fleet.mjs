// Exercise the actual glTF loader, WebGL shaders and the persisted lighting switch.
// Compare the exact same rendered instant with and without the emergency lights.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { POLICE, AMBULANCE, SEDAN, fleet } from '../src/fleet.ts'

const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 5377, hmr: false },
})
await server.listen()
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
try {
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1120, height: 630 }, reducedMotion: 'reduce' })
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => {
    if (msg.type() === 'error' || /Shader Error|INVALID_/.test(msg.text()))
      errors.push(msg.text().slice(0, 650))
  })
  const ready = () =>
    page.waitForFunction(() => !!window.view && !!document.querySelector('#loading.done'), null, {
      timeout: 90000,
    })
  await page.goto(server.resolvedUrls.local[0] + '?test&road=forest&lights=low&toy=off')
  await ready()
  await page.keyboard.press('Escape')
  await page.click('#options')
  const option = page.locator('#trafficStrobes')
  assert.ok(await option.isChecked())
  await option.uncheck()
  await page.reload()
  await ready()
  assert.equal(await page.evaluate(() => view.trafficStrobes), false)
  await page.keyboard.press('Escape')
  await page.click('#options')
  await option.check()
  assert.equal(await page.evaluate(() => view.trafficStrobes), true)

  const { frames, reuse, counts, service, meshes } = await page.evaluate(
    ({ police, ambulance, sedan }) => {
      controls.paused = true
      sim.cycle = false
      sim.ignition = false
      sim.lights = 1
      sim.lateral = -1.88
      view.motion = false
      view.filter = 0
      const canvas = document.querySelector('#drive')
      const capture = document.createElement('canvas')
      capture.width = 960
      capture.height = 540
      const ctx = capture.getContext('2d', { willReadFrequently: true })
      const car = (shape, s, lateral) => ({
        shape,
        paint: 0,
        tint: 0,
        speed: 12,
        s,
        lane: lateral,
        lateral,
        brake: 0,
      })
      const traffic = view.traffic
      const u = traffic.u
      function render(enabled) {
        view.trafficStrobes = enabled
        view.draw(sim)
        ctx.drawImage(canvas, 0, 0, 960, 540)
        return ctx.getImageData(0, 0, 960, 540).data
      }
      function compare(on, off, blue) {
        let source = 0,
          road = 0,
          verge = 0
        for (let y = 180; y < 405; y++) {
          for (let x = 130; x < 920; x++) {
            const i = 4 * (960 * y + x)
            const r = on[i] - off[i],
              b = on[i + 2] - off[i + 2]
            const delta = blue ? b - r : r - b
            if (y < 318 && x > 370 && x < 785 && delta > 42) source++
            if (y > 345 && x > 335 && x < 760 && delta > 34) road++
            if ((x < 320 || x > 800) && y < 340 && delta > 6) verge++
          }
        }
        return { source, road, verge }
      }

      const frames = []
      for (const shape of [police, ambulance]) {
        for (const incoming of [false, true]) {
          const v = car(shape, 11, incoming ? 1.88 : -1.88)
          sim.traffic.cars = incoming ? [v] : []
          sim.outbound.cars = incoming ? [] : [v]
          for (const blue of [false, true]) {
            sim.hour = 0
            sim.time = blue ? (shape === police ? 0.49 : 0.65) : 0.09
            sim.events.wet = 0
            const dry = compare(render(true), render(false), blue)
            sim.events.wet = 1
            const wet = compare(render(true), render(false), blue)
            sim.hour = 6
            const day = compare(render(true), render(false), blue)
            frames.push({ shape, incoming, blue, day: day.source, dry: dry.road, ...wet })
          }
        }
      }
      // Switch both directions to civilian models and verify that neither the
      // vehicle material nor the shared road and glare passes retain a flash.
      sim.time = 0.09
      sim.hour = 0
      sim.traffic.cars = [car(police, 42, 1.88), car(ambulance, 65, 1.88)]
      sim.outbound.cars = [car(ambulance, 11, -1.88)]
      render(true)
      const counts = [u.uResponders.value]
      const distances = u.uBars.value.map(bank => Math.abs(bank.z))
      render(false)
      counts.push(u.uResponders.value)
      render(true)
      sim.traffic.cars.length = 1
      sim.traffic.cars[0].shape = sedan
      sim.outbound.cars[0].shape = sedan
      render(true)
      counts.push(u.uResponders.value)
      const reuse = [0, 3].map(i =>
        traffic.slots[i].userData.body.material.uniforms.uResponse.value.lengthSq(),
      )
      sim.events.kind = 'Roadside assistance'
      sim.events.position = 15
      render(true)
      const service =
        traffic.slots[2].visible &&
        traffic.slots[2].userData.body.geometry === traffic.bodies[police].geometry
      const meshes = traffic.bodies.map((body, i) => {
        sim.traffic.cars[0].shape = i
        sim.outbound.cars[0].shape = i
        view.draw(sim)
        return [0, 3].every(j => {
          const mesh = traffic.slots[j].userData.body
          return mesh.geometry === body.geometry && mesh.material.uniforms.tBody.value === body.map
        })
      })
      return { frames, reuse, counts: [...counts, distances.every(z => z < 50)], service, meshes }
    },
    { police: POLICE, ambulance: AMBULANCE, sedan: SEDAN },
  )
  console.table(frames)
  assert.deepEqual(errors, [])
  assert.deepEqual(
    meshes,
    fleet.map(() => true),
  )
  assert.equal(service, true)
  assert.deepEqual(counts, [4, 0, 0, true])
  assert.deepEqual(reuse, [0, 0])
  for (const f of frames) {
    const name = fleet[f.shape].name + ' ' + (f.incoming ? 'front' : 'rear') + ' ' + (f.blue ? 'blue' : 'red')
    assert.ok(f.source > 30 && f.day > 2, name + ' lights are visible by day and night')
    assert.ok(f.verge > 80, name + ' lights reach the verge')
    assert.ok(f.road > f.dry + 35, name + ' reflection on wet pavement')
  }
} finally {
  await browser.close()
  await server.close()
}
