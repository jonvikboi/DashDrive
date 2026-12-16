import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 5327, hmr: false },
})
await server.listen()
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
const errors = []
try {
  await mkdir('work/checks', { recursive: true })
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  p.on('console', m => {
    if (m.type() === 'error' || /shader error|INVALID_|WebGL:/.test(m.text()))
      errors.push(m.text().slice(0, 540))
  })
  p.on('pageerror', e => errors.push(e.message))
  const begin = Date.now()
  await p.goto(server.resolvedUrls.local[0] + '?test&sky=midday&road=canyon')
  await p.waitForFunction(() => window.view && document.querySelector('#loading.done'), null, {
    timeout: 60000,
  })
  console.log('Ready at', Date.now() - begin, 'ms')
  assert.equal(await p.evaluate(() => sim.route), 'canyon')
  assert.equal(await p.evaluate(() => sim.period), 1)
  await p.keyboard.press('Escape')
  await p.click('#roads')
  await p.waitForTimeout(350)
  for (const [width, height] of [
    [1280, 720],
    [390, 844],
    [844, 390],
    [320, 568],
  ]) {
    await p.setViewportSize({ width, height })
    await p.screenshot({ path: 'work/checks/routes-' + width + '.jpg', quality: 90 })
    assert.ok(
      await p.evaluate(() =>
        [...document.querySelectorAll('#tabs, #tabs>button, .pages,#roads-page, [data-road]')].every(
          e => e.scrollWidth <= e.clientWidth + 1,
        ),
      ),
      'roads fit at ' + width,
    )
  }
  await p.setViewportSize({ width: 1280, height: 720 })
  for (const r of ['forest', 'trip', 'coast']) {
    await p.click('[data-road="' + r + '"]')
    assert.equal(await p.evaluate(() => sim.route), r)
    assert.equal(await p.locator('[data-road][aria-pressed="true"]').getAttribute('data-road'), r)
  }
  await p.click('#options')
  assert.equal(await p.locator('[data-period]').count(), 4)
  await p.click('#resume')
  for (const r of ['forest', 'trip', 'canyon', 'coast']) {
    await p.keyboard.press('g')
    assert.equal(await p.evaluate(() => sim.route), r)
  }
  await p.keyboard.press('c')
  await p.waitForFunction(() => sim.kmh > 52)
  await p.keyboard.down('ArrowRight')
  await p.keyboard.down('Space')
  await p.waitForFunction(() => sim.drifting && document.getElementById('state').textContent === 'Drift')
  assert.equal(await p.evaluate(() => sim.cruise), false)
  await p.keyboard.up('Space')
  await p.keyboard.up('ArrowRight')
  await p.waitForFunction(() => !sim.drifting)
  await p.keyboard.press('r')
  const results = await p.evaluate(async () => {
    controls.paused = true
    sim.traffic.density = 0
    sim.outbound.density = 0
    view.motion = false
    view.filter = 0
    view.quality = 1
    view.resize()
    sim.cycle = false
    sim.hour = 6
    sim.time = 22
    sim.selectRoute('coast')
    const { road } = await import('/src/route.ts')
    sim.s = 0
    sim.frame = road(sim.s, 'coast')
    const canvas = document.getElementById('drive')
    const cv = document.createElement('canvas')
    cv.width = 640
    cv.height = 360
    const ctx = cv.getContext('2d', { willReadFrequently: true })
    const sample = () => {
      view.draw(sim)
      ctx.drawImage(canvas, 0, 0, 640, 360)
      return ctx.getImageData(14, 180, 125, 38).data
    }
    const a = sample()
    sim.time += 1.46
    const b = sample()
    let delta = 0,
      blue = 0
    for (let i = 0; i < a.length; i += 4) {
      delta += Math.abs(a[i + 1] - b[i + 1])
      blue += a[i + 2] - a[i]
    }
    sim.selectRoute('canyon')
    sim.traffic.cars = [{ shape: 1, paint: 2, tint: 0.67, s: 16, lateral: 1.89, lane: 1.89, speed: 22 }]
    sim.lights = 0
    const lamps = []
    for (const hour of [0, 2.45, 3.4, 6, 12, 17.25, 18, 20]) {
      sim.hour = hour
      sim.events.rain = hour === 12 ? 0.8 : 0
      view.draw(sim)
      const u = view.u
      lamps.push({
        hour,
        cars: u.uCars.value,
        bulb: u.uAutoLights.value,
        beam: u.uCarLights.value[0].w,
        glass: u.uLenses.value[0].w,
        body: view.traffic.slots[0].visible,
      })
    }
    return { delta: (delta * 4) / a.length, blue: (blue * 4) / a.length, lamps, worker: !!view.queue.worker }
  })
  console.log(results)
  assert.ok(results.worker)
  assert.ok(results.delta > 3 && results.blue > 40, 'visible moving ocean')
  for (const m of results.lamps) {
    const lit = m.hour < 3 || m.hour >= 18
    assert.ok(m.body)
    for (const value of [m.cars, m.bulb, m.beam, m.glass]) assert.equal(value > 0, lit)
  }
  assert.deepEqual(errors, [])
} finally {
  if (errors.length) await writeFile('work/checks/errors.json', JSON.stringify(errors))
  await browser.close()
  await server.close()
}
