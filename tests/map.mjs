// Verify the visible scene throughout the flight, including a descent at a
// different address. A second overhead renderer could pass an endpoint-only test.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 5387, hmr: false },
})
await server.listen()
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => {
    if ((m.type() === 'error' || /INVALID_|Shader Error/.test(m.text())) && errors.length < 5)
      errors.push(m.text().slice(0, 700))
  })
  await page.goto(server.resolvedUrls.local[0] + '?test&road=island&sky=midday')
  await page.waitForFunction(() => window.view && document.querySelector('#loading.done'), null, {
    timeout: 60000,
  })
  await page.evaluate(() => {
    const { view } = window
    const { world, camera, renderer } = view
    const ground = view.island.floor[0].mesh
    const house = view.island.homes.values().next().value
    const draw = view.draw.bind(view)
    const render = renderer.render.bind(renderer)
    const samples = (window.flightSamples = [])
    const labels = (window.labelFade = [])
    const ctx = document.querySelector('#survey').getContext('2d')
    const write = ctx.fillText.bind(ctx)
    ctx.fillText = (...args) => {
      if (args[0] === 'Northshore') labels.push(ctx.globalAlpha)
      write(...args)
    }
    let frames = 0
    renderer.render = (scene, lens) => {
      if (scene === world && lens === camera) frames++
      return render(scene, lens)
    }
    view.draw = sim => {
      frames = 0
      draw(sim)
      if (!view.flight) return
      samples.push({
        progress: view.flight.progress,
        optics: view.u.uMapOptics.value,
        frames,
        height: camera.position.y,
        same:
          camera === view.camera &&
          world === view.world &&
          ground === view.island.floor[0].mesh &&
          house === view.island.homes.values().next().value,
      })
    }
  })

  const opened = () => page.waitForSelector('#world-map.ready')
  const landed = () => page.waitForSelector('#world-map', { state: 'hidden' })
  await page.keyboard.press('m')
  await opened()
  await page.waitForFunction(() => window.labelFade.at(-1) === 1)
  const labels = await page.evaluate(() => window.labelFade)
  assert.equal(labels[0], 0)
  assert.ok(
    labels.some(a => a > 0 && a < 1),
    'map labels fade into the settled view',
  )
  const ascent = await page.evaluate(() => window.flightSamples.slice())
  assert.ok(ascent.length > 2 && ascent.at(-1).height > 1000)
  assert.ok(ascent.every((s, i) => i === 0 || s.height >= ascent[i - 1].height))
  assert.equal(ascent.at(-1).optics, 1)
  assert.ok(ascent.every((s, i) => i === 0 || s.optics >= ascent[i - 1].optics))
  await page.click('#map-locate')
  for (let i = 0; i < 5; i++) await page.click('#map-plus')
  const park = await page.evaluate(() => {
    const { view, sim } = window
    const p = view.camera.position.clone().copy(sim.pos).project(view.camera)
    return { error: Math.hypot(p.x, p.y), position: sim.pos, paused: window.controls.paused }
  })
  assert.ok(park.paused && park.error < 1e-6)
  await page.click('#map-fit')
  const target = { x: 193, z: 37 }
  await page.mouse.click(640 + (target.x * 720) / 1730, 360 + (target.z * 720) / 1730)
  await page.click('#map-set')
  await page.keyboard.press('Escape')
  await landed()
  assert.deepEqual(await page.evaluate(() => window.sim.pos), park.position)
  await page.click('#mini-map')
  await opened()
  await page.click('#map-teleport')
  await landed()
  const result = await page.evaluate(() => ({
    pos: window.sim.pos,
    paused: window.controls.paused,
    speed: window.sim.speed,
    samples: window.flightSamples,
    flight: window.view.flight,
    optics: window.view.u.uMapOptics.value,
    bloom: window.view.bloom.stages[0].uniforms.exposure.value,
  }))
  assert.ok(Math.hypot(result.pos.x - target.x, result.pos.z - target.z) < 3)
  assert.equal(result.paused, false)
  assert.equal(result.speed, 0)
  assert.equal(result.flight, null)
  assert.equal(result.optics, 0)
  assert.equal(result.bloom, 1)
  assert.ok(result.samples.every(s => s.same && s.frames === 1))
  assert.deepEqual(errors, [])
  console.log(
    'Verified a single camera and scene across',
    result.samples.length,
    'flight frames, including teleport.',
  )
} finally {
  await browser.close()
  await server.close()
}
