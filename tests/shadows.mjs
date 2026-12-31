// Measure real colour output with moving test casters while the game car
// remains parked. Hiding the caster in the colour pass isolates its shadow.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
await mkdir('work/checks', { recursive: true })
const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 5294, hmr: false },
})
await server.listen()
const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
const errors = []
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } })
  p.on('console', m => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 450))
  })
  p.on('pageerror', e => errors.push(e.message))
  await p.goto(server.resolvedUrls.local[0] + '?test')
  await p.waitForFunction(() => !!window.view)
  await p.evaluate(async () => {
    const { road, point } = await import('/src/route.ts')
    controls.paused = true
    view.motion = false
    window.park = route => {
      sim.selectRoute(route)
      if (route === 'island') sim.teleport(point(road(40, route), -1.88))
      else {
        sim.s = 40
        sim.frame = road(sim.s, route)
        sim.lateral = -1.88
      }
      sim.lights = 2
      sim.traffic.cars = []
      sim.outbound.cars = []
      sim.outbound.density = 0
    }
    sim.time = 19
    const real = view.renderer.render.bind(view.renderer)
    const probe = document.createElement('canvas')
    probe.width = 640
    probe.height = 360
    const ctx = probe.getContext('2d', { willReadFrequently: true })
    const canvas = document.querySelector('#drive')
    let count = 0,
      isolate = false
    view.renderer.render = (scene, cam) => {
      if (cam === view.shadow || cam === view.lampCamera) count++
      if (cam === view.camera && isolate) {
        view.traffic.slots[0].visible = false
        view.u.uCars.value = 0
      }
      real(scene, cam)
    }
    window.shadows = (quality, hour) => {
      sim.hour = hour
      view.quality = quality
      view.resize()
      sim.traffic.cars = []
      const output = []
      const capture = () => {
        const before = count
        view.draw(sim)
        output.push(count - before)
        ctx.drawImage(canvas, 0, 0, 640, 360)
        return ctx.getImageData(0, 0, 640, 360).data
      }
      const delta = (a, b) => {
        let changed = 0
        for (let i = 0; i < a.length; i += 4) {
          const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])
          if (d > 8) changed++
        }
        return changed
      }
      isolate = true
      const empty = capture()
      sim.traffic.cars = [
        { s: sim.s + 10.5, lateral: 1.82, speed: 24, lane: 1.82, tint: 0.72, shape: 1, paint: 2 },
      ]
      const first = capture()
      sim.traffic.cars[0].s -= 0.35
      const second = capture()
      const projection = () => view.u.uShadowProj.value.elements.join('/')
      const a = projection()
      if (hour === 0) sim.heading += 0.003
      else sim.hour += 0.0003
      capture()
      const updated = a !== projection()
      sim.heading = 0
      sim.hour = hour
      isolate = false
      capture()
      const photo = canvas.toDataURL('image/jpeg', 0.93).split(',')[1]
      return { hour, quality, output, updated, cast: delta(first, empty), moved: delta(first, second), photo }
    }
  })
  for (const route of ['island', 'trip']) {
    await p.evaluate(route => park(route), route)
    for (const quality of [0, 1, 2]) {
      for (const hour of [0, 6]) {
        const { photo, ...stats } = await p.evaluate(
          ([quality, hour]) => shadows(quality, hour),
          [quality, hour],
        )
        console.log({ route, ...stats })
        await writeFile(
          'work/checks/shadows-' + route + '-' + quality + '-' + hour + '.jpg',
          Buffer.from(photo, 'base64'),
        )
        assert.deepEqual(stats.output, [1, 1, 1, 1, 1])
        assert.ok(stats.updated, 'Sub-degree steering or sun motion must update the projection')
        assert.ok(
          stats.cast > 100 && stats.moved > 15,
          'A passing car must cast a moving shadow even when the player is parked',
        )
      }
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await b.close()
  await server.close()
}
